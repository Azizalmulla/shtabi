import { useEffect, useRef } from "react";

interface ChatInputProps {
  input: string;
  setInput: (value: string) => void;
  onSubmit: (e?: React.FormEvent) => void;
}

export function ChatInput({ input, setInput, onSubmit }: ChatInputProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  return (
    <form className="chatInputBar" onSubmit={onSubmit}>
      <div className="chatInputInner">
        <input
          className="chatInput"
          placeholder="Ask Shtabi… e.g., burger spots near me"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          ref={inputRef}
          autoFocus
        />
        <button className="sendButton" type="submit" aria-label="Send">
          <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
            <path
              d="M5 12h12m0 0-5-5m5 5-5 5"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </button>
      </div>
    </form>
  );
}