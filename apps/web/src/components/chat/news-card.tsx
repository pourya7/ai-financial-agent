"use client";

import { Newspaper, ExternalLink } from "lucide-react";

interface NewsArticle {
  title: string;
  publisher: string;
  link: string;
}

interface NewsCardProps {
  ticker: string;
  articles: NewsArticle[];
}

export function NewsCard({ ticker, articles }: NewsCardProps) {
  if (!articles.length) {
    return (
      <div className="my-3 min-w-[320px] overflow-hidden rounded-xl border border-zinc-200 bg-white px-4 py-6 text-center dark:border-zinc-700 dark:bg-zinc-900">
        <p className="text-xs text-zinc-400">No recent news for {ticker}</p>
      </div>
    );
  }

  return (
    <div className="my-3 min-w-[320px] overflow-hidden rounded-xl border border-zinc-200 bg-white dark:border-zinc-700 dark:bg-zinc-900">
      {/* Header */}
      <div className="flex items-center gap-2 border-b border-zinc-100 px-4 py-2.5 dark:border-zinc-800">
        <Newspaper className="h-3.5 w-3.5 text-blue-500" />
        <span className="text-xs font-medium text-zinc-600 dark:text-zinc-300">
          Latest News
        </span>
        <span className="rounded-md bg-zinc-100 px-1.5 py-0.5 text-[10px] font-bold text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400">
          {ticker}
        </span>
      </div>

      {/* Article list */}
      <ul className="divide-y divide-zinc-100 dark:divide-zinc-800">
        {articles.map((article, i) => (
          <li key={i}>
            {article.link ? (
              <a
                href={article.link}
                target="_blank"
                rel="noopener noreferrer"
                className="group flex items-start gap-3 px-4 py-2.5 transition-colors hover:bg-zinc-50 dark:hover:bg-zinc-800/50"
              >
                <div className="flex h-5 w-5 shrink-0 items-center justify-center rounded bg-blue-500/10 text-[10px] font-bold text-blue-500 mt-0.5">
                  {i + 1}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-xs leading-relaxed text-zinc-700 dark:text-zinc-300 group-hover:text-blue-600 dark:group-hover:text-blue-400 line-clamp-2">
                    {article.title}
                  </p>
                  <p className="mt-0.5 text-[10px] text-zinc-400 dark:text-zinc-500">
                    {article.publisher}
                  </p>
                </div>
                <ExternalLink className="mt-0.5 h-3 w-3 shrink-0 text-zinc-300 opacity-0 transition-opacity group-hover:opacity-100 dark:text-zinc-600" />
              </a>
            ) : (
              <div className="flex items-start gap-3 px-4 py-2.5">
                <div className="flex h-5 w-5 shrink-0 items-center justify-center rounded bg-blue-500/10 text-[10px] font-bold text-blue-500 mt-0.5">
                  {i + 1}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-xs leading-relaxed text-zinc-700 dark:text-zinc-300 line-clamp-2">
                    {article.title}
                  </p>
                  <p className="mt-0.5 text-[10px] text-zinc-400 dark:text-zinc-500">
                    {article.publisher}
                  </p>
                </div>
              </div>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
