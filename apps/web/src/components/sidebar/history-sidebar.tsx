"use client";

import { MessageSquare, Plus, Trash2, Loader2 } from "lucide-react";
import type { Conversation } from "@/lib/conversations";

interface HistorySidebarProps {
  conversations: Conversation[];
  activeId: string;
  onSelect: (id: string) => void;
  onNew: () => void;
  onDelete: (id: string) => void;
  isProcessing?: boolean;
}

export function HistorySidebar({
  conversations,
  activeId,
  onSelect,
  onNew,
  onDelete,
  isProcessing = false,
}: HistorySidebarProps) {
  return (
    <aside className="flex h-full w-full flex-col border-r border-zinc-200 bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900/50">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-zinc-200 px-4 py-4 dark:border-zinc-800">
        <h2 className="text-sm font-semibold text-zinc-700 dark:text-zinc-300">
          History
        </h2>
        <button
          type="button"
          onClick={onNew}
          className="flex h-7 w-7 items-center justify-center rounded-lg text-zinc-500 transition-colors hover:bg-zinc-200 hover:text-zinc-700 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
          title="New conversation"
        >
          <Plus className="h-4 w-4" />
        </button>
      </div>

      {/* Conversation list */}
      <nav className="flex-1 overflow-y-auto p-2">
        {conversations.length === 0 && (
          <p className="px-2 py-8 text-center text-xs text-zinc-400 dark:text-zinc-500">
            No conversations yet.
            <br />
            Start chatting to see history.
          </p>
        )}
        <ul className="flex flex-col gap-0.5">
          {conversations.map((conv) => (
            <li key={conv.id}>
              <button
                type="button"
                onClick={() => onSelect(conv.id)}
                className={`group flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-left text-sm transition-colors ${
                  conv.id === activeId
                    ? "bg-zinc-200 text-zinc-900 dark:bg-zinc-800 dark:text-zinc-100"
                    : "text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800/60 dark:hover:text-zinc-200"
                }`}
              >
                <MessageSquare className="h-3.5 w-3.5 shrink-0 opacity-50" />
                <span className="flex-1 truncate">{conv.title}</span>
                {conv.id === activeId && isProcessing && (
                  <Loader2 className="h-3 w-3 shrink-0 animate-spin text-amber-500" />
                )}
                <span
                  role="button"
                  tabIndex={0}
                  onClick={(e) => {
                    e.stopPropagation();
                    onDelete(conv.id);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.stopPropagation();
                      onDelete(conv.id);
                    }
                  }}
                  className="hidden h-5 w-5 shrink-0 items-center justify-center rounded text-zinc-400 hover:text-red-500 group-hover:flex dark:text-zinc-500 dark:hover:text-red-400"
                >
                  <Trash2 className="h-3 w-3" />
                </span>
              </button>
            </li>
          ))}
        </ul>
      </nav>
    </aside>
  );
}
