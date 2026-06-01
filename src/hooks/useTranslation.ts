import { useCallback, useRef } from "react";
import { Language } from "../types";

export interface TranslationResult {
  translatedText: string;
  detectedSourceLanguage?: string;
  detectedLanguageCode?: string;
}

export class TranslationApiError extends Error {
  code?: string;
  retryAfterSeconds?: number;
  hint?: string;

  constructor(
    message: string,
    opts?: { code?: string; retryAfterSeconds?: number; hint?: string }
  ) {
    super(message);
    this.name = "TranslationApiError";
    this.code = opts?.code;
    this.retryAfterSeconds = opts?.retryAfterSeconds;
    this.hint = opts?.hint;
  }
}

function cacheKey(text: string, source: string, target: string) {
  return `${source}\0${target}\0${text.trim()}`;
}

export function useTranslation() {
  const memoryCache = useRef(new Map<string, TranslationResult>());
  const abortRef = useRef<AbortController | null>(null);
  const requestIdRef = useRef(0);

  const translate = useCallback(
    async (
      text: string,
      sourceLang: Language,
      targetLang: Language
    ): Promise<TranslationResult | null> => {
      const trimmed = text.trim();
      if (!trimmed) return null;

      const key = cacheKey(trimmed, sourceLang.code, targetLang.code);
      const cached = memoryCache.current.get(key);
      if (cached) return cached;

      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      const requestId = ++requestIdRef.current;

      const response = await fetch("/api/translate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: trimmed,
          sourceLang: sourceLang.code,
          sourceLangName: sourceLang.name,
          targetLang: targetLang.code,
          targetLangName: targetLang.name,
        }),
        signal: controller.signal,
      });

      const data = await response.json();

      if (requestId !== requestIdRef.current) {
        return null;
      }

      if (!response.ok) {
        throw new TranslationApiError(data.error || "Translation request failed.", {
          code: data.code,
          retryAfterSeconds: data.retryAfterSeconds,
          hint: data.hint,
        });
      }

      const result: TranslationResult = {
        translatedText: data.translatedText,
        detectedSourceLanguage: data.detectedSourceLanguage,
        detectedLanguageCode: data.detectedLanguageCode,
      };

      memoryCache.current.set(key, result);
      if (memoryCache.current.size > 150) {
        const first = memoryCache.current.keys().next().value;
        if (first) memoryCache.current.delete(first);
      }

      return result;
    },
    []
  );

  const cancel = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    requestIdRef.current++;
  }, []);

  return { translate, cancel };
}
