# iPhone Spike (речь, озвучка, запись, установка) — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Проверить на реальном iPhone пользователя, работают ли в Safari распознавание речи, озвучка разными акцентами, запись голоса, установка на главный экран и сохранность данных — до того как строить приложение.

**Architecture:** Одна статическая страница без сборки (`spike/index.html` + `spike/sw.js` + `spike/manifest.webmanifest`), выложенная по HTTPS. Пользователь открывает её на iPhone, проходит чек-лист, страница показывает результаты и даёт кнопку «Скопировать отчёт». Это **выбрасываемый** код: тестов нет, в приложение не переносится.

**Tech Stack:** HTML + ванильный JS, Web Speech API (`speechSynthesis`, `webkitSpeechRecognition`), MediaRecorder, IndexedDB, Service Worker. Хостинг: GitHub Pages (основной путь).

**Spec:** `docs/superpowers/specs/2026-12-18-english-learning-app-design.md` (§10, §12 этап 1)

## Global Constraints

- Весь интерфейс страницы — на русском.
- Страница должна открываться по HTTPS (микрофон и распознавание работают только в безопасном контексте).
- Никакой аналитики, внешних скриптов и CDN.
- Публикация в интернет (push в GitHub, включение Pages) — **только после явного «да» пользователя** в чате.

## Review Focus

1. Пользователь отказал в доступе к микрофону → страница должна показать понятное сообщение, а не зависнуть.
2. `webkitSpeechRecognition` отсутствует → раздел помечается «не поддерживается», остальные проверки работают.
3. Голосов с нужным акцентом нет → вывести список реально доступных голосов, а не упасть.
4. Страница открыта не из установленной иконки → проверка «режим приложения» показывает «нет» и подсказку, как установить.
5. Отчёт должен копироваться в буфер одной кнопкой (пользователь вставит его в чат) — при отказе Clipboard API показать текст в `<textarea>` для ручного копирования.

---

### Task 1: Репозиторий и страница проверки

**Files:**
- Create: `.gitignore` (`node_modules/`, `dist/`, `.DS_Store`)
- Create: `spike/index.html`
- Create: `spike/manifest.webmanifest`
- Create: `spike/sw.js`
- Create: `spike/icon-192.png`, `spike/icon-512.png` (простая однотонная иконка с буквами «En», можно сгенерировать скриптом)

**Interfaces:**
- Produces: страница с шестью разделами-проверками и кнопкой «Скопировать отчёт». Отчёт — plain text, по строке на проверку: `<ключ>: <ok|fail|n/a> — <детали>`.

- [ ] **Step 1: Инициализировать git и закоммитить уже существующие документы**

```bash
cd "/Users/zhanibekabitaev/Desktop/Learning English"
git init -b main
git add -- .gitignore docs/
git commit -m "docs: design spec and implementation plans"
```

- [ ] **Step 2: Написать `spike/index.html` с шестью проверками**

Ключи отчёта и что делает каждая проверка:

| Ключ | Проверка |
|---|---|
| `env` | `navigator.userAgent`, `matchMedia('(display-mode: standalone)').matches`, `navigator.standalone` |
| `tts.voices` | список `speechSynthesis.getVoices()` с `lang` на `en-*` (имя, lang, `localService`); дождаться события `voiceschanged` (таймаут 3 с) |
| `tts.speak` | кнопки «Сказать» для акцентов `en-US`, `en-GB`, `en-AU`, `en-IE`, `en-ZA`, `en-IN` фразой «I was about to leave when it started raining.»; скорость 0.75 / 1 / 1.25; пользователь отмечает «слышно нормально / плохо» |
| `asr` | `webkitSpeechRecognition`, `lang='en-US'`, `maxAlternatives=3`, `interimResults=false`. Три задания: сказать «I made a decision yesterday», «She has been working here since May», и намеренно с ошибкой «He go to work every day». Показать все альтернативы. Отдельно записать: исправил ли распознаватель «go» на «goes» (важно для проверки ошибок). Обработать `onerror` (`not-allowed`, `no-speech`, `network`, `service-not-allowed`) с текстом на русском |
| `rec` | `MediaRecorder` с первым поддерживаемым из `audio/mp4`, `audio/webm`; запись 5 с → проигрывание через `<audio>`; записать выбранный `mimeType` и размер Blob |
| `storage` | `navigator.storage.persist()` и `persisted()`; IndexedDB: записать `firstSeenAt` при первом открытии и показать его при следующих (так видно, что данные пережили закрытие); `navigator.storage.estimate()` |

