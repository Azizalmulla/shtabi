import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { ChatMessage, Location } from "../types/chat";

export function useChat(origin: Location | null) {
  const search = useSearchParams();
  const initial = search.get("q") || "";
  
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState<string>("");
  const [loading, setLoading] = useState<boolean>(false);
  const [hasAutoSent, setHasAutoSent] = useState<boolean>(false);
  const [historyLoaded, setHistoryLoaded] = useState<boolean>(false);
  const [loadingHistory, setLoadingHistory] = useState<boolean>(true);
  const [historyLoadAttempted, setHistoryLoadAttempted] = useState<boolean>(false);
  const [pendingAutoUser, setPendingAutoUser] = useState<string | null>(null);
  const [currentQuery, setCurrentQuery] = useState<string>("");

  const isProcessingRef = useRef<boolean>(false);

  // Load chat history on component mount - only once
  useEffect(() => {
    if (historyLoadAttempted) {
      console.log("[DEBUG] History already loaded, skipping");
      return; // Prevent multiple loads
    }

    async function loadChatHistory() {
      try {
        console.log("[DEBUG] Loading chat history...");
        setHistoryLoadAttempted(true);
        setLoadingHistory(true);
        const response = await fetch("/api/history?limit=50");
        if (response.ok) {
          const data = await response.json();
          const historyMessages = data.messages || [];
          console.log("[DEBUG] Loaded history messages:", historyMessages);
          setMessages(historyMessages);
        }
      } catch (error) {
        console.error("Failed to load chat history:", error);
      } finally {
        console.log("[DEBUG] History loaded, setting historyLoaded to true");
        setLoadingHistory(false);
        setHistoryLoaded(true);
      }
    }

    loadChatHistory();
  }, [historyLoadAttempted]);

  async function handleSubmitWithMessages(
    e?: React.FormEvent,
    inputText?: string,
    messagesArray?: ChatMessage[]
  ) {
    e?.preventDefault?.();
    const queryText = inputText || input.trim();
    if (!queryText) return;

    console.log("[DEBUG] handleSubmitWithMessages called with:", {
      queryText,
      messagesArrayLength: messagesArray?.length,
      currentMessagesLength: messages.length,
    });

    // Prevent duplicate processing
    if (isProcessingRef.current) {
      console.log("[DEBUG] Already processing, skipping");
      return;
    }
    isProcessingRef.current = true;

    // Use provided messages array or current messages
    const currentMessages = messagesArray || messages;
    console.log("[DEBUG] Using messages:", currentMessages);
    setCurrentQuery(queryText);
    setLoading(true);

    try {
      const dbg = search.get("debug") === "1";
      const payload = {
        input: queryText,
        messages: currentMessages,
        location: origin ? { lat: origin.lat, lng: origin.lng } : undefined,
      };
      const res = await fetch(`/api/agent${dbg ? "?debug=1" : ""}`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(dbg ? { "x-shtabi-debug": "1" } : {}),
        },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      const serverMessage = data?.message?.content ?? "";
      // Add assistant response to the messages
      setMessages((prev) => {
        // If we have a messagesArray, use it as the base, otherwise use current state
        const baseMessages = messagesArray || prev;
        // Ensure we don't duplicate the user message if it's already in the state
        const lastMessage = prev[prev.length - 1];
        if (
          lastMessage &&
          lastMessage.role === "user" &&
          lastMessage.content === queryText
        ) {
          // User message is already in state, just add assistant response
          return [
            ...prev,
            { role: "assistant" as const, content: serverMessage },
          ];
        } else {
          // Use the provided messages array
          return [
            ...baseMessages,
            { role: "assistant" as const, content: serverMessage },
          ];
        }
      });
      // Clear pending auto user bubble once answer arrives
      setPendingAutoUser((prevPending) =>
        prevPending && prevPending === queryText ? null : prevPending
      );
    } catch (e) {
      setMessages((prev) => {
        // If we have a messagesArray, use it as the base, otherwise use current state
        const baseMessages = messagesArray || prev;
        // Ensure we don't duplicate the user message if it's already in the state
        const lastMessage = prev[prev.length - 1];
        if (
          lastMessage &&
          lastMessage.role === "user" &&
          lastMessage.content === queryText
        ) {
          // User message is already in state, just add assistant response
          return [
            ...prev,
            { role: "assistant", content: "Sorry, something went wrong." },
          ];
        } else {
          // Use the provided messages array
          return [
            ...baseMessages,
            { role: "assistant", content: "Sorry, something went wrong." },
          ];
        }
      });
      setPendingAutoUser((prevPending) =>
        prevPending && prevPending === queryText ? null : prevPending
      );
    } finally {
      setLoading(false);
      isProcessingRef.current = false;
    }
  }

  // Auto-send initial query from URL params (when coming from landing page)
  useEffect(() => {
    console.log("[DEBUG] Auto-send effect triggered:", {
      initial,
      hasAutoSent,
      loading,
      historyLoaded,
      isProcessing: isProcessingRef.current,
      messagesCount: messages.length,
    });

    // Only auto-send if:
    // 1. There's an initial query from URL
    // 2. We haven't auto-sent yet
    // 3. Not currently loading
    // 4. History is loaded
    // 5. Not currently processing
    if (
      initial &&
      !hasAutoSent &&
      !loading &&
      historyLoaded &&
      !isProcessingRef.current
    ) {
      console.log("[DEBUG] Auto-sending query from landing page:", initial);
      setHasAutoSent(true);

      // Clear the URL parameter to prevent auto-sending on page reload
      if (typeof window !== "undefined") {
        const url = new URL(window.location.href);
        url.searchParams.delete("q");
        window.history.replaceState({}, "", url.toString());
      }

      // Show a pending user bubble immediately without mutating history messages
      setPendingAutoUser(initial);

      // Defer the network call until after React paints the pending bubble
      if (typeof window !== "undefined" && "requestAnimationFrame" in window) {
        requestAnimationFrame(() => {
          requestAnimationFrame(() => {
            const combined = [
              ...messages,
              { role: "user" as const, content: initial },
            ];
            console.log(
              "[DEBUG] Calling handleSubmitWithMessages with (RAF, pending shown):",
              {
                queryText: initial,
                messagesLength: combined.length,
              }
            );
            handleSubmitWithMessages(undefined, initial, combined);
          });
        });
      } else {
        setTimeout(() => {
          const combined = [
            ...messages,
            { role: "user" as const, content: initial },
          ];
          console.log(
            "[DEBUG] Calling handleSubmitWithMessages with (timeout, pending shown):",
            {
              queryText: initial,
              messagesLength: combined.length,
            }
          );
          handleSubmitWithMessages(undefined, initial, combined);
        }, 0);
      }
    }
  }, [initial, hasAutoSent, loading, historyLoaded]);

  async function handleSubmit(e?: React.FormEvent, autoQuery?: string) {
    e?.preventDefault?.();
    const inputText = autoQuery || input.trim();
    if (!inputText) return;

    // For manual queries, add the user message first and then send
    if (!autoQuery) {
      const newUserMessage = { role: "user" as const, content: inputText };
      setMessages((prev) => {
        const newMessages = [...prev, newUserMessage];
        // Send the request with the updated messages array
        requestAnimationFrame(() => {
          handleSubmitWithMessages(e, inputText, newMessages);
        });
        return newMessages;
      });
      setInput("");
    } else {
      // For auto queries, call the shared function directly
      handleSubmitWithMessages(e, inputText);
    }
  }

  return {
    messages,
    setMessages,
    input,
    setInput,
    loading,
    loadingHistory,
    pendingAutoUser,
    currentQuery,
    handleSubmit,
    handleSubmitWithMessages,
  };
}
