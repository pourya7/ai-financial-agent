"use client";

import { Sparkles } from "lucide-react";

export function InsightsSidebar() {
  return (
    <aside className="flex h-full w-full flex-col border-l border-zinc-200 bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900/50">
      {/* Header */}
      <div className="border-b border-zinc-200 px-4 py-4 dark:border-zinc-800">
        <h2 className="text-sm font-semibold text-zinc-700 dark:text-zinc-300">
          Insights
        </h2>
      </div>

      {/* Coming soon */}
      <div className="flex flex-1 flex-col items-center justify-center gap-3 px-6 text-center">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-zinc-100 dark:bg-zinc-800">
          <Sparkles className="h-5 w-5 text-amber-500" />
        </div>
        <p className="text-sm font-medium text-zinc-600 dark:text-zinc-300">
          Coming Soon
        </p>
        <p className="max-w-[180px] text-xs leading-relaxed text-zinc-400 dark:text-zinc-500">
          Real-time financial insights, entity graphs, and portfolio analytics
          will appear here.
        </p>
      </div>
    </aside>
  );
}
