import { create } from "zustand"
import { Storage } from "@plasmohq/storage"

export interface ChatMessage {
  id: string
  role: "user" | "assistant"
  content: string
  type: "text" | "card" | "buttons"
  timestamp: number
  metadata?: Record<string, unknown>
}

interface MessageState {
  messages: ChatMessage[]
  isLoading: boolean
  authToken: string | null
  lastSyncTimestamp: number
}

interface MessageActions {
  addMessage: (message: Omit<ChatMessage, "id" | "timestamp">) => void
  updateStreaming: (content: string, type: "text" | "card" | "buttons" | "error", metadata?: Record<string, unknown>) => void
  finalizeStreaming: () => void
  clearMessages: () => void
  setAuthToken: (token: string | null) => void
  syncWithCloud: () => Promise<void>
  loadFromStorage: () => Promise<void>
}

const storage = new Storage()

// Debounce для сохранения — сбрасываем таймер при каждом вызове
// Сохраняем через 5 секунд после последнего обновления
let saveTimeout: ReturnType<typeof setTimeout> | null = null
function debouncedSave(messages: ChatMessage[]): void {
  if (saveTimeout) {
    clearTimeout(saveTimeout)
  }
  saveTimeout = setTimeout(() => {
    saveTimeout = null
    storage.set("chat_messages", messages).catch(() => {
      // Тихо игнорируем ошибки quota — сообщения сохранятся при finalizeStreaming
    })
  }, 5000)
}

export const useMessageStore = create<MessageState & MessageActions>((set, get) => ({
  messages: [],
  isLoading: false,
  authToken: null,
  lastSyncTimestamp: 0,

  addMessage: (message: Omit<ChatMessage, "id" | "timestamp">): void => {
    const newMessage: ChatMessage = {
      ...message,
      id: `msg_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`,
      timestamp: Date.now()
    }

    set((state) => {
      const updatedMessages = [...state.messages, newMessage]
      // Сохраняем сразу — addMessage вызывается только для user сообщений
      storage.set("chat_messages", updatedMessages).catch(() => {})
      return { messages: updatedMessages }
    })
  },

  updateStreaming: (content: string, type: "text" | "card" | "buttons" | "error", metadata?: Record<string, unknown>): void => {
    set((state) => {
      if (!content && state.messages.length === 0) {
        return state
      }
      const messages = [...state.messages]
      const lastMessage = messages[messages.length - 1]

      if (lastMessage && lastMessage.role === "assistant") {
        if (type !== "text" && metadata) {
          if (!content) {
            const newMessage: ChatMessage = {
              id: `msg_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`,
              role: "assistant",
              content: "",
              type: type as "text" | "card" | "buttons",
              timestamp: Date.now(),
              metadata
            }
            messages.push(newMessage)
          } else {
            lastMessage.content = content
            lastMessage.type = type as "text" | "card" | "buttons"
            lastMessage.metadata = metadata
          }
        } else if (type === "text") {
          lastMessage.content = content
          lastMessage.type = "text"
        }
      } else {
        if (!content && type === "text") {
          return state
        }
        const newMessage: ChatMessage = {
          id: `msg_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`,
          role: "assistant",
          content: content || "",
          type: type === "error" ? "text" : (type as "text" | "card" | "buttons"),
          timestamp: Date.now(),
          metadata
        }
        messages.push(newMessage)
      }

      return { messages }
    })

    // Debounced save — не чаще 2 секунд, чтобы не превысить quota
    debouncedSave(get().messages)
  },

  finalizeStreaming: (): void => {
    // Завершение стрима — сохраняем немедленно
    if (saveTimeout) {
      clearTimeout(saveTimeout)
      saveTimeout = null
    }
    storage.set("chat_messages", get().messages).catch(() => {})
  },

  clearMessages: (): void => {
    set({ messages: [] })
    storage.set("chat_messages", []).catch(() => {})
  },

  setAuthToken: (token: string | null): void => {
    set({ authToken: token })
    if (token) {
      storage.set("auth_token", token)
    } else {
      storage.remove("auth_token")
    }
  },

  syncWithCloud: async (): Promise<void> => {
    const { authToken, messages, lastSyncTimestamp } = get()

    if (!authToken) {
      return
    }

    try {
      const response = await fetch("https://api.your-backend.com/v1/sync/history", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${authToken}`
        },
        body: JSON.stringify({
          messages,
          lastSyncTimestamp
        })
      })

      if (response.ok) {
        const data = await response.json()
        set({
          messages: data.messages || messages,
          lastSyncTimestamp: Date.now()
        })
        storage.set("chat_messages", data.messages || messages)
        storage.set("last_sync_timestamp", Date.now())
      }
    } catch {
      // Синхронизация не удалась, продолжаем работу с локальными данными
    }
  },

  loadFromStorage: async (): Promise<void> => {
    try {
      const messages = await storage.get<ChatMessage[]>("chat_messages")
      const token = await storage.get<string>("auth_token")
      const lastSyncTimestamp = await storage.get<number>("last_sync_timestamp")

      set({
        messages: messages || [],
        authToken: token || null,
        lastSyncTimestamp: lastSyncTimestamp || 0
      })
    } catch {
      set({ messages: [], authToken: null, lastSyncTimestamp: 0 })
    }
  }
}))
