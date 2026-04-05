import React, { useRef, useEffect, useState } from "react"
import { useMessageStore } from "../useCloudSync"
import { MarkdownRenderer } from "./MarkdownRenderer"

interface ChatWindowProps {
  isStreaming: boolean
  onSendMessage: (message: string) => void
  onStopStreaming: () => void
}

export const ChatWindow: React.FC<ChatWindowProps> = ({
  isStreaming,
  onSendMessage,
  onStopStreaming
}) => {
  const messages = useMessageStore((state) => state.messages)
  const messagesEndRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const [inputValue, setInputValue] = useState<string>("")

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" })
  }, [messages.length])

  const handleSubmit = (e: React.FormEvent): void => {
    e.preventDefault()
    const trimmed = inputValue.trim()
    if (!trimmed || isStreaming) return
    onSendMessage(trimmed)
    setInputValue("")
  }

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>): void => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault()
      handleSubmit(e)
    }
  }

  const handleInputChange = (e: React.ChangeEvent<HTMLTextAreaElement>): void => {
    setInputValue(e.target.value)
    if (inputRef.current) {
      inputRef.current.style.height = "auto"
      inputRef.current.style.height = `${Math.min(inputRef.current.scrollHeight, 120)}px`
    }
  }

  const formatTime = (timestamp: number): string => {
    const date = new Date(timestamp)
    return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
  }

  return (
    <div className="chat-container" role="main" aria-label="Окно чата">
      <div
        className="messages-container"
        role="log"
        aria-live="polite"
        aria-label="Сообщения"
      >
        {messages.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full text-center px-4">
            <div className="text-4xl mb-3" aria-hidden="true">
              💬
            </div>
            <h2 className="text-lg font-semibold mb-2">
              Чем я могу помочь?
            </h2>
            <p className="text-sm text-gray-600 dark:text-gray-400">
              Задайте вопрос, и я найду ответ для вас
            </p>
          </div>
        ) : (
          messages.map((msg) => (
            <div
              key={msg.id}
              className={`message-animate mb-4 flex ${
                msg.role === "user" ? "justify-end" : "justify-start"
              }`}
              role="article"
              aria-label={`${msg.role === "user" ? "Вы" : "Ассистент"}: ${(msg.content || "").slice(0, 50)}`}
            >
              <div
                className={`max-w-xs rounded-lg px-4 py-2 ${
                  msg.role === "user"
                    ? "bg-primary-600 text-white"
                    : "bg-gray-200 dark:bg-gray-700 text-gray-900 dark:text-gray-100"
                }`}
              >
                {msg.role === "user" ? (
                  <p className="text-sm whitespace-pre-wrap">{msg.content}</p>
                ) : (
                  <MarkdownRenderer
                    content={msg.content}
                    type={msg.type}
                    metadata={msg.metadata}
                  />
                )}
                <div
                  className={`text-xs mt-1 ${
                    msg.role === "user"
                      ? "text-primary-200"
                      : "text-gray-500 dark:text-gray-400"
                  }`}
                >
                  {formatTime(msg.timestamp)}
                </div>
              </div>
            </div>
          ))
        )}

        {isStreaming && (
          <div className="message-animate mb-4 flex justify-start">
            <div className="max-w-xs rounded-lg px-4 py-2 bg-gray-200 dark:bg-gray-700">
              <div className="flex items-center gap-2" role="status" aria-label="Ассистент печатает">
                <div className="flex gap-1">
                  <span className="w-2 h-2 bg-gray-500 dark:bg-gray-400 rounded-full animate-bounce" style={{ animationDelay: "0ms" }} />
                  <span className="w-2 h-2 bg-gray-500 dark:bg-gray-400 rounded-full animate-bounce" style={{ animationDelay: "150ms" }} />
                  <span className="w-2 h-2 bg-gray-500 dark:bg-gray-400 rounded-full animate-bounce" style={{ animationDelay: "300ms" }} />
                </div>
                <span className="text-sm text-gray-600 dark:text-gray-400">
                  Ассистент печатает...
                </span>
              </div>
            </div>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      <div className="input-container">
        <form onSubmit={handleSubmit} className="flex gap-2">
          <textarea
            ref={inputRef}
            className="chat-input flex-1"
            placeholder="Введите сообщение..."
            value={inputValue}
            onChange={handleInputChange}
            onKeyDown={handleKeyDown}
            disabled={isStreaming}
            rows={1}
            aria-label="Поле ввода сообщения"
          />
          <button
            type="submit"
            disabled={isStreaming || !inputValue.trim()}
            className="action-button px-4 py-2 bg-primary-600 text-white border-primary-600 hover:bg-primary-700 disabled:opacity-50 disabled:cursor-not-allowed"
            aria-label="Отправить сообщение"
          >
            <span aria-hidden="true">➤</span>
          </button>
          {isStreaming && (
            <button
              type="button"
              onClick={onStopStreaming}
              className="action-button px-4 py-2 bg-red-600 text-white border-red-600 hover:bg-red-700"
              aria-label="Остановить генерацию"
            >
              <span aria-hidden="true">⏹</span>
            </button>
          )}
        </form>
      </div>
    </div>
  )
}
