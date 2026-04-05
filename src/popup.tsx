import SidePanelApp from "./sidepanel"
import "~styles.css"

export default function PopupApp() {
  return (
    <div className="w-96 h-[600px] overflow-hidden">
      <SidePanelApp />
    </div>
  )
}
