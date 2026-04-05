import { Storage } from "@plasmohq/storage"

const BACKEND_URL = "https://api.your-backend.com"
const OAUTH_CLIENT_ID = "your-oauth-client-id"
const OAUTH_REDIRECT_URI = chrome.identity.getRedirectURL("oauth-callback")

const storage = new Storage()

interface StreamRequest {
  query: string
  timestamp: number
}

interface SSEChunk {
  content: string
  type: "text" | "card" | "buttons" | "error"
  done?: boolean
  metadata?: Record<string, unknown>
}

async function getAuthToken(): Promise<string | null> {
  const token = await storage.get<string>("auth_token")
  return token || null
}

async function authenticate(): Promise<string | null> {
  try {
    const authUrl = `https://accounts.google.com/o/oauth2/v2/auth?client_id=${OAUTH_CLIENT_ID}&redirect_uri=${encodeURIComponent(OAUTH_REDIRECT_URI)}&response_type=token&scope=email profile`

    const responseUrl = await chrome.identity.launchWebAuthFlow({
      url: authUrl,
      interactive: true
    })

    if (responseUrl) {
      const hash = responseUrl.split("#")[1]
      const params = new URLSearchParams(hash)
      const accessToken = params.get("access_token")

      if (accessToken) {
        await storage.set("auth_token", accessToken)
        return accessToken
      }
    }
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : "Unknown error"
    console.error("[Background] Authentication failed:", errorMessage)
  }

  return null
}

async function proxyStreamToBackend(
  request: StreamRequest,
  port: chrome.runtime.Port
): Promise<void> {
  const authToken = await getAuthToken()
  const abortController = new AbortController()

  // Отменяем fetch при отключении порта
  const disconnectHandler = () => {
    abortController.abort()
  }
  port.onDisconnect.addListener(disconnectHandler)

  try {
    const response = await fetch(`${BACKEND_URL}/v1/agent/stream`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "text/event-stream",
        ...(authToken && { Authorization: `Bearer ${authToken}` })
      },
      body: JSON.stringify(request),
      signal: abortController.signal
    })

    if (!response.ok) {
      port.postMessage({
        error: `HTTP ${response.status}: ${response.statusText}`
      })
      return
    }

    const reader = response.body?.getReader()
    if (!reader) {
      port.postMessage({
        error: "Response body is not readable"
      })
      return
    }

    const decoder = new TextDecoder()
    let buffer = ""

    while (true) {
      const { done, value } = await reader.read()

      if (done) {
        break
      }

      const chunk = decoder.decode(value, { stream: true })
      buffer += chunk

      const lines = buffer.split("\n")
      buffer = lines.pop() || ""

      for (const line of lines) {
        if (line.startsWith("data: ")) {
          const data = line.slice(6)
          try {
            const parsed: SSEChunk = JSON.parse(data)
            port.postMessage(parsed)
          } catch {
            // Пропускаем невалидный JSON
          }
        }
      }
    }

    port.postMessage({ done: true })
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") {
      // Порт отключился, тихо выходим
      return
    }
    const errorMessage = error instanceof Error ? error.message : "Unknown error"
    port.postMessage({
      error: errorMessage
    })
  } finally {
    port.onDisconnect.removeListener(disconnectHandler)
  }
}

async function syncHistory(): Promise<void> {
  const authToken = await getAuthToken()
  if (!authToken) {
    return
  }

  try {
    const messages = await storage.get<unknown[]>("chat_messages")
    const lastSyncTimestamp = await storage.get<number>("last_sync_timestamp")

    const response = await fetch(`${BACKEND_URL}/v1/sync/history`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${authToken}`
      },
      body: JSON.stringify({
        messages: messages || [],
        lastSyncTimestamp: lastSyncTimestamp || 0
      })
    })

    if (response.ok) {
      const data = await response.json()
      if (data.messages) {
        await storage.set("chat_messages", data.messages)
        await storage.set("last_sync_timestamp", Date.now())
      }
    }
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : "Unknown error"
    console.warn("[Background] History sync failed:", errorMessage)
  }
}

// Обработка подключений от расширенных скриптов
chrome.runtime.onConnect.addListener((port) => {
  if (port.name === "sse-stream") {
    port.onMessage.addListener(async (msg) => {
      if (msg.type === "start_stream") {
        await proxyStreamToBackend(msg.data, port)
      } else if (msg.type === "stop_stream") {
        port.disconnect()
      }
    })

    port.onDisconnect.addListener(() => {
      // Очистка при отключении
    })
  }
})

// Обработка сообщений из content script или popup
chrome.runtime.onMessage.addListener(
  (
    message: { type: string; data?: unknown },
    _sender: chrome.runtime.MessageSender,
    sendResponse: (response: unknown) => void
  ) => {
    if (message.type === "authenticate") {
      authenticate().then((token) => {
        sendResponse({ success: !!token, token })
      })
      return true
    }

    if (message.type === "sync_history") {
      syncHistory().then(() => {
        sendResponse({ success: true })
      })
      return true
    }

    if (message.type === "get_token") {
      getAuthToken().then((token) => {
        sendResponse({ token })
      })
      return true
    }

    sendResponse({ success: false })
    return false
  }
)

// Инициализация при загрузке расширения
chrome.runtime.onInstalled.addListener(() => {
  // Plasmo автоматически настраивает sidePanel
})

// Обработка клика по иконке расширения
chrome.action.onClicked.addListener(async (tab) => {
  try {
    await chrome.sidePanel.open({ windowId: tab.windowId })
  } catch {
    // Side Panel не поддерживается, открываем popup
    chrome.action.openPopup()
  }
})

export {}
