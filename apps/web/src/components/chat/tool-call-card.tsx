"use client";

import {
  Search,
  GitBranch,
  TrendingUp,
  Download,
  BarChart3,
  DollarSign,
  Newspaper,
  CheckCircle2,
  Loader2,
  AlertCircle,
  ChevronDown,
  ChevronRight,
} from "lucide-react";
import { useState } from "react";

/** Human-friendly labels and icons for each agent tool. */
const TOOL_META: Record<
  string,
  { label: string; icon: React.ElementType; color: string }
> = {
  search_filings: {
    label: "Searching SEC filings",
    icon: Search,
    color: "text-blue-500",
  },
  graph_traversal: {
    label: "Querying knowledge graph",
    icon: GitBranch,
    color: "text-violet-500",
  },
  get_market_data: {
    label: "Fetching market data",
    icon: TrendingUp,
    color: "text-emerald-500",
  },
  fetch_sec_filings: {
    label: "Downloading from SEC EDGAR",
    icon: Download,
    color: "text-amber-500",
  },
  render_chart: {
    label: "Rendering chart",
    icon: BarChart3,
    color: "text-blue-500",
  },
  show_stock_price: {
    label: "Fetching stock price",
    icon: DollarSign,
    color: "text-emerald-500",
  },
  show_stock_news: {
    label: "Fetching latest news",
    icon: Newspaper,
    color: "text-blue-500",
  },
};

function getToolMeta(toolName: string) {
  return (
    TOOL_META[toolName] ?? {
      label: toolName,
      icon: Search,
      color: "text-zinc-500",
    }
  );
}

/** Format the tool input args for display. */
function formatArgs(input: unknown): string {
  if (!input || typeof input !== "object") return "";
  const obj = input as Record<string, unknown>;
  const parts: string[] = [];
  for (const [key, value] of Object.entries(obj)) {
    if (value !== null && value !== undefined && value !== "") {
      parts.push(`${key}: ${typeof value === "string" ? value : JSON.stringify(value)}`);
    }
  }
  return parts.join(" · ");
}

interface ToolCallCardProps {
  part: Record<string, unknown>;
}

export function ToolCallCard({ part }: ToolCallCardProps) {
  const [expanded, setExpanded] = useState(false);
  const toolName = (part.toolName as string) || "";
  const state = part.state as string;
  const input = part.input as Record<string, unknown> | undefined;
  const output = part.output as unknown;

  const meta = getToolMeta(toolName);
  const Icon = meta.icon;

  const isRunning = state === "input-streaming" || state === "input-available";
  const isDone = state === "output-available";
  const isError = state === "output-error";

  return (
    <div className="my-2 rounded-xl border border-zinc-200 bg-white/60 dark:border-zinc-700 dark:bg-zinc-900/60">
      {/* Header row */}
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        className="flex w-full items-center gap-2.5 px-3 py-2 text-left text-xs"
      >
        <Icon className={`h-3.5 w-3.5 shrink-0 ${meta.color}`} />

        <span className="flex-1 font-medium text-zinc-700 dark:text-zinc-300">
          {meta.label}
          {input && (
            <span className="ml-1.5 font-normal text-zinc-400 dark:text-zinc-500">
              {formatArgs(input)}
            </span>
          )}
        </span>

        {/* Status indicator */}
        {isRunning && (
          <Loader2 className="h-3.5 w-3.5 animate-spin text-zinc-400" />
        )}
        {isDone && (
          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
        )}
        {isError && (
          <AlertCircle className="h-3.5 w-3.5 text-red-500" />
        )}

        {/* Expand chevron */}
        {(isDone || isError) &&
          (expanded ? (
            <ChevronDown className="h-3.5 w-3.5 text-zinc-400" />
          ) : (
            <ChevronRight className="h-3.5 w-3.5 text-zinc-400" />
          ))}
      </button>

      {/* Expanded output */}
      {expanded && isDone && output != null && (
        <div className="border-t border-zinc-100 px-3 py-2 dark:border-zinc-800">
          <pre className="max-h-48 overflow-auto whitespace-pre-wrap text-[11px] leading-relaxed text-zinc-500 dark:text-zinc-400">
            {typeof output === "string"
              ? output
              : JSON.stringify(output, null, 2)}
          </pre>
        </div>
      )}

      {/* Error detail */}
      {expanded && isError && (
        <div className="border-t border-red-100 px-3 py-2 dark:border-red-900">
          <p className="text-[11px] text-red-500">
            {(part.errorText as string) || "Tool execution failed"}
          </p>
        </div>
      )}
    </div>
  );
}
