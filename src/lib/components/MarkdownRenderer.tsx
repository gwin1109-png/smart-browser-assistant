import React from "react"
import { ProductCard, MarketplaceSource } from "./ProductCard"
import { ActionButtons } from "./ActionButtons"

interface MarkdownRendererProps {
  content: string
  type?: "text" | "card" | "buttons"
  metadata?: Record<string, unknown>
}

// Определяем источник по URL
function detectSource(url: string): MarketplaceSource {
  if (!url) return "custom"
  if (url.includes("ozon.ru")) return "ozon"
  if (url.includes("wildberries.ru")) return "wildberries"
  if (url.includes("dns-shop.ru")) return "dns"
  if (url.includes("mvideo.ru")) return "mvideo"
  if (url.includes("aliexpress.ru")) return "aliexpress"
  if (url.includes("market.yandex.ru")) return "yandex_market"
  return "custom"
}

// Простой рендер текста — заменяет **, ссылки, списки без react-markdown
function SimpleMarkdownRenderer({ content }: { content: string }): React.ReactElement {
  // Разбиваем текст на строки и форматируем
  const lines = content.split("\n")
  const elements: React.ReactNode[] = []

  let inCodeBlock = false
  let codeLines: string[] = []

  // Table parsing
  let inTable = false
  let tableHeaders: string[] = []
  let tableRows: string[][] = []

  function flushTable() {
    if (inTable && tableHeaders.length > 0) {
      elements.push(
        <div key={`table-${tableRows.length}`} className="overflow-x-auto my-2">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr>
                {tableHeaders.map((h, i) => (
                  <th key={i} className="border border-gray-600 bg-gray-800 px-2 py-1 text-left font-semibold">
                    {h.trim()}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {tableRows.map((row, ri) => (
                <tr key={ri}>
                  {row.map((cell, ci) => (
                    <td key={ci} className="border border-gray-700 px-2 py-1">
                      {renderInline(cell.trim())}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )
    }
    inTable = false
    tableHeaders = []
    tableRows = []
  }

  lines.forEach((line, index) => {
    // Code blocks
    if (line.trim().startsWith("```")) {
      flushTable()
      if (inCodeBlock) {
        elements.push(
          <pre key={index} className="bg-gray-800 text-green-400 p-3 rounded text-xs overflow-x-auto my-2">
            <code>{codeLines.join("\n")}</code>
          </pre>
        )
        codeLines = []
        inCodeBlock = false
      } else {
        inCodeBlock = true
      }
      return
    }

    if (inCodeBlock) {
      codeLines.push(line)
      return
    }

    // Table row separator: |--------|
    if (line.trim().match(/^\|[\s\-:|]+\|$/)) {
      inTable = true
      return
    }

    // Table row: | cell | cell |
    if (line.trim().startsWith("|") && line.trim().endsWith("|")) {
      const cells = line.trim().slice(1, -1).split("|")
      if (!inTable) {
        inTable = true
        tableHeaders = cells
      } else {
        tableRows.push(cells)
      }
      return
    }

    // Not a table line — flush any pending table
    flushTable()

    // Empty lines
    if (!line.trim()) {
      elements.push(<div key={index} className="h-2" />)
      return
    }

    // Images: ![alt](url)
    const imgMatch = line.match(/^!\[([^\]]*)\]\(([^)]+)\)/)
    if (imgMatch) {
      const alt = imgMatch[1] || "Товар"
      const url = imgMatch[2]
      elements.push(
        <div key={index} className="my-2">
          <img
            src={url}
            alt={alt}
            className="w-full max-w-sm h-auto rounded-lg object-cover border border-gray-700"
            onError={(e) => {
              (e.target as HTMLImageElement).style.display = "none"
            }}
          />
        </div>
      )
      return
    }

    // Inline images within text
    const inlineImgMatch = line.match(/!\[([^\]]*)\]\(([^)]+)\)/)
    if (inlineImgMatch) {
      // Разбиваем строку на части: текст до, изображение, текст после
      const beforeText = line.substring(0, inlineImgMatch.index)
      const alt = inlineImgMatch[1] || "Товар"
      const url = inlineImgMatch[2]
      const afterText = line.substring(inlineImgMatch.index! + inlineImgMatch[0].length)

      elements.push(
        <p key={index} className="mb-2 leading-relaxed flex items-center gap-2">
          {beforeText && renderInline(beforeText)}
          <img
            src={url}
            alt={alt}
            className="w-20 h-20 rounded-lg object-cover border border-gray-700 flex-shrink-0"
            onError={(e) => { (e.target as HTMLImageElement).style.display = "none" }}
          />
          {afterText && renderInline(afterText)}
        </p>
      )
      return
    }

    // Horizontal rule / separator: ---
    if (line.trim().match(/^[-*_]{3,}$/)) {
      elements.push(<hr key={index} className="border-gray-700 my-4" />)
      return
    }

    // Headers
    const headerMatch = line.match(/^(#{1,6})\s+(.+)/)
    if (headerMatch) {
      const level = headerMatch[1].length
      const text = headerMatch[2]
      const sizes: Record<number, string> = {
        1: "text-2xl font-extrabold mt-4 mb-2",
        2: "text-xl font-bold mt-4 mb-2",
        3: "text-lg font-semibold mt-3 mb-1",
        4: "text-base font-semibold mt-2 mb-1",
        5: "text-sm font-medium",
        6: "text-sm font-medium"
      }
      elements.push(
        <h2 key={index} className={`${sizes[level]}`}>
          {renderInline(text)}
        </h2>
      )
      return
    }

    // Blockquotes
    if (line.startsWith("> ")) {
      elements.push(
        <blockquote key={index} className="border-l-3 border-primary-500 pl-4 my-2 text-gray-600 dark:text-gray-400">
          {renderInline(line.slice(2))}
        </blockquote>
      )
      return
    }

    // Lists
    const listMatch = line.match(/^[-*]\s+(.+)/)
    if (listMatch) {
      elements.push(
        <div key={index} className="flex items-start gap-2 ml-4 my-1">
          <span className="text-primary-500 mt-1">•</span>
          <span>{renderInline(listMatch[1])}</span>
        </div>
      )
      return
    }

    // Numbered lists
    const numberMatch = line.match(/^\d+\.\s+(.+)/)
    if (numberMatch) {
      elements.push(
        <div key={index} className="flex items-start gap-2 ml-4 my-1">
          <span className="text-primary-500 font-semibold">{line.match(/^\d+/)?.[0]}.</span>
          <span>{renderInline(numberMatch[1])}</span>
        </div>
      )
      return
    }

    // Bullet points with •
    if (line.startsWith("•")) {
      elements.push(
        <div key={index} className="flex items-start gap-2 ml-4 my-1">
          <span className="text-primary-500 mt-1">•</span>
          <span>{renderInline(line.slice(1).trim())}</span>
        </div>
      )
      return
    }

    // Regular paragraph
    elements.push(
      <p key={index} className="mb-2 leading-relaxed">
        {renderInline(line)}
      </p>
    )
  })

  // Flush any remaining table
  flushTable()

  return <div className="text-sm">{elements}</div>
}

// Рендер inline форматирования: **bold**, *italic*, `code`, [links], ![img](url)
function renderInline(text: string): React.ReactNode {
  // Проверяем есть ли вообще markdown-синтаксис
  const hasMarkdown = /\*\*.*?\*\*|\[.*?\]\(.*?\)|`.*?`|!\[.*?\]\(.*?\)/.test(text)
  if (!hasMarkdown) {
    return <>{text}</>
  }

  const parts: React.ReactNode[] = []
  let remaining = text
  let keyIndex = 0

  while (remaining.length > 0) {
    // Bold: **text**
    const boldMatch = remaining.match(/\*\*(.+?)\*\*(.*)/s)
    // Link: [text](url)
    const linkMatch = remaining.match(/\[(.+?)\]\((.+?)\)(.*)/s)
    // Image: ![alt](url)
    const imgMatch = remaining.match(/!\[([^\]]*?)\]\((.+?)\)(.*)/s)
    // Code: `text`
    const codeMatch = remaining.match(/`(.+?)`(.*)/s)

    // Находим ближайший элемент
    let closestType: "bold" | "link" | "image" | "code" | null = null
    let closestIndex = remaining.length

    if (boldMatch && boldMatch.index !== undefined && boldMatch.index < closestIndex) {
      closestType = "bold"
      closestIndex = boldMatch.index
    }
    if (linkMatch && linkMatch.index !== undefined && linkMatch.index < closestIndex) {
      // Не путать ссылку с изображением — если перед ссылкой !, это часть image
      const beforeLink = remaining.substring(0, linkMatch.index)
      if (!beforeLink.endsWith("!")) {
        closestType = "link"
        closestIndex = linkMatch.index
      }
    }
    if (imgMatch && imgMatch.index !== undefined && imgMatch.index < closestIndex) {
      closestType = "image"
      closestIndex = imgMatch.index
    }
    if (codeMatch && codeMatch.index !== undefined && codeMatch.index < closestIndex) {
      closestType = "code"
      closestIndex = codeMatch.index
    }

    if (!closestType) {
      // Нет markdown — добавляем как есть
      parts.push(remaining)
      break
    }

    // Добавляем текст до markdown
    if (closestIndex > 0) {
      parts.push(remaining.substring(0, closestIndex))
    }

    if (closestType === "bold") {
      parts.push(<strong key={keyIndex++}>{boldMatch![1]}</strong>)
      remaining = boldMatch![2]
    } else if (closestType === "image") {
      const alt = imgMatch![1] || "Товар"
      const url = imgMatch![2]
      parts.push(
        <img
          key={keyIndex++}
          src={url}
          alt={alt}
          className="inline-block w-16 h-16 rounded object-cover mr-2 border border-gray-600 align-middle"
          onError={(e) => { (e.target as HTMLImageElement).style.display = "none" }}
        />
      )
      remaining = imgMatch![3]
    } else if (closestType === "link") {
      const linkText = linkMatch![1]
      const url = linkMatch![2]
      const source = detectSource(url)
      const isMarket = source !== "custom"

      if (isMarket) {
        parts.push(
          <a
            key={keyIndex++}
            href={url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 px-3 py-1 rounded-md text-xs font-medium no-underline hover:opacity-80 transition-opacity mx-1"
            style={{
              backgroundColor: source === "ozon" ? "#005bff" :
                             source === "wildberries" ? "#cb11ab" :
                             source === "dns" ? "#f47b20" :
                             source === "mvideo" ? "#e30613" :
                             source === "aliexpress" ? "#e62e04" : "#666",
              color: "#fff"
            }}
          >
            {linkText}
          </a>
        )
      } else {
        parts.push(
          <a
            key={keyIndex++}
            href={url}
            target="_blank"
            rel="noopener noreferrer"
            className="text-primary-600 dark:text-primary-400 hover:underline"
          >
            {linkText}
          </a>
        )
      }
      remaining = linkMatch![3]
    } else if (closestType === "code") {
      parts.push(
        <code key={keyIndex++} className="bg-gray-200 dark:bg-gray-700 px-1 py-0.5 rounded text-xs font-mono">
          {codeMatch![1]}
        </code>
      )
      remaining = codeMatch![2]
    }
  }

  return <>{parts}</>
}

export const MarkdownRenderer: React.FC<MarkdownRendererProps> = ({
  content,
  type = "text",
  metadata
}) => {
  if (type === "card" && metadata) {
    const productData = metadata as {
      name?: string
      price?: string
      currency?: string
      rating?: number
      reviewCount?: number
      description?: string
      url?: string
      source?: string
    }

    if (!productData.name || !productData.price) {
      return (
        <div className="text-sm text-gray-500 dark:text-gray-400 italic">
          {productData.name || productData.description || "Карточка товара"}
        </div>
      )
    }

    return (
      <ProductCard
        name={productData.name}
        price={productData.price}
        currency={productData.currency || "₽"}
        rating={productData.rating}
        reviewCount={productData.reviewCount}
        description={productData.description}
        url={productData.url}
        source={productData.source as MarketplaceSource}
      />
    )
  }

  if (type === "buttons" && metadata) {
    const buttonsData = metadata as {
      buttons?: Array<{
        label: string
        action: string
        url?: string
      }>
    }

    if (!buttonsData.buttons || !Array.isArray(buttonsData.buttons)) {
      return null
    }

    return (
      <ActionButtons
        buttons={buttonsData.buttons}
      />
    )
  }

  // Используем собственный SimpleMarkdownRenderer вместо react-markdown
  // — нет проблем с частичным markdown во время стриминга
  return <SimpleMarkdownRenderer content={content} />
}
