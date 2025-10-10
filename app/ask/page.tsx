"use client";

import { Suspense } from "react";
import { LocationPromptPopup } from "../components/location-popup";
import { ChatHeader } from "../components/chat-header";
import { ChatMessages } from "../components/chat-messages";
import { ChatInput } from "../components/chat-input";
import { useLocation } from "../hooks/use-location";
import { useChat } from "../hooks/use-chat";

export const dynamic = 'force-dynamic';

function AskContent() {
  const { origin, useMyLocation } = useLocation();
  const {
    messages,
    input,
    setInput,
    loading,
    loadingHistory,
    pendingAutoUser,
    currentQuery,
    handleSubmit,
  } = useChat(origin);

  return (
    <main className="page chatPage">
      <div className="chatContainer">
        <ChatHeader origin={origin} onUseMyLocation={() => useMyLocation(false)} />
        
        <ChatMessages
          messages={messages}
          loading={loading}
          loadingHistory={loadingHistory}
          pendingAutoUser={pendingAutoUser}
          currentQuery={currentQuery}
        />
        {/* Cards are rendered in server-composed message.content; do not synthesize on client */}
      </div>

      <ChatInput
        input={input}
        setInput={setInput}
        onSubmit={handleSubmit}
      />
    </main>
  );
}

export default function AskPage() {
  return (
    <Suspense fallback={<main className="page chatPage" />}> 
      <AskContent />
    </Suspense>
  );
}
