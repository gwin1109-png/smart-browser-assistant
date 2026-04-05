import React from "react"

export type MarketplaceSource = "ozon" | "wildberries" | "dns" | "mvideo" | "aliexpress" | "yandex_market" | "custom"

interface ProductCardProps {
  name: string
  price: string
  currency: string
  rating?: number
  reviewCount?: number
  description?: string
  url?: string
  source?: MarketplaceSource
}

// Формируем URL поиска по маркетплейсу
function buildMarketplaceUrl(source: MarketplaceSource, query: string): string {
  const encoded = encodeURIComponent(query)
  switch (source) {
    case "ozon":
      return `https://www.ozon.ru/search/?text=${encoded}`
    case "wildberries":
      return `https://www.wildberries.ru/catalog/0/search.aspx?search=${encoded}`
    case "dns":
      return `https://www.dns-shop.ru/search/?q=${encoded}`
    case "mvideo":
      return `https://www.mvideo.ru/search-result?q=${encoded}`
    case "aliexpress":
      return `https://aliexpress.ru/wholesale?SearchText=${encoded}`
    case "yandex_market":
      return `https://market.yandex.ru/search?text=${encoded}`
    case "custom":
    default:
      return `https://market.yandex.ru/search?text=${encoded}`
  }
}

// Метаданные маркетплейса
const MARKETPLACE_META: Record<MarketplaceSource, { label: string; color: string; bg: string }> = {
  ozon: { label: "Ozon", color: "#005bff", bg: "#e6f0ff" },
  wildberries: { label: "Wildberries", color: "#cb11ab", bg: "#fce5f8" },
  dns: { label: "DNS", color: "#f47b20", bg: "#fff3e6" },
  mvideo: { label: "М.Видео", color: "#e30613", bg: "#ffe6e8" },
  aliexpress: { label: "AliExpress", color: "#e62e04", bg: "#ffe6e0" },
  yandex_market: { label: "Я.Маркет", color: "#fc3f1d", bg: "#fff0ed" },
  custom: { label: "Маркет", color: "#666", bg: "#f0f0f0" },
}

export const ProductCard: React.FC<ProductCardProps> = ({
  name,
  price,
  currency,
  rating,
  reviewCount,
  description,
  url,
  source = "yandex_market"
}) => {
  const meta = MARKETPLACE_META[source] || MARKETPLACE_META.custom
  const linkUrl = url || buildMarketplaceUrl(source, name)

  const renderStars = (ratingValue: number): React.ReactNode => {
    const stars = []
    const fullStars = Math.floor(ratingValue)
    const hasHalfStar = ratingValue % 1 >= 0.5

    for (let i = 0; i < 5; i++) {
      if (i < fullStars) {
        stars.push(
          <span key={i} className="text-yellow-400" aria-hidden="true">
            ★
          </span>
        )
      } else if (i === fullStars && hasHalfStar) {
        stars.push(
          <span key={i} className="text-yellow-300" aria-hidden="true">
            ★
          </span>
        )
      } else {
        stars.push(
          <span key={i} className="text-gray-300" aria-hidden="true">
            ☆
          </span>
        )
      }
    }

    return stars
  }

  const handleCardClick = (): void => {
    window.open(linkUrl, "_blank", "noopener,noreferrer")
  }

  const handleButtonClick = (e: React.MouseEvent | React.KeyboardEvent): void => {
    e.stopPropagation()
    window.open(linkUrl, "_blank", "noopener,noreferrer")
  }

  const handleKeyDown = (e: React.KeyboardEvent): void => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault()
      handleCardClick()
    }
  }

  return (
    <div
      className="card-base my-3 cursor-pointer transition-shadow hover:shadow-md"
      role="article"
      aria-label={`Карточка товара: ${name}`}
      tabIndex={0}
      onKeyDown={handleKeyDown}
      onClick={handleCardClick}
    >
      {/* Бейдж маркетплейса */}
      <div className="flex items-center justify-between mb-2">
        <span
          className="inline-flex items-center gap-1 text-xs font-medium px-2 py-0.5 rounded-full"
          style={{ color: meta.color, backgroundColor: meta.bg }}
        >
          <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="currentColor">
            <path d="M19 7h-3V6a4 4 0 0 0-8 0v1H5a1 1 0 0 0-1 1v11a3 3 0 0 0 3 3h10a3 3 0 0 0 3-3V8a1 1 0 0 0-1-1Zm-9-1a2 2 0 0 1 4 0v1h-4V6Zm8 13a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V9h2v1a1 1 0 0 0 2 0V9h4v1a1 1 0 0 0 2 0V9h2v10Z" />
          </svg>
          {meta.label}
        </span>
        {rating !== undefined && reviewCount !== undefined && (
          <span className="text-xs text-[var(--text-tertiary)] flex items-center gap-1">
            <svg className="w-3.5 h-3.5 text-yellow-400" viewBox="0 0 24 24" fill="currentColor">
              <path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z" />
            </svg>
            {rating} ({reviewCount})
          </span>
        )}
      </div>

      <h3 className="text-base font-semibold text-[var(--text-primary)] mb-1">{name}</h3>

      {description && (
        <p className="text-sm text-[var(--text-secondary)] mb-3 line-clamp-2">{description}</p>
      )}

      {/* Рейтинг (если не показан в бейдже) */}
      {rating !== undefined && reviewCount === undefined && (
        <div className="flex items-center gap-2 mb-2">
          <div className="flex" role="img" aria-label={`Рейтинг: ${rating} из 5 звезд`}>
            {renderStars(rating)}
          </div>
        </div>
      )}

      <div className="flex items-center justify-between mt-2">
        <span className="text-lg font-bold text-[var(--accent-color)]">
          {price} {currency}
        </span>
        <span
          className="button-secondary text-sm"
          tabIndex={0}
          aria-label={`Открыть товар: ${name} в ${meta.label}`}
          onKeyDown={handleButtonClick}
          onClick={handleButtonClick}
        >
          Найти в {meta.label} →
        </span>
      </div>
    </div>
  )
}
