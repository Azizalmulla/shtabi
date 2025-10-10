import { useEffect, useRef } from "react";
import { ChatMessage } from "../types/chat";
import { MarkdownRenderer } from "./markdown-renderer";
import { LoadingAnimation } from "./loading-animation";

interface ChatMessagesProps {
  messages: ChatMessage[];
  loading: boolean;
  loadingHistory: boolean;
  pendingAutoUser: string | null;
  currentQuery: string;
}

export function ChatMessages({ 
  messages, 
  loading, 
  loadingHistory, 
  pendingAutoUser, 
  currentQuery 
}: ChatMessagesProps) {
  const endRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    // Small delay to ensure DOM is updated before scrolling
    setTimeout(() => {
      endRef.current?.scrollIntoView({ behavior: "smooth" });
    }, 100);
  }, [messages, loading]);

  return (
    <section className="chatMessages">
      {loadingHistory && (
        <div className="chatRow assistant">
          <div className="assistantText">
            <LoadingAnimation text="Loading chat history…" />
          </div>
        </div>
      )}
      {messages.map((m, i) =>
        m.role === "user" ? (
          <div key={i} className="chatRow user mb-2">
            <div className="bubble user">{m.content}</div>
          </div>
        ) : (
          <div key={i} className="chatRow assistant mb-2">
            <div className="assistantText">
              <MarkdownRenderer content={m.content} />
            </div>
          </div>
        )
      )}
      {pendingAutoUser && (
        <div className="chatRow user mb-2">
          <div className="bubble user">{pendingAutoUser}</div>
        </div>
      )}
      {loading && (
        <div className="chatRow assistant">
          <div className="assistantText">
            <LoadingAnimation query={currentQuery} />
          </div>
        </div>
      )}
      <div ref={endRef} />
    </section>
  );
}