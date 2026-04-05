# Smart Browser Assistant — Умный браузерный помощник

> **Дата создания:** 2026-04-03
> **AI-модели:** Qwen (DashScope), YandexGPT, Groq, OpenRouter, Gemini
> **Стек:** Plasmo (MV3) + React 18 + TypeScript + Tailwind CSS + Zustand + FastAPI

---

## 📋 Содержание

1. [Возможности](#возможности)
2. [Архитектура](#архитектура)
3. [Структура файлов](#структура-файлов)
4. [Настройка бэкенда](#настройка-бэкенда)
5. [Настройка расширения](#настройка-расширения)
6. [Запуск](#запуск)
7. [Debug-система](#debug-система)
8. [Альтернативные AI-провайдеры](#альтернативные-ai-провайдеры)

---

## Возможности

- 💬 **AI-чат** — задавайте вопросы о товарах, получайте конкретные модели с ценами
- 🛒 **Карточки товаров** — с рейтингами, отзывами, ссылками на маркетплейсы
- 🔄 **SSE-стриминг** — ответ появляется в реальном времени, токен за токеном
- 🌗 **Авто-тема** — переключение светлой/тёмной темы
- 🐛 **Debug-панель** — кнопка `?` для просмотра логов
- 📱 **Side Panel** — боковая панель в Chrome (popup для Firefox/Safari)

---

## Архитектура

```
Пользователь
    ↓
Chrome Extension (Side Panel / Popup)
    ↓ [POST http://localhost:8000/v1/agent/stream]
FastAPI Backend (Python)
    ↓ [AI Provider API]
Qwen / YandexGPT / Groq / OpenRouter / Gemini
    ↓ [SSE Streaming]
Extension → Zustand Store → UI (React)
```

### Поток данных:
1. Пользователь пишет запрос в Side Panel
2. Extension отправляет POST на `http://localhost:8000/v1/agent/stream`
3. Backend вызывает AI-провайдер с системным промптом
4. AI стримит ответ по SSE
5. Extension парсит SSE-чанки и рендерит в реальном времени
6. Сообщения сохраняются в `chrome.storage.local` через Zustand

---

## Структура файлов

```
├── backend/
│   ├── main.py                 # FastAPI + SSE-стриминг к AI
│   ├── requirements.txt        # Python зависимости
│   ├── .env                    # API ключи (НЕ коммитить!)
│   └── .env.example            # Шаблон
├── src/
│   ├── sidepanel.tsx           # Основной UI (Chromium Side Panel)
│   ├── popup.tsx               # Фоллбэк (Firefox/Safari)
│   ├── styles.css              # Tailwind + кастомные CSS-переменные
│   ├── background/index.ts     # Service Worker (OAuth, SSE proxy)
│   └── lib/
│       ├── debug.ts            # Debug-система с UI-панелью
│       ├── useTheme.ts         # Авто-тема (prefers-color-scheme)
│       ├── useSSEStream.ts     # SSE-хук с retry + mock-режим
│       ├── useCloudSync.ts     # Zustand store + chrome.storage
│       └── components/
│           ├── ChatWindow.tsx  # Чат с Error Boundary
│           ├── MarkdownRenderer.tsx  # react-markdown
│           ├── ProductCard.tsx # Карточка товара
│           ├── ActionButtons.tsx  # Кнопки действий
│           └── DebugPanel.tsx  # UI-панель логов
├── package.json
├── plasmo.config.ts
├── tailwind.config.js
├── tsconfig.json
└── README.md
```

---

## Настройка бэкенда

### 1. Выбрать AI-провайдер

#### Qwen (DashScope / Alibaba Cloud) — **рекомендуемый**
1. Зарегистрируйтесь на https://dashscope.console.aliyun.com/
2. Создайте API ключ
3. Модель: `qwen-plus`

#### YandexGPT — для России
1. https://console.cloud.yandex.ru/
2. Создайте каталог → Сервисный аккаунт → Авторизационный ключ
3. Скопируйте ключ (начинается с `AQVN...`)

#### Groq
1. https://console.groq.com/
2. Модель: `llama-3.1-70b-versatile`

#### OpenRouter
1. https://openrouter.ai/
2. Рекомендованная модель: `qwen/qwen-2.5-72b-instruct`

#### Gemini (Google)
1. https://aistudio.google.com/
2. Модель: `gemini-2.0-flash`

### 2. Вставить ключ в `backend/.env`

```env
AI_PROVIDER=qwen
QWEN_API_KEY=ваш-ключ-от-dashscope
QWEN_MODEL=qwen-plus
```

### 3. Запустить бэкенд

```bash
cd backend
pip install -r requirements.txt
python main.py
```

**Проверка:** http://localhost:8000/health
```json
{"status": "ok", "provider": "qwen", "model": "qwen-plus", "api_key_set": true}
```

---

## Настройка расширения

### 1. Установить зависимости

```bash
npm install --ignore-scripts
```

> `--ignore-scripts` нужен для обхода ошибки `sharp` на Windows

### 2. Собрать

```bash
npm run build
```

### 3. Загрузить в Chrome

1. Откройте `chrome://extensions`
2. Включите **Режим разработчика**
3. Нажмите **Загрузить распакованное расширение**
4. Выберите: `build/chrome-mv3-prod`

---

## Запуск

### Терминал 1 — Бэкенд:
```bash
cd backend
python main.py
```

### Терминал 2 — Extension (dev):
```bash
npm run dev
```

### Или prod-сборка:
```bash
npm run build
# Загрузите build/chrome-mv3-prod в Chrome
```

---

## Debug-система

### Как использовать:

1. Откройте Side Panel расширения
2. Нажмите кнопку **`?`** в правом нижнем углу
3. Откроется панель дебага с цветными логами

### Цвета логов:

| Цвет | Уровень | Описание |
|------|---------|----------|
| 🔵 Голубой | INFO | Информационные события |
| ⚪ Серый | DEBUG | Детали для отладки |
| 🟠 Оранжевый | WARN | Предупреждения |
| 🔴 Красный | ERROR | Ошибки |

### Функции панели:

- **📋 Copy** — скопировать все логи в JSON
- **🗑️ Clear** — очистить логи
- **Фильтры** по уровню и модулю
- **Поиск** по тексту

---

## Альтернативные AI-провайдеры

### Mock-режим (без AI)

Если бэкенд не запущен, включите mock-режим в `src/lib/useSSEStream.ts`:

```typescript
const USE_MOCK = true
```

Mock-режим отвечает шаблонными ответами с конкретными товарами для:
- Мониторы, ноутбуки, видеокарты
- Клавиатуры, мыши
- Приветствия

### Ollama (локально, без интернета)

```bash
pip install ollama
ollama pull llama3.1:8b
```

Затем в `backend/main.py` измените URL на `http://localhost:11434/v1`

---

## Полезные ссылки

- DashScope (Qwen): https://dashscope.console.aliyun.com/
- Yandex Cloud: https://console.cloud.yandex.ru/
- Groq: https://console.groq.com/
- OpenRouter: https://openrouter.ai/
- Google AI Studio: https://aistudio.google.com/
- Plasmo: https://docs.plasmo.com/
- Ollama: https://ollama.ai/
