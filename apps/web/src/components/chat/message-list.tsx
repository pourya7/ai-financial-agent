"use client";

import type { UIMessage } from "ai";
import { Bot, User } from "lucide-react";
import { Spinner } from "@/components/ui/spinner";
import { ToolCallCard } from "@/components/chat/tool-call-card";
import { ChartCard } from "@/components/chat/chart-card";
import { StockCard } from "@/components/chat/stock-card";
import { NewsCard } from "@/components/chat/news-card";

interface MessageListProps {
  messages: UIMessage[];
  status: "submitted" | "streaming" | "ready" | "error";
}

/** Extract tool name from either dynamic-tool or static tool-{name} parts. */
function getPartToolName(p: Record<string, unknown>): string | null {
  const t = p.type;
  if (typeof t !== "string") return null;
  if (t === "dynamic-tool") return (p.toolName as string) ?? null;
  if (t.startsWith("tool-")) return t.slice(5);
  return null;
}

function isToolPart(p: Record<string, unknown>): boolean {
  const t = p.type;
  return typeof t === "string" && (t === "dynamic-tool" || t.startsWith("tool-"));
}

/** Safely parse JSON from a tool output string. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function parseJsonOutput(output: unknown): any {
  if (typeof output === "object" && output !== null) return output;
  if (typeof output !== "string") return null;
  try {
    return JSON.parse(output);
  } catch {
    return null;
  }
}

/** Tools that render custom cards alongside their tool-call card. */
const CARD_TOOLS = new Set(["render_chart", "show_stock_price", "show_stock_news"]);

const SUGGESTIONS = [
  "Analyze supply chain risks for Nvidia",
  "What are AAPL's key risk factors?",
  "Compare MSFT and GOOGL revenue growth",
];

/** Renders the custom card for a tool part, or null if not ready. */
function renderCustomCard(p: Record<string, unknown>, name: string) {
  if (name === "render_chart" && p.input && p.state !== "input-streaming") {
    return (
      <ChartCard
        input={
          p.input as {
            chart_type: string;
            title: string;
            x_label: string;
            y_label: string;
            data: Record<string, unknown>[];
            series: string[];
          }
        }
      />
    );
  }

  if (name === "show_stock_price" && p.state === "output-available") {
    const parsed = parseJsonOutput(p.output);
    if (parsed?.__card__ === "stock_price") {
      return <StockCard data={parsed} />;
    }
  }

  if (name === "show_stock_news" && p.state === "output-available") {
    const parsed = parseJsonOutput(p.output);
    if (parsed?.__card__ === "stock_news") {
      return <NewsCard ticker={parsed.ticker} articles={parsed.articles} />;
    }
  }

  return null;
}

export function MessageList({ messages, status }: MessageListProps) {
  if (messages.length === 0) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-4 text-center">
        <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-zinc-100 dark:bg-zinc-800">
          <Bot className="h-6 w-6 text-zinc-500" />
        </div>
        <div>
          <h2 className="text-lg font-semibold text-zinc-900 dark:text-zinc-100">
            Autonomous Financial Analyst
          </h2>
          <p className="mt-1 max-w-sm text-sm text-zinc-500 dark:text-zinc-400">
            Ask me about SEC filings, supply chain risks, market data, or any
            financial analysis question.
          </p>
        </div>
        <div className="mt-4 flex flex-wrap justify-center gap-2">
          {SUGGESTIONS.map((suggestion) => (
            <span
              key={suggestion}
              className="rounded-full border border-zinc-200 px-3 py-1.5 text-xs text-zinc-600 dark:border-zinc-700 dark:text-zinc-400"
            >
              {suggestion}
            </span>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6 py-4">
      {messages.map((message) => {
        if (message.role === "user") {
          return (
            <div key={message.id} className="flex justify-end gap-3">
              <div className="max-w-[80%] rounded-2xl bg-zinc-900 px-4 py-2.5 text-sm leading-relaxed text-white dark:bg-zinc-100 dark:text-zinc-900">
                {message.parts.map((part, i) =>
                  part.type === "text" ? (
                    <div key={i} className="whitespace-pre-wrap">
                      {part.text}
                    </div>
                  ) : null,
                )}
              </div>
              <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-zinc-900 dark:bg-zinc-100">
                <User className="h-4 w-4 text-white dark:text-zinc-900" />
              </div>
            </div>
          );
        }

        /* ── Assistant message ─────────────────────────────────────── */
        // Render every part sequentially so tool calls, custom cards,
        // and text all appear in the natural order they were streamed.

        const renderedParts: React.ReactNode[] = [];

        for (let i = 0; i < message.parts.length; i++) {
          const part = message.parts[i];
          const p = part as Record<string, unknown>;

          // ── step-start: thin divider between agent steps ──
          if (part.type === "step-start") {
            if (i > 0) {
              renderedParts.push(
                <hr
                  key={`step-${i}`}
                  className="my-1 border-zinc-200 dark:border-zinc-700"
                />,
              );
            }
            continue;
          }

          // ── text: standard bubble ──
          if (part.type === "text") {
            renderedParts.push(
              <div
                key={`text-${i}`}
                className="max-w-[80%] rounded-2xl bg-zinc-100 px-4 py-2.5 text-sm leading-relaxed text-zinc-800 dark:bg-zinc-800 dark:text-zinc-200"
              >
                <div className="whitespace-pre-wrap">{part.text}</div>
              </div>,
            );
            continue;
          }

          // ── tool call parts ──
          if (isToolPart(p)) {
            const toolName = getPartToolName(p);
            const normalized =
              toolName && !("toolName" in p)
                ? { ...p, toolName: toolName }
                : p;

            // Always show the ToolCallCard (thinking indicator)
            renderedParts.push(
              <div key={`tool-${p.toolCallId}`} className="max-w-[80%]">
                <ToolCallCard part={normalized} />
              </div>,
            );

            // If this is a card tool, render the custom card right after
            if (toolName && CARD_TOOLS.has(toolName)) {
              const card = renderCustomCard(p, toolName);
              if (card) {
                renderedParts.push(
                  <div
                    key={`card-${p.toolCallId}`}
                    className="w-full max-w-[90%]"
                  >
                    {card}
                  </div>,
                );
              }
            }
            continue;
          }
        }

        const hasContent = renderedParts.length > 0;

        return (
          <div key={message.id} className="flex items-start gap-3">
            <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-zinc-100 dark:bg-zinc-800">
              <Bot className="h-4 w-4 text-zinc-600 dark:text-zinc-400" />
            </div>

            <div className="flex min-w-0 flex-1 flex-col gap-2">
              {renderedParts}

              {/* Spinner when waiting for first content */}
              {!hasContent && status === "submitted" && (
                <div className="max-w-[80%] rounded-2xl bg-zinc-100 px-4 py-2.5 dark:bg-zinc-800">
                  <Spinner className="text-zinc-400" />
                </div>
              )}
            </div>
          </div>
        );
      })}

      {/* Loading indicator while submitted */}
      {status === "submitted" &&
        messages.length > 0 &&
        messages[messages.length - 1].role === "user" && (
          <div className="flex items-center gap-2 px-10 text-xs text-zinc-400">
            <Spinner className="text-zinc-400" />
            <span>Thinking…</span>
          </div>
        )}
    </div>
  );
}
