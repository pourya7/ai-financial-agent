"use client";

import { TrendingUp, TrendingDown, Minus } from "lucide-react";

interface StockData {
  ticker: string;
  name: string;
  price: number | null;
  change_percent: number | null;
  market_cap: number | null;
  high_52w: number | null;
  low_52w: number | null;
  volume: number | null;
  pe_ratio: number | null;
  sector: string | null;
}

interface StockCardProps {
  data: StockData;
}

function formatMarketCap(value: number | null): string {
  if (value == null) return "—";
  if (value >= 1e12) return `$${(value / 1e12).toFixed(2)}T`;
  if (value >= 1e9) return `$${(value / 1e9).toFixed(2)}B`;
  if (value >= 1e6) return `$${(value / 1e6).toFixed(1)}M`;
  return `$${value.toLocaleString()}`;
}

function formatVolume(value: number | null): string {
  if (value == null) return "—";
  if (value >= 1e6) return `${(value / 1e6).toFixed(1)}M`;
  if (value >= 1e3) return `${(value / 1e3).toFixed(1)}K`;
  return value.toLocaleString();
}

export function StockCard({ data }: StockCardProps) {
  const {
    ticker,
    name,
    price,
    change_percent,
    market_cap,
    high_52w,
    low_52w,
    volume,
    pe_ratio,
    sector,
  } = data;

  const isPositive = (change_percent ?? 0) > 0;
  const isNegative = (change_percent ?? 0) < 0;

  const TrendIcon = isPositive
    ? TrendingUp
    : isNegative
      ? TrendingDown
      : Minus;

  const changeColor = isPositive
    ? "text-emerald-500"
    : isNegative
      ? "text-red-500"
      : "text-zinc-400";

  const changeBg = isPositive
    ? "bg-emerald-500/10"
    : isNegative
      ? "bg-red-500/10"
      : "bg-zinc-500/10";

  return (
    <div className="my-3 min-w-[320px] overflow-hidden rounded-xl border border-zinc-200 bg-white dark:border-zinc-700 dark:bg-zinc-900">
      {/* Header: ticker + name + sector */}
      <div className="flex items-center justify-between border-b border-zinc-100 px-4 py-2.5 dark:border-zinc-800">
        <div className="flex items-center gap-2">
          <span className="rounded-md bg-zinc-100 px-2 py-0.5 text-xs font-bold text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
            {ticker}
          </span>
          <span className="text-xs text-zinc-500 dark:text-zinc-400 truncate max-w-[180px]">
            {name}
          </span>
        </div>
        {sector && (
          <span className="text-[10px] text-zinc-400 dark:text-zinc-500">
            {sector}
          </span>
        )}
      </div>

      {/* Price + change */}
      <div className="flex items-end justify-between px-4 py-3">
        <div>
          <p className="text-2xl font-semibold tabular-nums text-zinc-900 dark:text-zinc-100">
            {price != null ? `$${price.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : "—"}
          </p>
        </div>
        {change_percent != null && (
          <div
            className={`flex items-center gap-1 rounded-lg px-2 py-1 ${changeBg}`}
          >
            <TrendIcon className={`h-3.5 w-3.5 ${changeColor}`} />
            <span className={`text-xs font-medium tabular-nums ${changeColor}`}>
              {isPositive ? "+" : ""}
              {change_percent.toFixed(2)}%
            </span>
          </div>
        )}
      </div>

      {/* Stats grid */}
      <div className="grid grid-cols-4 gap-px border-t border-zinc-100 bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-800">
        <Stat label="Mkt Cap" value={formatMarketCap(market_cap)} />
        <Stat label="P/E" value={pe_ratio != null ? pe_ratio.toFixed(1) : "—"} />
        <Stat label="52W Range" value={high_52w != null && low_52w != null ? `${low_52w}–${high_52w}` : "—"} />
        <Stat label="Volume" value={formatVolume(volume)} />
      </div>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="bg-white px-3 py-2 dark:bg-zinc-900">
      <p className="text-[10px] text-zinc-400 dark:text-zinc-500">{label}</p>
      <p className="text-xs font-medium tabular-nums text-zinc-700 dark:text-zinc-300 truncate">
        {value}
      </p>
    </div>
  );
}
