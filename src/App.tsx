/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  useState,
  useEffect,
  useRef,
  useCallback,
  lazy,
  Suspense,
  useMemo,
  type ReactNode,
} from "react";
import {
  Languages,
  ArrowLeftRight,
  Copy,
  Volume2,
  VolumeX,
  Moon,
  Sun,
  X,
  Sparkles,
  Check,
  Loader2,
  Zap,
} from "lucide-react";
import { Language, HistoryEntry } from "./types";
import {
  LANGUAGES,
  AUTO_LANGUAGE,
  SELECT_LANGUAGE,
  isLanguageSelected,
} from "./data";
import LanguageSelector from "./components/LanguageSelector";
import ToastContainer, { ToastMessage } from "./components/Toast";
import {
  useTranslation,
  TranslationApiError,
} from "./hooks/useTranslation";
import { useDebouncedStorage } from "./hooks/useDebouncedStorage";

const HistoryList = lazy(() => import("./components/HistoryList"));

const DEBOUNCE_MS = 1200;
const MIN_CHARS_INSTANT = 3;

function loadHistory(): HistoryEntry[] {
  try {
    const saved = localStorage.getItem("translation_history");
    return saved ? JSON.parse(saved) : [];
  } catch {
    return [];
  }
}

export default function App() {
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    const saved = localStorage.getItem("theme");
    return (
      saved === "dark" ||
      (!saved && window.matchMedia("(prefers-color-scheme: dark)").matches)
    );
  });

  const [sourceText, setSourceText] = useState("");
  const [translatedText, setTranslatedText] = useState("");
  const [sourceLang, setSourceLang] = useState<Language>(AUTO_LANGUAGE);
  const [targetLang, setTargetLang] = useState<Language>(SELECT_LANGUAGE);
  const [detectedLangCode, setDetectedLangCode] = useState("");
  const [detectedLangName, setDetectedLangName] = useState("");
  const [history, setHistory] = useState<HistoryEntry[]>(loadHistory);
  const [isInstantTranslate, setIsInstantTranslate] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [apiError, setApiError] = useState("");
  const [isSpeakingSource, setIsSpeakingSource] = useState(false);
  const [isSpeakingTarget, setIsSpeakingTarget] = useState(false);
  const [copiedSource, setCopiedSource] = useState(false);
  const [copiedTarget, setCopiedTarget] = useState(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const typingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastRequestKeyRef = useRef("");
  const { translate, cancel } = useTranslation();

  useDebouncedStorage(
    "translation_history",
    JSON.stringify(history),
    500
  );

  useEffect(() => {
    document.documentElement.classList.toggle("dark", darkMode);
    localStorage.setItem("theme", darkMode ? "dark" : "light");
  }, [darkMode]);

  const addToast = useCallback(
    (message: string, type: "success" | "error" | "info" = "success") => {
      const id = crypto.randomUUID?.() ?? Math.random().toString(36).slice(2);
      setToasts((prev) => [...prev, { id, message, type }]);
    },
    []
  );

  const removeToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const appendHistory = useCallback(
    (
      text: string,
      result: string,
      sLang: Language,
      tLang: Language,
      detectedName?: string
    ) => {
      setHistory((prev) => {
        const dup = prev.some(
          (h) =>
            h.originalText.trim().toLowerCase() === text.trim().toLowerCase() &&
            h.sourceLang === sLang.code &&
            h.targetLang === tLang.code
        );
        if (dup) return prev;

        const entry: HistoryEntry = {
          id: crypto.randomUUID?.() ?? Math.random().toString(36).slice(2),
          originalText: text,
          translatedText: result,
          sourceLang: sLang.code,
          targetLang: tLang.code,
          sourceLangName:
            sLang.code === "auto" && detectedName
              ? `Detected (${detectedName})`
              : sLang.name,
          targetLangName: tLang.name,
          timestamp: Date.now(),
        };
        return [entry, ...prev].slice(0, 50);
      });
    },
    []
  );

  const runTranslation = useCallback(
    async (text: string, sLang: Language, tLang: Language) => {
      const trimmed = text.trim();
      if (!trimmed) {
        setTranslatedText("");
        setDetectedLangCode("");
        setDetectedLangName("");
        setApiError("");
        setIsLoading(false);
        return;
      }

      if (!isLanguageSelected(tLang)) {
        setApiError("Please select a target language.");
        setIsLoading(false);
        return;
      }

      lastRequestKeyRef.current = `${sLang.code}|${tLang.code}|${trimmed}`;

      setIsLoading(true);
      setApiError("");

      try {
        const data = await translate(trimmed, sLang, tLang);
        if (!data) return;

        setTranslatedText(data.translatedText);

        if (data.detectedLanguageCode) {
          setDetectedLangCode(data.detectedLanguageCode);
        }
        if (data.detectedSourceLanguage) {
          setDetectedLangName(data.detectedSourceLanguage);
        }

        appendHistory(
          trimmed,
          data.translatedText,
          sLang,
          tLang,
          data.detectedSourceLanguage
        );
      } catch (err: unknown) {
        if (err instanceof Error && err.name === "AbortError") return;
        if (err instanceof TranslationApiError && err.code === "QUOTA_EXCEEDED") {
          setIsInstantTranslate(false);
        }
        const msg =
          err instanceof Error
            ? err.message
            : "Translation is temporarily unavailable.";
        setApiError(msg);
        addToast(msg, "error");
      } finally {
        setIsLoading(false);
      }
    },
    [translate, appendHistory, addToast]
  );

  useEffect(() => {
    if (!isInstantTranslate) return;

    if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);

    if (!sourceText.trim()) {
      cancel();
      setTranslatedText("");
      setDetectedLangCode("");
      setDetectedLangName("");
      setApiError("");
      setIsLoading(false);
      lastRequestKeyRef.current = "";
      return;
    }

    if (sourceText.trim().length < MIN_CHARS_INSTANT) return;

    typingTimeoutRef.current = setTimeout(() => {
      runTranslation(sourceText, sourceLang, targetLang);
    }, DEBOUNCE_MS);

    return () => {
      if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
    };
  }, [sourceText, sourceLang, targetLang, isInstantTranslate, runTranslation, cancel]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
        e.preventDefault();
        runTranslation(sourceText, sourceLang, targetLang);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [sourceText, sourceLang, targetLang, runTranslation]);

  const swapLanguages = () => {
    if (!isLanguageSelected(targetLang)) {
      addToast("Select a target language first", "info");
      return;
    }

    let newTarget = sourceLang;
    const newSource = targetLang;

    if (sourceLang.code === "auto" && detectedLangCode) {
      newTarget =
        LANGUAGES.find((l) => l.code === detectedLangCode) ?? LANGUAGES[0];
    } else if (sourceLang.code === "auto") {
      newTarget = LANGUAGES[0];
    }

    setSourceLang(newSource);
    setTargetLang(newTarget);

    if (translatedText) {
      setSourceText(translatedText);
      setTranslatedText(sourceText);
      lastRequestKeyRef.current = "";
      if (isInstantTranslate) {
        runTranslation(translatedText, newSource, newTarget);
      }
    }
  };

  const clearWorkbench = () => {
    cancel();
    setSourceText("");
    setTranslatedText("");
    setDetectedLangCode("");
    setDetectedLangName("");
    setApiError("");
    lastRequestKeyRef.current = "";
    setIsLoading(false);
  };

  const handleCopy = async (text: string, isSource: boolean) => {
    if (!text.trim()) return;
    try {
      await navigator.clipboard.writeText(text);
      if (isSource) {
        setCopiedSource(true);
        setTimeout(() => setCopiedSource(false), 2000);
      } else {
        setCopiedTarget(true);
        setTimeout(() => setCopiedTarget(false), 2000);
      }
      addToast("Copied to clipboard");
    } catch {
      addToast("Could not copy", "error");
    }
  };

  const handleSpeak = (text: string, langCode: string, isSource: boolean) => {
    if (!("speechSynthesis" in window)) {
      addToast("Speech not supported in this browser", "error");
      return;
    }
    window.speechSynthesis.cancel();

    if ((isSource && isSpeakingSource) || (!isSource && isSpeakingTarget)) {
      setIsSpeakingSource(false);
      setIsSpeakingTarget(false);
      return;
    }
    if (!text.trim()) return;

    const utterance = new SpeechSynthesisUtterance(text);
    const code = langCode === "auto" ? detectedLangCode || "en" : langCode;
    const voice = window.speechSynthesis
      .getVoices()
      .find((v) => v.lang.toLowerCase().startsWith(code.toLowerCase()));
    if (voice) utterance.voice = voice;

    utterance.onstart = () => {
      if (isSource) setIsSpeakingSource(true);
      else setIsSpeakingTarget(true);
    };
    utterance.onend = utterance.onerror = () => {
      setIsSpeakingSource(false);
      setIsSpeakingTarget(false);
    };
    window.speechSynthesis.speak(utterance);
  };

  const charCount = sourceText.length;
  const charLimit = 5000;

  /** Language of the input text (from API detection when available). */
  const inputLanguageLabel = useMemo(() => {
    if (isLoading && sourceText.trim() && !detectedLangName) {
      return "Detecting language…";
    }
    if (detectedLangName && sourceText.trim()) return detectedLangName;
    if (sourceLang.code === "auto") return "Auto-detect";
    return sourceLang.name;
  }, [sourceLang, detectedLangName, isLoading, sourceText]);

  /** Language the translation is written in (target). */
  const outputLanguageLabel = useMemo(() => {
    if (!isLanguageSelected(targetLang)) return null;
    return targetLang.name;
  }, [targetLang]);

  return (
    <div className="relative min-h-screen flex flex-col">
      <div className="mesh-bg" aria-hidden />

      <header className="relative z-10 border-b border-[var(--color-border)] bg-[var(--color-surface-elevated)]/80 backdrop-blur-md">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-[var(--color-accent)] flex items-center justify-center text-white shadow-lg shadow-[var(--color-accent)]/25">
              <Languages className="w-5 h-5" />
            </div>
            <h1 className="text-base font-bold tracking-tight text-[var(--color-ink)]">
              LingoFlow
            </h1>
          </div>

          <button
            type="button"
            onClick={() => setDarkMode((d) => !d)}
            className="p-2.5 rounded-xl border border-[var(--color-border)] hover:bg-[var(--color-border)]/30 focus-ring cursor-pointer"
            aria-label="Toggle theme"
          >
            {darkMode ? (
              <Sun className="w-5 h-5 text-amber-400" />
            ) : (
              <Moon className="w-5 h-5 text-[var(--color-ink-muted)]" />
            )}
          </button>
        </div>
      </header>

      <main className="relative z-10 flex-1 max-w-6xl mx-auto w-full px-4 sm:px-6 py-8 space-y-8">
        <div className="glass-panel rounded-2xl p-5 sm:p-8">
          <div className="flex flex-col lg:flex-row items-stretch gap-3 lg:gap-4 mb-6">
            <div className="flex-1 min-w-0">
              <LanguageSelector
                label="From"
                selectedLanguage={sourceLang}
                onSelect={setSourceLang}
                languages={LANGUAGES}
                isSource
                autoLangOption={AUTO_LANGUAGE}
              />
            </div>

            <div className="flex items-end justify-center lg:pb-0.5">
              <button
                type="button"
                onClick={swapLanguages}
                className="p-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] hover:border-[var(--color-accent)] hover:text-[var(--color-accent)] transition-colors focus-ring cursor-pointer"
                title="Swap languages"
              >
                <ArrowLeftRight className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 min-w-0">
              <LanguageSelector
                label="To"
                selectedLanguage={targetLang}
                onSelect={(lang) => {
                  setTargetLang(lang);
                  if (isLanguageSelected(lang)) setApiError("");
                }}
                languages={LANGUAGES}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-0 rounded-xl border border-[var(--color-border)] overflow-hidden">
            {/* Source */}
            <div className="flex flex-col min-h-[280px] bg-[var(--color-surface-elevated)] p-5 sm:p-6">
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs font-semibold uppercase tracking-wider text-[var(--color-ink-muted)]">
                  Original
                </span>
                {sourceText && (
                  <button
                    type="button"
                    onClick={clearWorkbench}
                    className="text-xs font-medium text-[var(--color-ink-muted)] hover:text-rose-500 flex items-center gap-1 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                    Clear
                  </button>
                )}
              </div>

              <textarea
                value={sourceText}
                onChange={(e) => {
                  if (e.target.value.length <= charLimit) {
                    setSourceText(e.target.value);
                  }
                }}
                placeholder="Type or paste text here…"
                className="flex-1 w-full min-h-[160px] text-lg sm:text-xl leading-relaxed bg-transparent border-0 resize-none focus:outline-none text-[var(--color-ink)] placeholder:text-[var(--color-ink-muted)]/50"
                spellCheck
              />

              <div className="flex items-center justify-between pt-4 mt-auto border-t border-[var(--color-border)]">
                <div className="flex gap-1">
                  <IconBtn
                    onClick={() => handleSpeak(sourceText, sourceLang.code, true)}
                    disabled={!sourceText.trim()}
                    active={isSpeakingSource}
                    label="Listen"
                  >
                    {isSpeakingSource ? (
                      <VolumeX className="w-4 h-4" />
                    ) : (
                      <Volume2 className="w-4 h-4" />
                    )}
                  </IconBtn>
                  <IconBtn
                    onClick={() => handleCopy(sourceText, true)}
                    disabled={!sourceText.trim()}
                    label="Copy"
                  >
                    {copiedSource ? (
                      <Check className="w-4 h-4 text-emerald-500" />
                    ) : (
                      <Copy className="w-4 h-4" />
                    )}
                  </IconBtn>
                </div>
                <span className="text-xs tabular-nums text-[var(--color-ink-muted)]">
                  {charCount} / {charLimit}
                </span>
              </div>
            </div>

            {/* Target */}
            <div className="flex flex-col min-h-[280px] bg-[var(--color-accent-soft)]/30 dark:bg-[var(--color-accent-soft)]/20 p-5 sm:p-6 border-t lg:border-t-0 lg:border-l border-[var(--color-border)]">
              <div className="flex items-center justify-between mb-3 gap-2">
                <span className="text-xs font-semibold uppercase tracking-wider text-[var(--color-ink-muted)]">
                  Translation
                </span>
                <div className="flex items-center gap-2 flex-wrap justify-end">
                  {sourceLang.code === "auto" && (
                    <Sparkles className="w-3.5 h-3.5 text-emerald-500 shrink-0" aria-hidden />
                  )}
                  <span
                    className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                      isLoading
                        ? "bg-[var(--color-accent)]/15 text-[var(--color-accent)]"
                        : "bg-[var(--color-border)]/50 text-[var(--color-ink-muted)]"
                    }`}
                    title="Detected source language"
                  >
                    {inputLanguageLabel}
                  </span>
                  {outputLanguageLabel && (
                    <>
                      <span className="text-[10px] text-[var(--color-ink-muted)]" aria-hidden>
                        →
                      </span>
                      <span
                        className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[var(--color-accent)]/15 text-[var(--color-accent)]"
                        title="Translation language"
                      >
                        {outputLanguageLabel}
                      </span>
                    </>
                  )}
                </div>
              </div>

              <div className="flex-1 min-h-[160px] relative">
                {isLoading && !translatedText && (
                  <div className="space-y-3 pt-2" aria-busy="true">
                    <div className="skeleton-line w-full" />
                    <div className="skeleton-line w-[90%]" />
                    <div className="skeleton-line w-[70%]" />
                  </div>
                )}

                {apiError && !isLoading && (
                  <div className="rounded-xl border border-rose-200 dark:border-rose-900/50 bg-rose-500/5 p-4 space-y-3">
                    <p className="text-sm text-rose-700 dark:text-rose-300 font-medium">
                      {apiError}
                    </p>
                    <ul className="text-xs text-[var(--color-ink-muted)] list-disc pl-4 space-y-1">
                      <li>Turn off <strong>Live</strong> and use the Translate button to save quota.</li>
                      <li>Wait 1–2 minutes, then try again.</li>
                      <li>
                        Create a new key at{" "}
                        <a
                          href="https://aistudio.google.com/apikey"
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-[var(--color-accent)] underline"
                        >
                          Google AI Studio
                        </a>{" "}
                        (format <code className="text-[10px]">AIza…</code>), update{" "}
                        <code className="text-[10px]">.env</code>, restart the server.
                      </li>
                    </ul>
                    <button
                      type="button"
                      onClick={() => {
                        setApiError("");
                        runTranslation(sourceText, sourceLang, targetLang);
                      }}
                      disabled={
                        !sourceText.trim() || !isLanguageSelected(targetLang)
                      }
                      className="btn-primary text-xs px-3 py-1.5 rounded-lg cursor-pointer focus-ring"
                    >
                      Retry
                    </button>
                  </div>
                )}

                {!apiError && (
                  <p
                    className={`text-lg sm:text-xl leading-relaxed break-words transition-opacity duration-150 ${
                      isLoading ? "opacity-60" : "opacity-100"
                    } ${
                      translatedText
                        ? "text-[var(--color-ink)]"
                        : "text-[var(--color-ink-muted)]/60"
                    }`}
                  >
                    {translatedText ||
                      (isLoading
                        ? "Working on it…"
                        : "Your translation will appear here")}
                  </p>
                )}

                {isLoading && translatedText && (
                  <div className="absolute top-0 right-0">
                    <Loader2 className="w-4 h-4 animate-spin text-[var(--color-accent)]" />
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-4 mt-auto border-t border-[var(--color-border)]">
                <div className="flex gap-1">
                  <IconBtn
                    onClick={() =>
                      handleSpeak(translatedText, targetLang.code, false)
                    }
                    disabled={!translatedText.trim() || isLoading}
                    active={isSpeakingTarget}
                    label="Listen"
                  >
                    {isSpeakingTarget ? (
                      <VolumeX className="w-4 h-4" />
                    ) : (
                      <Volume2 className="w-4 h-4" />
                    )}
                  </IconBtn>
                  <IconBtn
                    onClick={() => handleCopy(translatedText, false)}
                    disabled={!translatedText.trim()}
                    label="Copy"
                  >
                    {copiedTarget ? (
                      <Check className="w-4 h-4 text-emerald-500" />
                    ) : (
                      <Copy className="w-4 h-4" />
                    )}
                  </IconBtn>
                </div>

                <div className="flex items-center gap-2">
                  <label className="flex items-center gap-2 cursor-pointer select-none text-xs font-medium text-[var(--color-ink-muted)]">
                    <input
                      type="checkbox"
                      checked={isInstantTranslate}
                      onChange={(e) => setIsInstantTranslate(e.target.checked)}
                      className="rounded border-[var(--color-border)] text-[var(--color-accent)] focus:ring-[var(--color-accent)]"
                    />
                    <Zap className="w-3.5 h-3.5" />
                    Live
                  </label>

                  {!isInstantTranslate && (
                    <button
                      type="button"
                      onClick={() =>
                        runTranslation(sourceText, sourceLang, targetLang)
                      }
                      disabled={
                        !sourceText.trim() ||
                        isLoading ||
                        !isLanguageSelected(targetLang)
                      }
                      className="btn-primary flex items-center gap-1.5 px-4 py-2 text-sm rounded-xl cursor-pointer focus-ring"
                    >
                      {isLoading ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Sparkles className="w-4 h-4" />
                      )}
                      Translate
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>

        </div>

        <Suspense
          fallback={
            <div className="glass-panel rounded-2xl h-48 animate-pulse" />
          }
        >
          <HistoryList
            history={history}
            onSelect={(entry) => {
              setSourceLang(
                entry.sourceLang === "auto"
                  ? AUTO_LANGUAGE
                  : LANGUAGES.find((l) => l.code === entry.sourceLang) ||
                      AUTO_LANGUAGE
              );
              setTargetLang(
                LANGUAGES.find((l) => l.code === entry.targetLang) ||
                  SELECT_LANGUAGE
              );
              setSourceText(entry.originalText);
              setTranslatedText(entry.translatedText);
              setApiError("");
              lastRequestKeyRef.current = "";
            }}
            onDelete={(id) =>
              setHistory((prev) => prev.filter((item) => item.id !== id))
            }
            onClearAll={() => setHistory([])}
            onToggleFavorite={(id) =>
              setHistory((prev) =>
                prev.map((item) =>
                  item.id === id ? { ...item, favorite: !item.favorite } : item
                )
              )
            }
            onCopyText={(txt) => handleCopy(txt, false)}
          />
        </Suspense>
      </main>

      <footer className="relative z-10 py-6 text-center text-xs text-[var(--color-ink-muted)]">
        © {new Date().getFullYear()} LingoFlow · Powered by Gemini
      </footer>

      <ToastContainer toasts={toasts} onDismiss={removeToast} />
    </div>
  );
}

function IconBtn({
  children,
  onClick,
  disabled,
  active,
  label,
}: {
  children: ReactNode;
  onClick: () => void;
  disabled?: boolean;
  active?: boolean;
  label: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={label}
      aria-label={label}
      className={`p-2 rounded-lg border border-transparent hover:border-[var(--color-border)] hover:bg-[var(--color-surface-elevated)] disabled:opacity-30 disabled:pointer-events-none focus-ring cursor-pointer ${
        active ? "text-rose-500 bg-rose-500/10" : "text-[var(--color-ink-muted)]"
      }`}
    >
      {children}
    </button>
  );
}
