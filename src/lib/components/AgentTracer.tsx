import React, { useState, useEffect } from "react"

interface AgentStep {
  id: string
  tool: string
  args: Record<string, unknown>
  status: "pending" | "success" | "error"
  result_preview: string | null
  error: string | null
  duration_ms: number
  timestamp: number
}

interface AgentTracerProps {
  isOpen: boolean
  onClose: () => void
}

const toolIcons: Record<string, string> = {
  extract_constraints: "🔍",
  search_products: "🛒",
  search_news: "📰",
  find_cheapest: "💰",
}

const statusColors: Record<string, string> = {
  pending: "#fbbf24",
  success: "#22c55e",
  error: "#ef4444",
}

export const AgentTracer: React.FC<AgentTracerProps> = ({ isOpen, onClose }) => {
  const [steps, setSteps] = useState<AgentStep[]>([])
  const [expandedId, setExpandedId] = useState<string | null>(null)
  const [autoRefresh, setAutoRefresh] = useState(true)

  const fetchSteps = async () => {
    try {
      const res = await fetch("http://localhost:8000/v1/mcp/log")
      const data = await res.json()
      setSteps(data.steps || [])
    } catch {
      // ignore
    }
  }

  useEffect(() => {
    if (!isOpen) return
    fetchSteps()
    if (!autoRefresh) return
    const interval = setInterval(fetchSteps, 1000)
    return () => clearInterval(interval)
  }, [isOpen, autoRefresh])

  if (!isOpen) return null

  return (
    <div className="fixed inset-0 z-[99999] flex flex-col bg-black/90 backdrop-blur-sm" style={{ fontFamily: "monospace" }}>
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-gray-700">
        <div className="flex items-center gap-3">
          <h2 className="text-lg font-bold text-white">🤖 Трассировка агента</h2>
          <span className="text-xs text-gray-400">Total: {steps.length}</span>
        </div>
        <div className="flex gap-2">
          <button
            onClick={() => setAutoRefresh(!autoRefresh)}
            className={`px-3 py-1 text-xs rounded ${autoRefresh ? "bg-green-700" : "bg-gray-700"} text-white`}
          >
            {autoRefresh ? "⏸ Авто" : "▶ Авто"}
          </button>
          <button
            onClick={fetchSteps}
            className="px-3 py-1 text-xs bg-blue-700 text-white rounded hover:bg-blue-600"
          >
            🔄 Обновить
          </button>
          <button
            onClick={onClose}
            className="px-3 py-1 text-xs bg-gray-700 text-white rounded hover:bg-gray-600"
          >
            ✕
          </button>
        </div>
      </div>

      {/* Steps */}
      <div className="flex-1 overflow-y-auto">
        {steps.length === 0 ? (
          <div className="flex items-center justify-center h-full text-gray-500 text-sm">
            Нет шагов. Отправьте запрос агенту.
          </div>
        ) : (
          <div className="max-w-2xl mx-auto p-4 space-y-3">
            {steps.map((step, index) => (
              <div
                key={step.id}
                className="border border-gray-800 rounded-lg overflow-hidden cursor-pointer hover:bg-gray-800/50 transition-colors"
                onClick={() => setExpandedId(expandedId === step.id ? null : step.id)}
              >
                <div className="flex items-center gap-3 px-4 py-3">
                  <span className="text-2xl">{toolIcons[step.tool] || "⚙️"}</span>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-white font-mono text-sm font-semibold">
                        {step.tool}
                      </span>
                      <span
                        className="px-2 py-0.5 text-xs rounded-full text-white font-semibold"
                        style={{ backgroundColor: statusColors[step.status] }}
                      >
                        {step.status}
                      </span>
                    </div>
                    <div className="text-gray-500 text-xs font-mono mt-0.5">
                      Шаг {index + 1} • {step.duration_ms > 0 ? `${step.duration_ms.toFixed(0)}ms` : "ожидание"}
                    </div>
                  </div>
                  <span className="text-gray-500">
                    {expandedId === step.id ? "▼" : "▶"}
                  </span>
                </div>

                {expandedId === step.id && (
                  <div className="border-t border-gray-800 px-4 py-3 space-y-2">
                    {step.args && Object.keys(step.args).length > 0 && (
                      <div>
                        <div className="text-gray-500 text-xs font-semibold mb-1">АРГУМЕНТЫ:</div>
                        <pre className="text-xs text-cyan-400 bg-black/30 p-2 rounded overflow-x-auto">
                          {JSON.stringify(step.args, null, 2)}
                        </pre>
                      </div>
                    )}
                    {step.result_preview && (
                      <div>
                        <div className="text-gray-500 text-xs font-semibold mb-1">РЕЗУЛЬТАТ:</div>
                        <pre className="text-xs text-green-400 bg-black/30 p-2 rounded overflow-x-auto whitespace-pre-wrap">
                          {step.result_preview.length > 500 ? step.result_preview.slice(0, 500) + "..." : step.result_preview}
                        </pre>
                      </div>
                    )}
                    {step.error && (
                      <div>
                        <div className="text-gray-500 text-xs font-semibold mb-1">ОШИБКА:</div>
                        <pre className="text-xs text-red-400 bg-black/30 p-2 rounded overflow-x-auto">
                          {step.error}
                        </pre>
                      </div>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
