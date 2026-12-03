import express from 'express';
import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || '0.0.0.0';

app.disable('x-powered-by');

app.use((req, res, next) => {
  if (req.path === '/' || req.path.endsWith('.html') || req.path.endsWith('.js') || req.path.endsWith('.css')) {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
  }
  next();
});

app.get('/health', (_req, res) => {
  res.status(200).json({ ok: true, service: 'secudex', port: PORT });
});

// ---------------------------------------------------------------------------
// Отладочный лог из браузера: клиент с ?debug=perf шлёт сюда ошибки и просадки FPS (src/core/debugReporter.js).
// Каждая запись — одна JSON-строка в debug.log; в файле остаются только последние DEBUG_LOG_MAX_LINES строк.
// ---------------------------------------------------------------------------
const DEBUG_LOG_FILE = process.env.DEBUG_LOG_FILE || path.join(__dirname, 'debug.log');
const DEBUG_LOG_MAX_LINES = 200;
// Записи идут строго по очереди, чтобы параллельные запросы не затирали друг друга
let debugLogQueue = Promise.resolve();

function enqueueDebugLog(task) {
  const run = debugLogQueue.then(task);
  debugLogQueue = run.catch(() => {});
  return run;
}

function clipText(value, maxLen) {
  const text = typeof value === 'string' ? value : (value === null || value === undefined ? '' : String(value));
  return text.length > maxLen ? `${text.slice(0, maxLen)}…` : text;
}

function finiteOrNull(value) {
  return typeof value === 'number' && Number.isFinite(value) ? Math.round(value * 10) / 10 : null;
}

function normalizeDebugEntry(raw) {
  return {
    timestamp: clipText(raw.timestamp, 40) || new Date().toISOString(),
    type: clipText(raw.type, 40) || 'unknown',
    stage: clipText(raw.stage, 40),
    fps: finiteOrNull(raw.fps),
    frameTimeMs: finiteOrNull(raw.frameTimeMs),
    message: clipText(raw.message, 2000),
    stack: clipText(raw.stack, 4000),
  };
}

async function appendDebugLog(line) {
  let lines = [];
  try {
    lines = (await fs.readFile(DEBUG_LOG_FILE, 'utf8')).split('\n').filter(Boolean);
  } catch (err) {
    if (err.code !== 'ENOENT') throw err;
  }
  lines.push(line);
  if (lines.length > DEBUG_LOG_MAX_LINES) {
    let lastSessionLine = null;
    for (let i = lines.length - 1; i >= 0; i--) {
      if (lines[i].includes('"type":"session-start"')) {
        lastSessionLine = lines[i];
        break;
      }
    }
    const tail = lines.slice(-DEBUG_LOG_MAX_LINES);
    if (lastSessionLine && !tail.includes(lastSessionLine)) {
      lines = [lastSessionLine, ...lines.slice(-(DEBUG_LOG_MAX_LINES - 1))];
    } else {
      lines = tail;
    }
  }
  await fs.writeFile(DEBUG_LOG_FILE, `${lines.join('\n')}\n`);
}

// navigator.sendBeacon шлёт строку как text/plain, поэтому тело читается как текст и разбирается вручную
app.post('/__debug_log', express.text({ type: () => true, limit: '32kb' }), (req, res, next) => {
  let raw = null;
  try {
    raw = JSON.parse(typeof req.body === 'string' ? req.body : '');
  } catch {
    raw = null;
  }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    res.status(400).json({ error: 'Expected a JSON object' });
    return;
  }
  enqueueDebugLog(() => appendDebugLog(JSON.stringify(normalizeDebugEntry(raw))))
    .then(() => res.status(204).end(), next);
});

app.delete('/__debug_log', (_req, res, next) => {
  enqueueDebugLog(() => fs.rm(DEBUG_LOG_FILE, { force: true }))
    .then(() => res.status(204).end(), next);
});

app.use(express.static(path.join(__dirname, 'public')));
app.use(express.static(__dirname));

app.get('/', (_req, res) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
  res.sendFile(path.join(__dirname, 'index.html'));
});

app.use((err, _req, res, _next) => {
  console.error('Server request error:', err);
  if (!res.headersSent) {
    res.status(500).json({ error: 'Internal Server Error' });
  }
});

const server = app.listen(PORT, HOST, () => {
  const url = `http://${HOST}:${PORT}`;
  console.log(`Secudex server listening on ${url}`);
  console.log(`Debug log file: ${DEBUG_LOG_FILE} (open with ?debug=perf to stream browser telemetry)`);
  enqueueDebugLog(() => appendDebugLog(JSON.stringify(normalizeDebugEntry({
    timestamp: new Date().toISOString(),
    type: 'server-start',
    stage: 'server',
    fps: null,
    frameTimeMs: null,
    message: `Secudex server started on ${url} | pid=${process.pid} | node=${process.version}`,
    stack: '',
  })))).catch((err) => {
    console.error('Failed to write server-start entry to debug.log:', err);
  });
});

server.on('error', (err) => {
  if (err && err.code === 'EADDRINUSE') {
    console.error(`Port ${PORT} is already in use. Set PORT=<free-port> to start on another port.`);
    process.exit(1);
  }
  console.error('Server listen error:', err);
  process.exit(1);
});

function shutdown(signal) {
  console.log(`Received ${signal}, shutting down Secudex server...`);
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 3000).unref();
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
