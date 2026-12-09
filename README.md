> **ГЛАВНЫЙ НАВИГАЦИОННЫЙ ФАЙЛ ДЛЯ ВСЕХ ИИ-МОДЕЛЕЙ:** [`00_README_NAVIGATION.md`](./00_README_NAVIGATION.md) — полная карта структуры проекта и таблица «задача → какие файлы читать первыми». Открывайте его первым до любого поиска по репозиторию.

# 3223432423 — Workspace

Основной проект находится в директории `Secedex-openkey--codespace-literate-adventure-q7j75r5wrjv9c4pw9/`.

Полная документация (структура проекта, архитектура стадий, отладка `debug.log`, план действий и журнал изменений) находится в:
- `Secedex-openkey--codespace-literate-adventure-q7j75r5wrjv9c4pw9/README.md`

Быстрый старт (универсальный запуск из любой директории с автоустановкой зависимостей, перезапуском занятого порта, открытием порта в Codespaces и выводом готовой ссылки `?debug=perf`):
```bash
{ [ -f server.js ] || cd Secedex-openkey--codespace-literate-adventure-q7j75r5wrjv9c4pw9; } && { [ -d node_modules ] || npm install; } && { (fuser -k "${PORT:-3000}/tcp" 2>/dev/null || pkill -f "[n]ode server.js" 2>/dev/null) && sleep 0.5 || true; } && { [ -z "$CODESPACE_NAME" ] || (sleep 2 && gh codespace ports visibility "${PORT:-3000}:public" -c "$CODESPACE_NAME" >/dev/null 2>&1 &); } && echo "DEBUG URL: $([ -n "$CODESPACE_NAME" ] && echo "https://${CODESPACE_NAME}-${PORT:-3000}.${GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN:-app.github.dev}/?debug=perf" || echo "http://localhost:${PORT:-3000}/?debug=perf")" && npm run dev
```

Универсальная команда вывода готовой ссылки с `?debug=perf` (Codespaces / localhost):
```bash
echo "$([ -n "$CODESPACE_NAME" ] && echo "https://${CODESPACE_NAME}-${PORT:-3000}.${GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN:-app.github.dev}/?debug=perf" || echo "http://localhost:${PORT:-3000}/?debug=perf")"
```

Прочие команды:
```bash
cd Secedex-openkey--codespace-literate-adventure-q7j75r5wrjv9c4pw9
npm test         # прогон unit-тестов (timeline.test.mjs)
npm run lint     # синтаксическая проверка всех JS-модулей
```