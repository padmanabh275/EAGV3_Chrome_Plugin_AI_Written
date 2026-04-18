import type { ExtensionSettings, SettingsSnapshot } from "../messaging/types";
import { DEFAULT_SETTINGS } from "../messaging/types";
import { normalizeOpenAiApiKey } from "../net/openai-key";

/** `chrome.storage.local` key for persisted extension settings. */
export const SETTINGS_STORAGE_KEY = "aiAuthSettingsV1";

function mergeDefaults(partial: Partial<ExtensionSettings>): ExtensionSettings {
  return {
    ...DEFAULT_SETTINGS,
    ...partial,
    detectorA: { ...DEFAULT_SETTINGS.detectorA, ...partial.detectorA },
    detectorB: { ...DEFAULT_SETTINGS.detectorB, ...partial.detectorB },
  };
}

export async function loadSettings(): Promise<ExtensionSettings> {
  const data = await chrome.storage.local.get(SETTINGS_STORAGE_KEY);
  const raw = data[SETTINGS_STORAGE_KEY] as Partial<ExtensionSettings> | undefined;
  if (!raw) return { ...DEFAULT_SETTINGS };
  const s = mergeDefaults(raw);
  s.openaiApiKey = normalizeOpenAiApiKey(s.openaiApiKey);
  return s;
}

export async function saveSettings(settings: ExtensionSettings): Promise<void> {
  const next: ExtensionSettings = {
    ...settings,
    openaiApiKey: normalizeOpenAiApiKey(settings.openaiApiKey),
  };
  await chrome.storage.local.set({ [SETTINGS_STORAGE_KEY]: next });
}

export function toSnapshot(s: ExtensionSettings): SettingsSnapshot {
  return {
    openaiModel: s.openaiModel,
    detectorAEnabled: s.detectorA.enabled,
    detectorBEnabled: s.detectorB.enabled,
    detectorAName: s.detectorA.name,
    detectorBName: s.detectorB.name,
    maxCharsPerRequest: s.maxCharsPerRequest,
    autoScan: s.autoScan,
    pauseExtraction: s.pauseExtraction,
    hasOpenaiKey: Boolean(s.openaiApiKey?.trim()),
  };
}
