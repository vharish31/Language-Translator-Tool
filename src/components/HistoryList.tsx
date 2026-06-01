import { memo, useState } from "react";
import { HistoryEntry } from "../types";
import {
  Trash2,
  Star,
  Copy,
  Clock,
  ArrowRight,
  CornerDownLeft,
  Sparkles,
  X,
} from "lucide-react";

interface HistoryListProps {
  history: HistoryEntry[];
  onSelect: (entry: HistoryEntry) => void;
  onDelete: (id: string) => void;
  onClearAll: () => void;
  onToggleFavorite: (id: string) => void;
  onCopyText: (text: string) => void;
}

const DISPLAY_LIMIT = 12;

function formatTime(timestamp: number) {
  const diff = Date.now() - timestamp;
  if (diff < 60_000) return "Just now";
  const mins = Math.floor(diff / 60_000);
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.floor(hours / 24)}d ago`;
}

function HistoryList({
  history,
  onSelect,
  onDelete,
  onClearAll,
  onToggleFavorite,
  onCopyText,
}: HistoryListProps) {
  const [filter, setFilter] = useState<"all" | "favorites">("all");
  const [showClearConfirm, setShowClearConfirm] = useState(false);
  const [showAll, setShowAll] = useState(false);

  const filtered = history.filter((item) =>
    filter === "favorites" ? !!item.favorite : true
  );
  const visible = showAll ? filtered : filtered.slice(0, DISPLAY_LIMIT);

  return (
    <section className="glass-panel rounded-2xl p-6 sm:p-8">
      <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-[var(--color-border)] mb-6">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-[var(--color-accent-soft)] text-[var(--color-accent)]">
            <Clock className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg font-semibold text-[var(--color-ink)]">
              Recent translations
            </h2>
          </div>
        </div>

        {history.length > 0 && (
          <div className="flex items-center gap-2 flex-wrap">
            <div className="flex p-1 rounded-lg bg-[var(--color-border)]/30 border border-[var(--color-border)]">
              {(["all", "favorites"] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setFilter(f)}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                    filter === f
                      ? "bg-[var(--color-surface-elevated)] text-[var(--color-ink)] shadow-sm"
                      : "text-[var(--color-ink-muted)]"
                  }`}
                >
                  {f === "favorites" ? (
                    <span className="flex items-center gap-1">
                      <Star className="w-3 h-3 fill-amber-400 text-amber-500" />
                      Saved
                    </span>
                  ) : (
                    "All"
                  )}
                </button>
              ))}
            </div>

            {!showClearConfirm ? (
              <button
                type="button"
                onClick={() => setShowClearConfirm(true)}
                className="p-2 rounded-lg text-[var(--color-ink-muted)] hover:text-rose-500 hover:bg-rose-500/10 focus-ring"
                title="Clear history"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            ) : (
              <div className="flex items-center gap-1 rounded-lg border border-rose-200 dark:border-rose-900/50 bg-rose-500/5 p-1">
                <button
                  type="button"
                  onClick={() => {
                    onClearAll();
                    setShowClearConfirm(false);
                  }}
                  className="px-2 py-1 text-xs font-semibold text-rose-600 dark:text-rose-400 cursor-pointer"
                >
                  Confirm
                </button>
                <button
                  type="button"
                  onClick={() => setShowClearConfirm(false)}
                  className="p-1 text-[var(--color-ink-muted)]"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>
        )}
      </header>

      {filtered.length === 0 ? (
        <div className="py-12 text-center">
          <Clock className="w-10 h-10 mx-auto mb-3 text-[var(--color-border-strong)]" />
          <p className="text-sm font-medium text-[var(--color-ink-muted)]">
            {filter === "favorites"
              ? "Star translations to save them here"
              : "Your history will appear after you translate"}
          </p>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
            {visible.map((entry) => (
              <article
                key={entry.id}
                className="group flex flex-col p-4 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)]/50 hover:border-[var(--color-border-strong)] transition-colors"
              >
                <div className="flex items-center gap-1 text-xs font-medium text-[var(--color-ink-muted)] mb-2">
                  <span className="truncate max-w-[40%] text-[var(--color-ink)]">
                    {entry.sourceLang === "auto" && (
                      <Sparkles className="w-3 h-3 text-emerald-500 inline mr-0.5" />
                    )}
                    {entry.sourceLangName}
                  </span>
                  <ArrowRight className="w-3 h-3 shrink-0" />
                  <span className="truncate max-w-[40%] text-[var(--color-accent)]">
                    {entry.targetLangName}
                  </span>
                  <span className="ml-auto shrink-0">{formatTime(entry.timestamp)}</span>
                </div>
                <p className="text-xs text-[var(--color-ink-muted)] line-clamp-2 mb-1">
                  {entry.originalText}
                </p>
                <p className="text-sm font-medium text-[var(--color-ink)] line-clamp-2">
                  {entry.translatedText}
                </p>

                <div className="flex items-center justify-end gap-1 mt-3 pt-3 border-t border-[var(--color-border)]/60 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity">
                  <button
                    type="button"
                    onClick={() => onSelect(entry)}
                    className="flex items-center gap-1 px-2 py-1 text-[10px] font-bold rounded-md border border-[var(--color-border)] hover:border-[var(--color-accent)] hover:text-[var(--color-accent)] cursor-pointer"
                  >
                    <CornerDownLeft className="w-3 h-3" />
                    Use
                  </button>
                  <button
                    type="button"
                    onClick={() => onCopyText(entry.translatedText)}
                    className="p-1.5 rounded-md border border-[var(--color-border)] hover:bg-[var(--color-border)]/30 cursor-pointer"
                    title="Copy"
                  >
                    <Copy className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onToggleFavorite(entry.id)}
                    className="p-1.5 rounded-md border border-[var(--color-border)] hover:bg-[var(--color-border)]/30 cursor-pointer"
                  >
                    <Star
                      className={`w-3.5 h-3.5 ${entry.favorite ? "fill-amber-400 text-amber-500" : "text-[var(--color-ink-muted)]"}`}
                    />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDelete(entry.id)}
                    className="p-1.5 rounded-md border border-[var(--color-border)] hover:text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </article>
            ))}
          </div>
          {filtered.length > DISPLAY_LIMIT && !showAll && (
            <button
              type="button"
              onClick={() => setShowAll(true)}
              className="mt-4 w-full py-2 text-sm font-medium text-[var(--color-accent)] hover:underline cursor-pointer"
            >
              Show {filtered.length - DISPLAY_LIMIT} more
            </button>
          )}
        </>
      )}
    </section>
  );
}

export default memo(HistoryList);
