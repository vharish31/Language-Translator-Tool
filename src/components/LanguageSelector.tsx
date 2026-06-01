import { memo, useState, useRef, useEffect, useMemo } from "react";
import { Search, ChevronDown, Check, Sparkles, X } from "lucide-react";
import { Language } from "../types";

interface LanguageSelectorProps {
  label: string;
  selectedLanguage: Language;
  onSelect: (lang: Language) => void;
  languages: Language[];
  isSource?: boolean;
  autoLangOption?: Language;
}

function LanguageSelector({
  label,
  selectedLanguage,
  onSelect,
  languages,
  isSource = false,
  autoLangOption,
}: LanguageSelectorProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const dropdownRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(event.target as Node)
      ) {
        setIsOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  useEffect(() => {
    if (isOpen) searchInputRef.current?.focus();
  }, [isOpen]);

  const q = searchQuery.toLowerCase().trim();

  const { popularLanguages, regularLanguages } = useMemo(() => {
    const matches = (lang: Language) =>
      !q ||
      lang.name.toLowerCase().includes(q) ||
      lang.nativeName.toLowerCase().includes(q) ||
      lang.code.toLowerCase().includes(q);

    const popular = languages.filter((l) => l.popular && matches(l));
    const regular = q
      ? languages.filter(matches)
      : languages.filter((l) => !l.popular);

    return { popularLanguages: popular, regularLanguages: regular };
  }, [languages, q]);

  const handleSelect = (lang: Language) => {
    onSelect(lang);
    setIsOpen(false);
    setSearchQuery("");
  };

  return (
    <div className="relative w-full" ref={dropdownRef}>
      <span className="block text-[11px] font-semibold uppercase tracking-wider text-[var(--color-ink-muted)] mb-1.5">
        {label}
      </span>

      <button
        type="button"
        onClick={() => setIsOpen((o) => !o)}
        aria-expanded={isOpen}
        aria-haspopup="listbox"
        className="flex items-center justify-between w-full px-4 py-3 text-sm font-medium bg-[var(--color-surface-elevated)] border border-[var(--color-border)] rounded-xl hover:border-[var(--color-border-strong)] transition-colors focus-ring text-left cursor-pointer"
      >
        <span className="flex items-center gap-2 min-w-0">
          {selectedLanguage.code === "auto" && (
            <Sparkles className="w-4 h-4 text-emerald-500 shrink-0" />
          )}
          <span
            className={`truncate ${
              selectedLanguage.code === "select"
                ? "text-[var(--color-ink-muted)] font-normal"
                : "text-[var(--color-ink)]"
            }`}
          >
            {selectedLanguage.name}
          </span>
          {selectedLanguage.nativeName && selectedLanguage.code !== "select" && (
            <span className="text-xs text-[var(--color-ink-muted)] font-normal truncate">
              {selectedLanguage.nativeName}
            </span>
          )}
        </span>
        <ChevronDown
          className={`w-4 h-4 text-[var(--color-ink-muted)] shrink-0 transition-transform duration-200 ${isOpen ? "rotate-180" : ""}`}
        />
      </button>

      {isOpen && (
        <div
          className="absolute z-50 w-full mt-2 bg-[var(--color-surface-elevated)] border border-[var(--color-border)] rounded-xl shadow-xl overflow-hidden dropdown-enter"
          role="listbox"
        >
          <div className="sticky top-0 p-3 border-b border-[var(--color-border)] flex items-center gap-2 bg-[var(--color-surface-elevated)]">
            <Search className="w-4 h-4 text-[var(--color-ink-muted)] shrink-0" />
            <input
              ref={searchInputRef}
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search languages…"
              className="w-full text-sm bg-transparent border-0 focus:outline-none text-[var(--color-ink)]"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery("");
                  searchInputRef.current?.focus();
                }}
                className="p-1 rounded-lg hover:bg-[var(--color-border)]/40 text-[var(--color-ink-muted)]"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="max-h-[280px] overflow-y-auto scrollbar-thin py-1">
            {isSource && autoLangOption && !q && (
              <button
                type="button"
                onClick={() => handleSelect(autoLangOption)}
                className={`mx-2 mb-1 flex w-[calc(100%-1rem)] items-center justify-between px-3 py-2.5 text-sm rounded-lg cursor-pointer ${
                  selectedLanguage.code === "auto"
                    ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                    : "hover:bg-[var(--color-border)]/30 text-[var(--color-ink)]"
                }`}
              >
                <span className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4" />
                  {autoLangOption.name}
                </span>
                {selectedLanguage.code === "auto" && <Check className="w-4 h-4" />}
              </button>
            )}

            {!q && popularLanguages.length > 0 && (
              <div className="px-3 py-2">
                <p className="text-[10px] font-bold uppercase tracking-wider text-[var(--color-ink-muted)] mb-2">
                  Popular
                </p>
                <div className="grid grid-cols-2 gap-1">
                  {popularLanguages.map((lang) => (
                    <div key={`pop-${lang.code}`}>
                      <LangChip
                        lang={lang}
                        selected={selectedLanguage.code === lang.code}
                        onSelect={handleSelect}
                      />
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="px-2 pb-2">
              {!q && (
                <p className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-[var(--color-ink-muted)]">
                  All languages
                </p>
              )}
              {regularLanguages.length === 0 ? (
                <p className="px-3 py-6 text-sm text-center text-[var(--color-ink-muted)]">
                  No matches
                </p>
              ) : (
                regularLanguages.map((lang) => (
                  <button
                    key={lang.code}
                    type="button"
                    onClick={() => handleSelect(lang)}
                    className={`flex w-full items-center justify-between px-3 py-2 text-sm rounded-lg mb-0.5 cursor-pointer ${
                      selectedLanguage.code === lang.code
                        ? "bg-[var(--color-accent)] text-white"
                        : "hover:bg-[var(--color-border)]/30 text-[var(--color-ink)]"
                    }`}
                  >
                    <span className="truncate text-left">
                      {lang.name}
                      <span
                        className={`ml-1.5 text-xs ${selectedLanguage.code === lang.code ? "text-white/80" : "text-[var(--color-ink-muted)]"}`}
                      >
                        {lang.nativeName}
                      </span>
                    </span>
                    {selectedLanguage.code === lang.code && (
                      <Check className="w-4 h-4 shrink-0" />
                    )}
                  </button>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function LangChip({
  lang,
  selected,
  onSelect,
}: {
  lang: Language;
  selected: boolean;
  onSelect: (l: Language) => void;
}) {
  return (
    <button
      type="button"
      onClick={() => onSelect(lang)}
      className={`flex items-center justify-between px-2.5 py-2 text-xs font-medium rounded-lg border cursor-pointer ${
        selected
          ? "border-[var(--color-accent)] bg-[var(--color-accent-soft)] text-[var(--color-accent)]"
          : "border-[var(--color-border)] hover:border-[var(--color-border-strong)] text-[var(--color-ink)]"
      }`}
    >
      <span className="truncate">{lang.name}</span>
      {selected && <Check className="w-3 h-3 shrink-0" />}
    </button>
  );
}

export default memo(LanguageSelector);
