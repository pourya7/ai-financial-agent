import type { UIMessage } from "ai";

export interface Conversation {
  id: string;
  title: string;
  messages: UIMessage[];
  createdAt: number;
  updatedAt: number;
}

const STORAGE_KEY = "fa-conversations";

export function generateId(): string {
  return crypto.randomUUID();
}

/** Derive a short title from the first user message. */
export function deriveTitle(messages: UIMessage[]): string {
  const first = messages.find((m) => m.role === "user");
  if (!first) return "New conversation";
  const text =
    first.parts?.find((p) => p.type === "text")?.text ??
    (first as any).content ??
    "";
  const trimmed = text.slice(0, 60).trim();
  return trimmed.length < text.trim().length ? `${trimmed}…` : trimmed || "New conversation";
}

export function loadConversations(): Conversation[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    return JSON.parse(raw) as Conversation[];
  } catch {
    return [];
  }
}

export function saveConversations(conversations: Conversation[]) {
  if (typeof window === "undefined") return;
  localStorage.setItem(STORAGE_KEY, JSON.stringify(conversations));
}

export function upsertConversation(
  conversations: Conversation[],
  id: string,
  messages: UIMessage[]
): Conversation[] {
  const now = Date.now();
  const idx = conversations.findIndex((c) => c.id === id);
  const title = deriveTitle(messages);

  if (idx >= 0) {
    const existing = conversations[idx];
    const messageCountChanged = existing.messages.length !== messages.length;
    const updated = [...conversations];
    updated[idx] = {
      ...existing,
      messages,
      title,
      updatedAt: messageCountChanged ? now : existing.updatedAt,
    };
    return messageCountChanged
      ? updated.sort((a, b) => b.updatedAt - a.updatedAt)
      : updated;
  }

  return [
    { id, title, messages, createdAt: now, updatedAt: now },
    ...conversations,
  ];
}

export function deleteConversation(
  conversations: Conversation[],
  id: string
): Conversation[] {
  return conversations.filter((c) => c.id !== id);
}
