import { useState, useEffect, useRef, useCallback } from "react"

export interface SSEMessage {
  content: string
  type: "text" | "card" | "buttons" | "error"
  done?: boolean
  metadata?: Record<string, unknown>
}

interface UseSSEStreamOptions {
  enabled: boolean
  onMessage: (message: SSEMessage) => void
  onComplete: () => void
  onError: (error: Error) => void
}

interface UseSSEStreamReturn {
  startStream: (url: string, body: Record<string, unknown>) => void
  stopStream: () => void
  isStreaming: boolean
  error: Error | null
}

const USE_MOCK = false
const MOCK_DELAY = 80

interface ProductData {
  name: string
  price: string
  currency: string
  rating: number
  reviewCount: number
  url?: string
  source?: string
  description: string
}

function generateMockResponse(query: string): {
  intro: string
  products: ProductData[]
  conclusion: string
  buttons: { label: string; action: string; variant: "primary" | "secondary" }[]
} {
  const q = query.toLowerCase()

  if (q.includes("монитор") || q.includes("дисплей")) {
    return {
      intro: `Нашёл отличные игровые мониторы по запросу «${query}». Вот лучшие варианты:`,
      products: [
        {
          name: "ASUS ROG Swift PG27AQN 27\"",
          price: "54 990",
          currency: "₽",
          rating: 4.8,
          reviewCount: 234,
          source: "dns",
          description: "27\", 2560×1440, IPS, 360 Гц, 1 мс, G-Sync, HDR600. Идеален для киберспорта."
        },
        {
          name: "Samsung Odyssey G7 32\"",
          price: "42 490",
          currency: "₽",
          rating: 4.6,
          reviewCount: 567,
          source: "ozon",
          description: "32\", 2560×1440, VA изогнутый, 240 Гц, 1 мс, FreeSync Premium Pro."
        },
        {
          name: "LG 27GP850-B 27\"",
          price: "32 990",
          currency: "₽",
          rating: 4.7,
          reviewCount: 891,
          source: "wildberries",
          description: "27\", 2560×1440, Nano IPS, 165 Гц (разгон 180), 1 мс, G-Sync Compatible."
        }
      ],
      conclusion: "**ASUS** — лучший для шутеров (360 Гц). **Samsung** — самый большой экран. **LG** — лучшее соотношение цена/качество.",
      buttons: [
        { label: "🔍 Сравнить все", action: "compare", variant: "primary" },
        { label: "🏪 Открыть магазин", action: "open", variant: "secondary" },
        { label: "📋 Показать ещё", action: "more", variant: "secondary" }
      ]
    }
  }

  if (q.includes("ноутбук") || q.includes("лаптоп")) {
    return {
      intro: `Подобрал игровые ноутбуки по запросу «${query}»:`,
      products: [
        {
          name: "Lenovo Legion Pro 5i 16\"",
          price: "129 990",
          currency: "₽",
          rating: 4.7,
          reviewCount: 412,
          source: "mvideo",
          description: "Intel i7-14700HX, RTX 4070, 16 ГБ, 1 ТБ SSD, 16\" 2560×1600 165 Гц."
        },
        {
          name: "ASUS TUF Gaming A15",
          price: "94 990",
          currency: "₽",
          rating: 4.5,
          reviewCount: 678,
          source: "dns",
          description: "AMD Ryzen 7 7735HS, RTX 4060, 16 ГБ, 512 ГБ SSD, 15.6\" FHD 144 Гц."
        },
        {
          name: "MSI Raider GE78 HX",
          price: "199 990",
          currency: "₽",
          rating: 4.9,
          reviewCount: 156,
          source: "ozon",
          description: "Intel i9-14900HX, RTX 4080, 32 ГБ, 2 ТБ SSD, 17\" QHD+ 240 Гц Mini LED."
        }
      ],
      conclusion: "**Lenovo** — оптимальный выбор. **ASUS** — бюджетный вариант. **MSI** — максимум производительности.",
      buttons: [
        { label: "🔍 Сравнить все", action: "compare", variant: "primary" },
        { label: "🏪 Открыть магазин", action: "open", variant: "secondary" },
        { label: "📋 Показать ещё", action: "more", variant: "secondary" }
      ]
    }
  }

  if (q.includes("видеокарт") || q.includes("gpu") || q.includes("rtx") || q.includes("geforce") || q.includes("радеон")) {
    return {
      intro: `Вот лучшие видеокарты по запросу «${query}»:`,
      products: [
        {
          name: "NVIDIA GeForce RTX 4070 Super",
          price: "59 990",
          currency: "₽",
          rating: 4.8,
          reviewCount: 1203,
          source: "dns",
          description: "12 ГБ GDDR6X, 2475 МГц, DLSS 3.0, Ray Tracing. Отлична для 1440p гейминга."
        },
        {
          name: "NVIDIA GeForce RTX 4080 Super",
          price: "89 990",
          currency: "₽",
          rating: 4.9,
          reviewCount: 534,
          source: "mvideo",
          description: "16 ГБ GDDR6X, 2550 МГц, DLSS 3.0. Для 4K гейминга и стриминга."
        },
        {
          name: "AMD Radeon RX 7800 XT",
          price: "47 990",
          currency: "₽",
          rating: 4.6,
          reviewCount: 876,
          source: "ozon",
          description: "16 ГБ GDDR6, 2430 МГц, FSR 3. Лучшее соотношение цена/производительность."
        }
      ],
      conclusion: "**RTX 4070 Super** — лучший выбор для 1440p. **RTX 4080 Super** — для 4K. **RX 7800 XT** — бюджетная альтернатива.",
      buttons: [
        { label: "🔍 Сравнить все", action: "compare", variant: "primary" },
        { label: "🏪 Открыть магазин", action: "open", variant: "secondary" },
        { label: "📋 Показать ещё", action: "more", variant: "secondary" }
      ]
    }
  }

  if (q.includes("клавиатур") || q.includes("keyboard") || q.includes("механическ")) {
    return {
      intro: `Нашёл механические клавиатуры по запросу «${query}»:`,
      products: [
        {
          name: "Keychron Q1 Pro",
          price: "14 990",
          currency: "₽",
          rating: 4.7,
          reviewCount: 445,
          source: "ozon",
          description: "75%, Gateron Jupiter Brown, Bluetooth + 2.4 ГГц, алюминиевый корпус, RGB."
        },
        {
          name: "Wooting 60HE",
          price: "17 490",
          currency: "₽",
          rating: 4.9,
          reviewCount: 312,
          source: "aliexpress",
          description: "60%, аналоговые свитчи, Rapid Trigger, 8000 Гц опрос. Лучшая для шутеров."
        },
        {
          name: "Ducky One 3 SF",
          price: "11 990",
          currency: "₽",
          rating: 4.6,
          reviewCount: 678,
          source: "wildberries",
          description: "65%, Cherry MX Brown, hot-swap, PBT кейкапы, USB-C."
        }
      ],
      conclusion: "**Wooting 60HE** — лучшая для игр. **Keychron Q1 Pro** — универсальная. **Ducky One 3** — бюджетная.",
      buttons: [
        { label: "🔍 Сравнить все", action: "compare", variant: "primary" },
        { label: "🏪 Открыть магазин", action: "open", variant: "secondary" },
        { label: "📋 Показать ещё", action: "more", variant: "secondary" }
      ]
    }
  }

  if (q.includes("привет") || q.includes("здравствуй") || q.includes("hello") || q.includes("hi")) {
    return {
      intro: "Привет! 👋 Я ваш умный браузерный помощник.\n\nМогу помочь с:\n- **Поиском товаров** — мониторы, ноутбуки, видеокарты\n- **Сравнением цен** — найду лучшие предложения на Ozon, Wildberries, DNS, М.Видео, AliExpress\n- **Анализом характеристик** — подберу модель под ваш бюджет\n\nПросто напишите, что ищете!",
      products: [],
      conclusion: "",
      buttons: [
        { label: "🖥️ Найти монитор", action: "search_monitor", variant: "primary" },
        { label: "💻 Найти ноутбук", action: "search_laptop", variant: "primary" },
        { label: "🎮 Найти видеокарту", action: "search_gpu", variant: "secondary" }
      ]
    }
  }

  if (q.includes("мышь") || q.includes("mouse")) {
    return {
      intro: `Лучшие игровые мыши по запросу «${query}»:`,
      products: [
        {
          name: "Logitech G Pro X Superlight 2",
          price: "12 990",
          currency: "₽",
          rating: 4.9,
          reviewCount: 1567,
          source: "dns",
          description: "60 г, HERO 2 сенсор, 44 000 DPI, 95 часов автономности. Выбор про-игроков."
        },
        {
          name: "Razer DeathAdder V3 Pro",
          price: "11 490",
          currency: "₽",
          rating: 4.8,
          reviewCount: 892,
          source: "ozon",
          description: "63 г, Focus Pro 30K сенсор, 90 часов, эргономичная форма."
        },
        {
          name: "Zowie EC2-CW",
          price: "8 990",
          currency: "₽",
          rating: 4.6,
          reviewCount: 445,
          source: "wildberries",
          description: "77 г, беспроводная, 3360 сенсор, классическая эргономичная форма."
        }
      ],
      conclusion: "**Logitech G Pro X** — лучшая для шутеров. **Razer V3 Pro** — для больших рук. **Zowie EC2** — бюджетная.",
      buttons: [
        { label: "🔍 Сравнить все", action: "compare", variant: "primary" },
        { label: "🏪 Открыть магазин", action: "open", variant: "secondary" },
        { label: "📋 Показать ещё", action: "more", variant: "secondary" }
      ]
    }
  }

  // Default response for unknown queries
  return {
    intro: `Вот что я нашёл по запросу «${query}»:`,
    products: [
      {
        name: "Пример товара — Вариант A",
        price: "12 990",
        currency: "₽",
        rating: 4.5,
        reviewCount: 120,
        source: "ozon",
        description: "Описание товара с основными характеристиками и преимуществами."
      },
      {
        name: "Пример товара — Вариант B",
        price: "15 490",
        currency: "₽",
        rating: 4.7,
        reviewCount: 89,
        source: "dns",
        description: "Более продвинутая модель с дополнительными функциями."
      }
    ],
    conclusion: "Уточните ваш запрос — например, укажите бюджет, бренд или ключевые характеристики, и я подберу более точные варианты.",
    buttons: [
      { label: "🔍 Уточнить запрос", action: "refine", variant: "primary" },
      { label: "📋 Показать ещё", action: "more", variant: "secondary" }
    ]
  }
}

