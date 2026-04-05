import React from "react"

interface ButtonConfig {
  label: string
  action: string
  url?: string
}

interface ActionButtonsProps {
  buttons: ButtonConfig[]
  onAction?: (action: string) => void
}

export const ActionButtons: React.FC<ActionButtonsProps> = ({
  buttons,
  onAction
}) => {
  const handleButtonClick = async (button: ButtonConfig): Promise<void> => {
    if (button.url) {
      window.open(button.url, "_blank", "noopener,noreferrer")
    }

    if (button.action === "copy") {
      try {
        await navigator.clipboard.writeText(button.label)
      } catch {
        // Не удалось скопировать в буфер обмена
      }
    }

    if (onAction) {
      onAction(button.action)
    }
  }

  const handleKeyDown = (e: React.KeyboardEvent, button: ButtonConfig): void => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault()
      handleButtonClick(button)
    }
  }

  const getButtonIcon = (action: string): string => {
    const icons: Record<string, string> = {
      compare: "⚖️",
      open: "🔗",
      copy: "📋",
      share: "📤",
      save: "💾",
      default: "👉"
    }
    return icons[action] || icons.default
  }

  return (
    <div
      className="flex flex-wrap gap-2 mt-3"
      role="group"
      aria-label="Действия"
    >
      {buttons.map((button, index) => (
        <button
          key={`${button.action}-${index}`}
          className="action-button text-sm"
          tabIndex={0}
          aria-label={button.label}
          onClick={() => handleButtonClick(button)}
          onKeyDown={(e) => handleKeyDown(e, button)}
        >
          <span className="mr-1" aria-hidden="true">
            {getButtonIcon(button.action)}
          </span>
          {button.label}
        </button>
      ))}
    </div>
  )
}
