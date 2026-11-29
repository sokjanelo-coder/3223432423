/**
 * Диагностика лагов (включается только через ?debug=perf, иначе все методы — пустые функции без затрат).
 * После каждого enterStage выводит в консоль время синхронной части и длительность первых 12 кадров.
 */
export function createPerfProbe(enabled = false) {
  if (!enabled) {
    return { enabled: false, markEnterStage() {}, onFrame() {}, log() {} };
  }
  let pending = null;
  return {
    enabled: true,
    markEnterStage(stage, syncMs) {
      pending = { stage, syncMs, frames: [] };
    },
    onFrame(frameMs) {
      if (!pending) return;
      pending.frames.push(Math.round(frameMs * 10) / 10);
      if (pending.frames.length >= 12) {
        const worst = Math.max(...pending.frames);
        console.info(
          `[SECUDEX perf] enterStage(${pending.stage}): sync=${pending.syncMs.toFixed(1)}ms, ` +
          `кадры мс: ${pending.frames.join(', ')} | худший=${worst}ms`
        );
        pending = null;
      }
    },
    log(message) {
      console.info(`[SECUDEX perf] ${message}`);
    },
  };
}
