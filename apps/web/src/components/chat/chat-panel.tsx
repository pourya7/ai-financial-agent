"use client";

import { useRef, useEffect, useState, useCallback } from "react";
import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport } from "ai";
import type { UIMessage } from "ai";
import { MessageList } from "@/components/chat/message-list";
import { Trash2, Square, ArrowUp } from "lucide-react";

const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

interface ChatPanelProps {
  conversationId: string;
  initialMessages?: UIMessage[];
  onMessagesChange?: (id: string, messages: UIMessage[]) => void;
  onClear?: () => void;
  onStatusChange?: (isActive: boolean) => void;
}

export function ChatPanel({
  conversationId,
  initialMessages = [],
  onMessagesChange,
  onClear,
  onStatusChange,
}: ChatPanelProps) {
  const { messages, sendMessage, status, stop, setMessages, error } = useChat({
    id: conversationId,
    transport: new DefaultChatTransport({
      api: `${API_BASE_URL}/api/chat`,
    }),
    experimental_throttle: 50,
    onError: (err) => {
      console.error("Chat error:", err);
    },
  });

  const scrollRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const [input, setInput] = useState("");

  const isActive = status === "submitted" || status === "streaming";

  // Report active status to parent
  useEffect(() => {
    onStatusChange?.(isActive);
  }, [isActive, onStatusChange]);

  // Sync messages on unmount so partial responses are preserved
  const messagesRef = useRef(messages);
  messagesRef.current = messages;
  const convIdRef = useRef(conversationId);
  convIdRef.current = conversationId;
  const onMessagesChangeRef = useRef(onMessagesChange);
  onMessagesChangeRef.current = onMessagesChange;
  useEffect(() => {
    return () => {
      if (messagesRef.current.length > 0) {
        onMessagesChangeRef.current?.(convIdRef.current, messagesRef.current);
      }
    };
  }, []);

  // Load initial messages on mount (component remounts via key={conversationId})
  const didInit = useRef(false);
  useEffect(() => {
    if (!didInit.current && initialMessages.length > 0) {
      didInit.current = true;
      setMessages(initialMessages);
    }
  }, [initialMessages, setMessages]);

  // Notify parent of message changes (persist to localStorage)
  const lastSynced = useRef(0);
  useEffect(() => {
    if (messages.length === 0) return;
    // Debounce: only sync when status is idle or after a reasonable interval
    const now = Date.now();
    if (status === "ready" || now - lastSynced.current > 2000) {
      lastSynced.current = now;
      onMessagesChange?.(conversationId, messages);
    }
  }, [messages, status, conversationId, onMessagesChange]);

  // Auto-scroll to bottom on new messages
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, status]);

  const handleSubmit = () => {
    if (!input.trim() || isActive) return;
    sendMessage({ text: input.trim() });
    setInput("");
    if (textareaRef.current) {
      textareaRef.current.style.height = "auto";
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  };

  const handleInput = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setInput(e.target.value);
    const el = e.target;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 200)}px`;
  };

  const clearMessages = () => {
    setMessages([]);
    onClear?.();
  };

  return (
    <div className="flex h-full flex-col">
      {/* Header */}
      <header className="flex items-center justify-between border-b border-zinc-200 px-6 py-4 dark:border-zinc-800">
        <div>
          <h1 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
            Financial Analyst
          </h1>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            Hybrid RAG &middot; Vector + Knowledge Graph
          </p>
        </div>
        {messages.length > 0 && (
          <button
            type="button"
            onClick={clearMessages}
            className="flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs text-zinc-500 transition-colors hover:bg-zinc-100 hover:text-zinc-700 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-300"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Clear
          </button>
        )}
      </header>

      {/* Messages */}
      <div ref={scrollRef} className="flex-1 overflow-y-auto px-6">
        <MessageList messages={messages} status={status} />
      </div>

      {/* Error */}
      {error && (
        <div className="mx-6 mb-2 rounded-lg border border-red-200 bg-red-50 px-4 py-2 text-xs text-red-600 dark:border-red-800 dark:bg-red-950 dark:text-red-400">
          Something went wrong. Please try again.
        </div>
      )}

      {/* Input */}
      <div className="border-t border-zinc-200 px-6 py-4 dark:border-zinc-800">
        <div className="flex items-end gap-2 rounded-2xl border border-zinc-200 bg-white p-2 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
          <textarea
            ref={textareaRef}
            value={input}
            onChange={handleInput}
            onKeyDown={handleKeyDown}
            placeholder="Ask about financial data, supply chains, or market trends..."
            disabled={isActive}
            rows={1}
            className="max-h-[200px] min-h-[40px] flex-1 resize-none bg-transparent px-2 py-2 text-sm text-zinc-900 placeholder-zinc-400 outline-none dark:text-zinc-100 dark:placeholder-zinc-500"
          />
          {isActive ? (
            <button
              type="button"
              onClick={stop}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-red-600 text-white transition-colors hover:bg-red-500"
            >
              <Square className="h-3.5 w-3.5" />
            </button>
          ) : (
            <button
              type="button"
              onClick={handleSubmit}
              disabled={!input.trim()}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-zinc-900 text-white transition-colors hover:bg-zinc-700 disabled:opacity-40 disabled:hover:bg-zinc-900 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-300"
            >
              <ArrowUp className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
