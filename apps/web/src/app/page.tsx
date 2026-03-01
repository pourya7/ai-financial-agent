"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import type { UIMessage } from "ai";
import { ChatPanel } from "@/components/chat/chat-panel";
import { HistorySidebar } from "@/components/sidebar/history-sidebar";
import { InsightsSidebar } from "@/components/sidebar/insights-sidebar";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import {
  type Conversation,
  generateId,
  loadConversations,
  saveConversations,
  upsertConversation,
  deleteConversation,
} from "@/lib/conversations";

export default function Home() {
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeId, setActiveId] = useState<string>(() => generateId());
  const [initialMessages, setInitialMessages] = useState<UIMessage[]>([]);
  const [isChatActive, setIsChatActive] = useState(false);

  // Pending switch target when user tries to switch during generation
  const [pendingSwitch, setPendingSwitch] = useState<{
    type: "select" | "new" | "delete";
    id?: string;
  } | null>(null);

  // Load from localStorage on mount
  useEffect(() => {
    const loaded = loadConversations();
    setConversations(loaded);
    if (loaded.length > 0) {
      setActiveId(loaded[0].id);
      setInitialMessages(loaded[0].messages);
    }
  }, []);

  // Persist whenever conversations change
  useEffect(() => {
    saveConversations(conversations);
  }, [conversations]);

  const handleMessagesChange = useCallback(
    (id: string, messages: UIMessage[]) => {
      setConversations((prev) => upsertConversation(prev, id, messages));
    },
    []
  );

  const handleSelectConversation = useCallback(
    (id: string) => {
      if (id === activeId) return;
      if (isChatActive) {
        setPendingSwitch({ type: "select", id });
        return;
      }
      setActiveId(id);
      const conv = conversations.find((c) => c.id === id);
      setInitialMessages(conv?.messages ?? []);
    },
    [conversations, activeId, isChatActive]
  );

  const handleNewConversation = useCallback(() => {
    if (isChatActive) {
      setPendingSwitch({ type: "new" });
      return;
    }
    const id = generateId();
    setActiveId(id);
    setInitialMessages([]);
  }, [isChatActive]);

  const handleDeleteConversation = useCallback(
    (id: string) => {
      // Deleting a non-active conversation is always safe
      if (id !== activeId) {
        setConversations((prev) => deleteConversation(prev, id));
        return;
      }
      if (isChatActive) {
        setPendingSwitch({ type: "delete", id });
        return;
      }
      setConversations((prev) => {
        const next = deleteConversation(prev, id);
        if (next.length > 0) {
          setActiveId(next[0].id);
          setInitialMessages(next[0].messages);
        } else {
          const newId = generateId();
          setActiveId(newId);
          setInitialMessages([]);
        }
        return next;
      });
    },
    [activeId, isChatActive]
  );

  /** Execute the pending switch after user confirms. */
  const confirmSwitch = useCallback(() => {
    if (!pendingSwitch) return;
    const { type, id } = pendingSwitch;
    setPendingSwitch(null);

    if (type === "select" && id) {
      setActiveId(id);
      const conv = conversations.find((c) => c.id === id);
      setInitialMessages(conv?.messages ?? []);
    } else if (type === "new") {
      const newId = generateId();
      setActiveId(newId);
      setInitialMessages([]);
    } else if (type === "delete" && id) {
      setConversations((prev) => {
        const next = deleteConversation(prev, id);
        if (next.length > 0) {
          setActiveId(next[0].id);
          setInitialMessages(next[0].messages);
        } else {
          const newId = generateId();
          setActiveId(newId);
          setInitialMessages([]);
        }
        return next;
      });
    }
  }, [pendingSwitch, conversations]);

  const handleClear = useCallback(() => {
    setConversations((prev) => deleteConversation(prev, activeId));
    const newId = generateId();
    setActiveId(newId);
    setInitialMessages([]);
  }, [activeId]);

  return (
    <main className="flex h-screen">
      {/* Left sidebar — conversation history */}
      <div className="hidden w-64 shrink-0 md:block">
        <HistorySidebar
          conversations={conversations}
          activeId={activeId}
          onSelect={handleSelectConversation}
          onNew={handleNewConversation}
          onDelete={handleDeleteConversation}
          isProcessing={isChatActive}
        />
      </div>

      {/* Center — chat */}
      <div className="flex min-w-0 flex-1 justify-center">
        <div className="w-full max-w-3xl">
          <ChatPanel
            key={activeId}
            conversationId={activeId}
            initialMessages={initialMessages}
            onMessagesChange={handleMessagesChange}
            onClear={handleClear}
            onStatusChange={setIsChatActive}
          />
        </div>
      </div>

      {/* Right sidebar — coming soon */}
      <div className="hidden w-64 shrink-0 lg:block">
        <InsightsSidebar />
      </div>

      {/* Confirmation dialog when switching mid-generation */}
      <ConfirmDialog
        open={pendingSwitch !== null}
        title="Response in progress"
        description="The assistant is still generating a response. Switching now will stop the generation. Any partial response will be saved."
        confirmLabel="Stop & Switch"
        cancelLabel="Stay"
        onConfirm={confirmSwitch}
        onCancel={() => setPendingSwitch(null)}
      />
    </main>
  );
}
