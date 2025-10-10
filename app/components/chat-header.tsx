import { Location } from "../types/chat";

interface ChatHeaderProps {
  origin: Location | null;
  onUseMyLocation: () => void;
}

export function ChatHeader({ origin, onUseMyLocation }: ChatHeaderProps) {
  return (
    <header className="chatHeader">
      <div className="brand">
        <span className="brandTitle">shtabi</span>
      </div>
      {!origin ? (
        <div className="locControls">
          <button className="locBtn" onClick={onUseMyLocation}>Enable Location</button>
        </div>
      ) : (
        <div className="locStatus">📍 Location enabled</div>
      )}
    </header>
  );
}