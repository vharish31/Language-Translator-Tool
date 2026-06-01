import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI, Type } from "@google/genai";
import dotenv from "dotenv";

dotenv.config();

const PORT = 3000;
const CACHE_MAX = 200;
const CACHE_TTL_MS = 30 * 60 * 1000;

/** Models to try in order — first one your API key can use wins. */
const TRANSLATION_MODELS = [
  "gemini-2.5-flash",
  "gemini-2.0-flash-lite",
  "gemini-1.5-flash",
  "gemini-2.0-flash",
] as const;

type CacheEntry = { data: Record<string, string>; expires: number };
const translationCache = new Map<string, CacheEntry>();

function buildCacheKey(
  text: string,
  sourceLang: string,
  targetLang: string
): string {
  return `${sourceLang}|${targetLang}|${text.trim()}`;
}

function getCached(key: string): Record<string, string> | null {
  const entry = translationCache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expires) {
    translationCache.delete(key);
    return null;
  }
  return entry.data;
}

function setCache(key: string, data: Record<string, string>) {
  if (translationCache.size >= CACHE_MAX) {
    const oldest = translationCache.keys().next().value;
    if (oldest) translationCache.delete(oldest);
  }
  translationCache.set(key, { data, expires: Date.now() + CACHE_TTL_MS });
}

function getApiKey(): string | undefined {
  const raw = process.env.GEMINI_API_KEY?.trim();
  if (!raw) return undefined;
  return raw.replace(/^["']|["']$/g, "");
}

function createAiClient(): GoogleGenAI | null {
  const apiKey = getApiKey();
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { "User-Agent": "aistudio-build" } },
  });
}

function parseRetrySeconds(raw: string): number {
  const retryIn = raw.match(/retry in ([\d.]+)\s*s/i);
  if (retryIn) return Math.min(120, Math.ceil(parseFloat(retryIn[1])));
  const delay = raw.match(/retryDelay["']?\s*:\s*"?(\d+)/i);
  if (delay) return Math.min(120, parseInt(delay[1], 10));
  return 15;
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function parseGeminiFailure(raw: string): {
  error: string;
  hint?: string;
  code?: string;
  retryAfterSeconds?: number;
} {
  const lower = raw.toLowerCase();

  if (
    lower.includes("429") ||
    lower.includes("resource_exhausted") ||
    lower.includes("quota")
  ) {
    const noQuota = lower.includes("limit: 0");
    return {
      code: "QUOTA_EXCEEDED",
      retryAfterSeconds: parseRetrySeconds(raw),
      error: noQuota
        ? "This API key has no free Gemini quota left. Create a new key (AIza…) or enable billing in Google AI Studio."
        : "Too many requests. Wait a moment, turn off Live mode, then try again.",
      hint: "https://aistudio.google.com/apikey",
    };
  }

  if (
    lower.includes("api_key_invalid") ||
    lower.includes("invalid api key") ||
    lower.includes("permission_denied") ||
    (lower.includes("401") && lower.includes("api"))
  ) {
    return {
      error:
        "Invalid API key. Create a new key at Google AI Studio (keys usually start with AIza).",
      hint: "https://aistudio.google.com/apikey",
    };
  }

  if (lower.includes("503") || lower.includes("unavailable")) {
    return {
      error:
        "Gemini servers are busy right now. Wait a few seconds and try again.",
    };
  }

  if (lower.includes("404") && lower.includes("model")) {
    return {
      error: "No supported Gemini model is available for your API key.",
      hint: "https://ai.google.dev/gemini-api/docs/models",
    };
  }

  return {
    error: "Translation failed. Check your API key and Gemini quota.",
  };
}

async function callModel(
  ai: GoogleGenAI,
  model: string,
  prompt: string
): Promise<Record<string, string>> {
  const response = await ai.models.generateContent({
    model,
    contents: prompt,
    config: {
      temperature: 0.2,
      maxOutputTokens: 8192,
      systemInstruction:
        "You are a fast, accurate translator. Return JSON only.",
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          translatedText: { type: Type.STRING },
          detectedSourceLanguage: { type: Type.STRING },
          detectedLanguageCode: { type: Type.STRING },
        },
        required: [
          "translatedText",
          "detectedSourceLanguage",
          "detectedLanguageCode",
        ],
      },
    },
  });

  const rawText = response.text?.trim();
  if (!rawText) throw new Error(`Empty response from ${model}`);

  return JSON.parse(rawText) as Record<string, string>;
}