const MAX_RETRIES = 3
const RETRY_DELAY = 1000

export function useSSEStream({
  enabled,
  onMessage,
  onComplete,
  onError
}: UseSSEStreamOptions): UseSSEStreamReturn {
  const [isStreaming, setIsStreaming] = useState<boolean>(false)
  const [error, setError] = useState<Error | null>(null)
  const abortControllerRef = useRef<AbortController | null>(null)
  const retryCountRef = useRef<number>(0)
  const pendingRequestRef = useRef<{ url: string; body: Record<string, unknown> } | null>(null)
  const mockTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const cleanup = useCallback((): void => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort()
      abortControllerRef.current = null
    }
    if (mockTimeoutRef.current) {
      clearTimeout(mockTimeoutRef.current)
      mockTimeoutRef.current = null
    }
    setIsStreaming(false)
  }, [])

  const simulateMockStream = useCallback((query: string): void => {
    setIsStreaming(true)
    setError(null)

    const data = generateMockResponse(query)
    const steps: SSEMessage[] = []

    // Step 1: intro text (type word by word for streaming effect)
    const introWords = data.intro.split(" ")
    let accumulated = ""
    for (let i = 0; i < introWords.length; i++) {
      accumulated += (i > 0 ? " " : "") + introWords[i]
      if (i === introWords.length - 1) {
        steps.push({ content: accumulated, type: "text" })
      }
    }

    // For intro, stream word by word
    steps.length = 0 // clear, we'll do it dynamically
    
    // Send intro word by word
    let wordIndex = 0
    accumulated = ""
    
    const sendIntro = (): void => {
      if (wordIndex >= introWords.length) {
        // Intro done, send rest
        sendRemainingSteps()
        return
      }
      accumulated += (wordIndex > 0 ? " " : "") + introWords[wordIndex]
      wordIndex++
      onMessage({ content: accumulated, type: "text" })
      mockTimeoutRef.current = setTimeout(sendIntro, MOCK_DELAY)
    }

    const sendRemainingSteps = (): void => {
      // Product cards
      for (const product of data.products) {
        steps.push({
          content: "",
          type: "card",
          metadata: {
            name: product.name,
            price: product.price,
            currency: product.currency,
            rating: product.rating,
            reviewCount: product.reviewCount,
            description: product.description,
            source: product.source || "yandex_market",
            url: product.url
          } as unknown as Record<string, unknown>
        })
      }

      // Conclusion
      if (data.conclusion) {
        steps.push({
          content: data.conclusion,
          type: "text"
        })
      }

      // Buttons
      if (data.buttons.length > 0) {
        steps.push({
          content: "",
          type: "buttons",
          metadata: { buttons: data.buttons } as unknown as Record<string, unknown>
        })
      }

      let stepIdx = 0
      const sendStep = (): void => {
        if (stepIdx >= steps.length) {
          onMessage({ content: "", type: "text", done: true })
          onComplete()
          cleanup()
          return
        }
        onMessage(steps[stepIdx])
        stepIdx++
        mockTimeoutRef.current = setTimeout(sendStep, 300)
      }
      mockTimeoutRef.current = setTimeout(sendStep, 200)
    }

    mockTimeoutRef.current = setTimeout(sendIntro, MOCK_DELAY)
  }, [onMessage, onComplete, cleanup])

  const processStream = useCallback(async (url: string, body: Record<string, unknown>): Promise<void> => {
    if (!enabled) {
      return
    }

    if (USE_MOCK) {
      cleanup()
      const query = typeof body.query === "string" ? body.query : ""
      simulateMockStream(query)
      return
    }

    cleanup()
    const controller = new AbortController()
    abortControllerRef.current = controller
    setIsStreaming(true)
    setError(null)

    try {
      const response = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Accept": "text/event-stream"
        },
        body: JSON.stringify(body),
        signal: controller.signal
      })

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`)
      }

      const reader = response.body?.getReader()
      if (!reader) {
        throw new Error("Response body is not readable")
      }

      const decoder = new TextDecoder()
      let buffer = ""
      let chunkCount = 0

      while (true) {
        const { done, value } = await reader.read()

        if (done) {
          break
        }

        chunkCount++
        const chunk = decoder.decode(value, { stream: true })
        buffer += chunk

        const lines = buffer.split("\n")
        buffer = lines.pop() || ""

        for (const line of lines) {
          if (line.startsWith("event: message")) {
            continue
          }

          if (line.startsWith("data: ")) {
            const data = line.slice(6)
            try {
              const parsed: SSEMessage = JSON.parse(data)

              // Пропускаем битые сообщения без content И без done
              // card/buttons могут приходить с пустым content но с metadata
              if (!parsed.content && !parsed.done && !parsed.metadata) {
                continue
              }

              onMessage(parsed)

              if (parsed.done) {
                onComplete()
                cleanup()
                return
              }
            } catch (e) {
              if (e instanceof SyntaxError) {
                continue
              }
              throw e
            }
          }
        }
      }

      onComplete()
      cleanup()
    } catch (err) {
      if (err instanceof Error && err.name === "AbortError") {
        return
      }

      const error = err instanceof Error ? err : new Error(String(err))

      if (retryCountRef.current < MAX_RETRIES) {
        retryCountRef.current += 1
        setTimeout(() => {
          if (pendingRequestRef.current) {
            processStream(pendingRequestRef.current.url, pendingRequestRef.current.body)
          }
        }, RETRY_DELAY * retryCountRef.current)
      } else {
        setError(error)
        onError(error)
        cleanup()
      }
    }
  }, [enabled, onMessage, onComplete, onError, cleanup, simulateMockStream])

  const startStream = useCallback((url: string, body: Record<string, unknown>): void => {
    pendingRequestRef.current = { url, body }
    retryCountRef.current = 0
    processStream(url, body)
  }, [processStream])

  const stopStream = useCallback((): void => {
    cleanup()
    pendingRequestRef.current = null
  }, [cleanup])

  useEffect(() => {
    return cleanup
  }, [cleanup])

  return {
    startStream,
    stopStream,
    isStreaming,
    error
  }
}
