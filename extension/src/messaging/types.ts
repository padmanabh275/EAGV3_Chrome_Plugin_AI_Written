import type { TraceExport } from "../trace/trace";

export type MsgFromSidePanel =
  | { type: "ANALYZE_TAB"; query: string; tabId?: number }
  | { type: "GET_TRACE" }
  | { type: "GET_SETTINGS_SNAPSHOT" }
  | { type: "SET_AUTO_SCAN"; enabled: boolean }
  | { type: "SET_PAUSE_EXTRACTION"; paused: boolean };

export type MsgFromContent = {
  type: "VISIBLE_TEXT_SNAPSHOT";
  text: string;
  url: string;
  title: string;
};

export type MsgFromBackground =
  | { type: "ANALYSIS_RESULT"; exportPayload: TraceExport; error?: string }
  | { type: "TRACE_UPDATE"; exportPayload: TraceExport }
  | { type: "SETTINGS_SNAPSHOT"; snapshot: SettingsSnapshot }
  | { type: "AUTO_SCAN_STATE"; enabled: boolean };

export type MsgToBackground =
  | MsgFromSidePanel
  | MsgFromContent
  | { type: "REQUEST_VISIBLE_TEXT"; tabId: number };

/** Serializable settings for UI (no secrets in snapshot if we strip — we still send masked flags). */
export type SettingsSnapshot = {
  openaiModel: string;
  detectorAEnabled: boolean;
  detectorBEnabled: boolean;
  detectorAName: string;
  detectorBName: string;
  maxCharsPerRequest: number;
  autoScan: boolean;
  pauseExtraction: boolean;
  hasOpenaiKey: boolean;
};

export type ExtensionSettings = {
  openaiApiKey: string;
  openaiModel: string;
  /** OpenAI REST root, e.g. https://api.openai.com/v1 — change only if your account uses a compatible proxy. */
  openaiApiBase: string;
  /** JSON body template with placeholder {{TEXT}} */
  detectorA: HttpDetectorProfile;
  detectorB: HttpDetectorProfile;
  maxCharsPerRequest: number;
  autoScan: boolean;
  pauseExtraction: boolean;
  customRedactPatterns: string[];
};

export type HttpDetectorProfile = {
  enabled: boolean;
  name: string;
  method: "POST" | "GET";
  url: string;
  headersJson: string;
  bodyTemplate: string;
  /** Dot path to numeric score 0-1 in JSON response, e.g. "data.score" */
  scoreJsonPath: string;
  /** Optional dot path to label string */
  labelJsonPath?: string;
  weight: number;
};

export const DEFAULT_SETTINGS: ExtensionSettings = {
  openaiApiKey: "",
  openaiModel: "gpt-4o-mini",
  openaiApiBase: "",
  maxCharsPerRequest: 12000,
  autoScan: false,
  pauseExtraction: false,
  customRedactPatterns: [],
  detectorA: {
    enabled: false,
    name: "Detector A",
    method: "POST",
    url: "",
    headersJson: '{"Content-Type":"application/json"}',
    bodyTemplate: '{"text":"{{TEXT}}"}',
    scoreJsonPath: "score",
    labelJsonPath: "label",
    weight: 0.5,
  },
  detectorB: {
    enabled: false,
    name: "Detector B",
    method: "POST",
    url: "",
    headersJson: '{"Content-Type":"application/json"}',
    bodyTemplate: '{"text":"{{TEXT}}"}',
    scoreJsonPath: "score",
    labelJsonPath: "label",
    weight: 0.5,
  },
};
