export interface Language {
  code: string;
  name: string;
  nativeName: string;
  popular?: boolean;
}

export interface HistoryEntry {
  id: string;
  originalText: string;
  translatedText: string;
  sourceLang: string;
  targetLang: string;
  sourceLangName: string;
  targetLangName: string;
  timestamp: number;
  favorite?: boolean;
}