Плюс блок «Как установить на главный экран» (Поделиться → «На экран Домой») и кнопка «Скопировать отчёт» (Clipboard API, при ошибке — `<textarea>` с текстом).

- [ ] **Step 3: Написать `manifest.webmanifest` и `sw.js`**

Manifest: `name: "Проверка iPhone"`, `display: "standalone"`, `start_url: "./"`, иконки 192/512. `sw.js`: precache `index.html`, manifest, иконки; стратегия cache-first. В `index.html` — `<link rel="manifest">`, `<meta name="apple-mobile-web-app-capable" content="yes">`, `<link rel="apple-touch-icon">`, регистрация SW.

- [ ] **Step 4: Проверить локально в браузере**

Run: `npx --yes serve spike -l 5173` и открыть `http://localhost:5173` во встроенном браузере.
Expected: страница открывается без ошибок в консоли; раздел `tts.voices` показывает голоса (или «нет голосов»); кнопка «Скопировать отчёт» выдаёт текст из 6 строк.

- [ ] **Step 5: Commit**

```bash
git add -- .gitignore spike/
git commit -m "spike: iPhone capability check page"
```

### Task 2: Выложить по HTTPS и провести проверку с пользователем

**Files:**
- Create: `docs/superpowers/specs/2026-12-18-iphone-spike-results.md`
- Modify: `docs/superpowers/specs/2026-12-18-english-learning-app-design.md` (§7.7, §10 — по результатам)

**Interfaces:**
- Produces: файл результатов, на который опирается план 2 (выбор: распознавание речи включено / только самооценка; озвучка через `speechSynthesis` / заранее сгенерированные файлы).

- [ ] **Step 1: Спросить пользователя о публикации**

Вопрос в чате: создать на его GitHub репозиторий и включить GitHub Pages (код станет публичным; это же место потом будет хостингом приложения)? Альтернативы, если «нет»: временный HTTPS-туннель (`cloudflared tunnel --url`, требует установки через Homebrew — отдельное «да») или локальный HTTPS с самоподписанным сертификатом в одной Wi-Fi сети. Ждать ответа.

- [ ] **Step 2: Опубликовать выбранным способом**

Для GitHub Pages:
```bash
gh repo create english-app --public --source . --push
gh api -X POST repos/{owner}/english-app/pages -f "source[branch]=main" -f "source[path]=/"
```
Expected: `https://<owner>.github.io/english-app/spike/` открывается в браузере (проверить через встроенный браузер, ~1–2 мин после включения).

- [ ] **Step 3: Дать пользователю инструкцию**

Короткая инструкция в чате: открыть ссылку в Safari → пройти разделы по порядку → установить на главный экран → закрыть, открыть с иконки, повторить разделы `env` и `storage` → нажать «Скопировать отчёт» и вставить в чат. Ждать отчёт.

- [ ] **Step 4: Записать результаты и обновить дизайн**

В `2026-12-18-iphone-spike-results.md`: отчёт пользователя + выводы по каждому ключу. Решения, которые фиксируются:
- `asr` работает и не исправляет ошибки → упражнения «скажи» с автопроверкой; иначе → по умолчанию самооценка, распознавание как подсказка.
- Доступные акценты → список для озвучки диалогов.
- `tts.speak` «плохо» → в план 2 добавляется задача о заранее сгенерированных аудиофайлах.
- `rec.mimeType` → формат записей.

- [ ] **Step 5: Commit**

```bash
git add -- docs/superpowers/specs/
git commit -m "docs: iPhone spike results"
```
