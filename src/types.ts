export type TtsModelId = 'gemini-3.8-flash-tts' | 'gemini-3.8-flash-lite-tts';

export type WorkspaceTab = 'desk' | 'adapter' | 'takes';

export interface ScriptTemplate {
  id: string;
  title: string;
  category: string;
  hookText: string;
  bodyText: string;
  englishTranslation: string;
}

export interface TakeRecord {
  id: string;
  title: string;
  hookText: string;
  bodyText: string;
  model: TtsModelId;
  durationSec: number;
  sampleRate: number;
  audioUrl: string;
  audioBase64: string;
  peaks: number[];
  hookSplitRatio: number;
  createdAt: string;
}

export interface AdaptedScriptResult {
  title: string;
  hookText: string;
  bodyText: string;
  englishTerms: string[];
  englishTranslation: string;
}
