import { useEffect, useCallback, useState } from "react"
import { useTheme } from "~lib/useTheme"
import { useSSEStream, SSEMessage } from "~lib/useSSEStream"
import { useMessageStore } from "~lib/useCloudSync"
import { ChatWindow } from "~lib/components/ChatWindow"
import "~styles.css"

const BACKEND_URL = "http://localhost:8000/v1/agent/stream"

export default function SidePanelApp() {
  useTheme()

  return <ChatApp />
}

function ChatApp() {
  const addMessage = useMessageStore((state) => state.addMessage)
  const updateStreaming = useMessageStore((state) => state.updateStreaming)
  const loadFromStorage = useMessageStore((state) => state.loadFromStorage)
  const [isReady, setIsReady] = useState<boolean>(false)

  const handleSSEMessage = useCallback((message: SSEMessage): void => {
    if (message.done) return
    if (message.type === "error") return
    if (!message.content) return
    updateStreaming(message.content, message.type as "text" | "card" | "buttons", message.metadata)
  }, [updateStreaming])

  const handleSSEComplete = useCallback((): void => {}, [])

  const handleSSEError = useCallback((error: Error): void => {
    console.error("SSE error:", error.message)
  }, [])

  const { startStream, stopStream, isStreaming } = useSSEStream({
    enabled: true,
    onMessage: handleSSEMessage,
    onComplete: handleSSEComplete,
    onError: handleSSEError
  })

  useEffect(() => {
    loadFromStorage().then(() => {
      setIsReady(true)
    }).catch(() => {
      setIsReady(true)
    })
  }, [loadFromStorage])

  const handleSendMessage = useCallback((content: string): void => {
    addMessage({
      role: "user",
      content,
      type: "text"
    })

    startStream(BACKEND_URL, {
      query: content,
      timestamp: Date.now()
    })
  }, [addMessage, startStream])

  const handleStopStreaming = useCallback((): void => {
    stopStream()
  }, [stopStream])

  if (!isReady) {
    return (
      <div className="flex items-center justify-center h-screen">
        <div className="text-center">
          <div className="animate-spin text-3xl mb-2">⚙️</div>
          <p className="text-sm text-gray-600 dark:text-gray-400">Загрузка...</p>
        </div>
      </div>
    )
  }

  return (
    <div className="relative h-screen w-screen bg-white dark:bg-dark-bg">
      <ChatWindow
        isStreaming={isStreaming}
        onSendMessage={handleSendMessage}
        onStopStreaming={handleStopStreaming}
      />
    </div>
  )
}