function isQuotaError(msg: string) {
  return (
    msg.includes("429") ||
    msg.includes("RESOURCE_EXHAUSTED") ||
    msg.toLowerCase().includes("quota")
  );
}

function isRetryableError(msg: string) {
  return (
    isQuotaError(msg) ||
    msg.includes("503") ||
    msg.includes("UNAVAILABLE") ||
    msg.includes("404") ||
    msg.toLowerCase().includes("not found")
  );
}

async function translateWithFallback(
  ai: GoogleGenAI,
  prompt: string,
  sourceLang: string
): Promise<Record<string, string>> {
  let lastError = "No models available";

  for (const model of TRANSLATION_MODELS) {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const parsed = await callModel(ai, model, prompt);
        console.log(`Translation OK via ${model}`);
        return {
          translatedText: parsed.translatedText ?? "",
          detectedSourceLanguage: parsed.detectedSourceLanguage ?? "",
          detectedLanguageCode:
            parsed.detectedLanguageCode ??
            (sourceLang === "auto" ? "" : sourceLang),
        };
      } catch (err: unknown) {
        lastError = err instanceof Error ? err.message : String(err);

        if (isQuotaError(lastError) && lastError.includes("limit: 0")) {
          throw new Error(lastError);
        }

        if (isQuotaError(lastError) && attempt === 0) {
          const waitSec = parseRetrySeconds(lastError);
          console.warn(`Quota/rate limit on ${model}, retry in ${waitSec}s…`);
          await sleep(waitSec * 1000);
          continue;
        }

        if (isRetryableError(lastError)) {
          console.warn(`Model ${model} unavailable, trying next…`);
          break;
        }

        throw err;
      }
    }
  }

  throw new Error(lastError);
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: "32kb" }));

  let ai: GoogleGenAI | null = createAiClient();
  if (!ai) {
    console.warn("GEMINI_API_KEY is not set — translations will fail until configured.");
  } else {
    console.log("Gemini client ready (key loaded).");
  }

  app.post("/api/translate", async (req, res) => {
    const { text, sourceLang, targetLang, targetLangName, sourceLangName } =
      req.body;

    if (!text?.trim()) {
      return res.status(400).json({ error: "Text to translate is required." });
    }

    if (!targetLang || targetLang === "select") {
      return res.status(400).json({ error: "Please select a target language." });
    }

    const cacheKey = buildCacheKey(text, sourceLang, targetLang);
    const cached = getCached(cacheKey);
    if (cached) {
      res.setHeader("X-Translation-Cache", "HIT");
      return res.json(cached);
    }

    if (!ai) {
      ai = createAiClient();
      if (!ai) {
        return res.status(500).json({
          error:
            "Translation service is not configured. Set GEMINI_API_KEY in a .env file and restart the server.",
          hint: "https://aistudio.google.com/apikey",
        });
      }
    }

    const sourceLabel =
      sourceLang === "auto"
        ? "auto-detect"
        : `${sourceLangName || sourceLang}`;
    const targetLabel = `${targetLangName || targetLang} (${targetLang})`;

    const prompt = `Translate to ${targetLabel} from ${sourceLabel}. Detect the actual language of the input text. Keep line breaks and formatting.\n\n${text.trim()}`;

    try {
      const result = await translateWithFallback(ai, prompt, sourceLang);
      setCache(cacheKey, result);
      res.setHeader("X-Translation-Cache", "MISS");
      res.json(result);
    } catch (error: unknown) {
      const raw = error instanceof Error ? error.message : String(error);
      console.error("Translation error:", raw.slice(0, 500));
      const failure = parseGeminiFailure(raw);
      const status = failure.code === "QUOTA_EXCEEDED" ? 429 : 500;
      res.status(status).json({
        error: failure.error,
        code: failure.code,
        hint: failure.hint,
        retryAfterSeconds: failure.retryAfterSeconds,
      });
    }
  });

  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
      optimizeDeps: {
        include: ["react", "react-dom", "lucide-react"],
      },
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath, { maxAge: "1d", etag: true }));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
