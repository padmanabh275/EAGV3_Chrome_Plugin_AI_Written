import "./options.css";
import type { ExtensionSettings, HttpDetectorProfile } from "../messaging/types";
import { DEFAULT_SETTINGS } from "../messaging/types";
import { normalizeOpenAiApiKey } from "../net/openai-key";
import { loadSettings, saveSettings } from "../storage/settings-store";

const root = document.getElementById("root");
if (!root) throw new Error("#root missing");

function field<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  id: string,
  label: string,
  extra: Partial<HTMLElement> = {},
): HTMLElement {
  const wrap = document.createElement("div");
  const lab = document.createElement("label");
  lab.htmlFor = id;
  lab.textContent = label;
  const el = document.createElement(tag) as HTMLElement;
  el.id = id;
  Object.assign(el, extra);
  wrap.appendChild(lab);
  wrap.appendChild(el);
  return wrap;
}

function detectorFieldset(title: string, prefix: "detectorA" | "detectorB"): HTMLElement {
  const fs = document.createElement("fieldset");
  const lg = document.createElement("legend");
  lg.textContent = title;
  fs.appendChild(lg);

  /** IDs under `fs` are not in `document` until the fieldset is appended; use subtree queries. */
  const q = <T extends HTMLElement>(sel: string) => fs.querySelector(sel) as T;

  fs.appendChild(field("input", `${prefix}_enabled`, "Enabled", { type: "checkbox" } as unknown as Partial<HTMLInputElement>));
  q<HTMLInputElement>(`#${prefix}_enabled`).className = "toggle";

  fs.appendChild(field("input", `${prefix}_name`, "Display name"));
  fs.appendChild(field("select", `${prefix}_method`, "HTTP method"));
  q<HTMLSelectElement>(`#${prefix}_method`).innerHTML = `<option value="POST">POST</option><option value="GET">GET</option>`;

  fs.appendChild(field("input", `${prefix}_url`, "Endpoint URL"));
  fs.appendChild(field("textarea", `${prefix}_headers`, "Headers JSON"));
  q<HTMLTextAreaElement>(`#${prefix}_headers`).className = "code";
  fs.appendChild(field("textarea", `${prefix}_body`, "POST body template (use {{TEXT}} placeholder)"));
  q<HTMLTextAreaElement>(`#${prefix}_body`).className = "code";
  fs.appendChild(field("input", `${prefix}_scorePath`, "Score JSON dot path (0-1)", { placeholder: "data.score" } as Partial<HTMLInputElement>));
  fs.appendChild(field("input", `${prefix}_labelPath`, "Label JSON dot path (optional)", { placeholder: "label" } as Partial<HTMLInputElement>));
  fs.appendChild(field("input", `${prefix}_weight`, "Weight (0-1)", { type: "number", step: "0.05", min: "0", max: "1" } as Partial<HTMLInputElement>));

  return fs;
}

function readDetector(prefix: "detectorA" | "detectorB"): HttpDetectorProfile {
  const enabled = (document.getElementById(`${prefix}_enabled`) as HTMLInputElement).checked;
  const name = (document.getElementById(`${prefix}_name`) as HTMLInputElement).value.trim() || prefix;
  const method = (document.getElementById(`${prefix}_method`) as HTMLSelectElement).value as "POST" | "GET";
  const url = (document.getElementById(`${prefix}_url`) as HTMLInputElement).value.trim();
  const headersJson = (document.getElementById(`${prefix}_headers`) as HTMLTextAreaElement).value;
  const bodyTemplate = (document.getElementById(`${prefix}_body`) as HTMLTextAreaElement).value;
  const scoreJsonPath = (document.getElementById(`${prefix}_scorePath`) as HTMLInputElement).value.trim() || "score";
  const labelJsonPath = (document.getElementById(`${prefix}_labelPath`) as HTMLInputElement).value.trim() || undefined;
  const weight = Number((document.getElementById(`${prefix}_weight`) as HTMLInputElement).value || 0.5);
  return {
    enabled,
    name,
    method,
    url,
    headersJson,
    bodyTemplate,
    scoreJsonPath,
    labelJsonPath,
    weight: Number.isFinite(weight) ? weight : 0.5,
  };
}

function writeDetector(prefix: "detectorA" | "detectorB", d: HttpDetectorProfile): void {
  (document.getElementById(`${prefix}_enabled`) as HTMLInputElement).checked = d.enabled;
  (document.getElementById(`${prefix}_name`) as HTMLInputElement).value = d.name;
  (document.getElementById(`${prefix}_method`) as HTMLSelectElement).value = d.method;
  (document.getElementById(`${prefix}_url`) as HTMLInputElement).value = d.url;
  (document.getElementById(`${prefix}_headers`) as HTMLTextAreaElement).value = d.headersJson;
  (document.getElementById(`${prefix}_body`) as HTMLTextAreaElement).value = d.bodyTemplate;
  (document.getElementById(`${prefix}_scorePath`) as HTMLInputElement).value = d.scoreJsonPath;
  (document.getElementById(`${prefix}_labelPath`) as HTMLInputElement).value = d.labelJsonPath ?? "";
  (document.getElementById(`${prefix}_weight`) as HTMLInputElement).value = String(d.weight);
}

async function mount(): Promise<void> {
  const h = document.createElement("h1");
  h.textContent = "Settings — page scan";
  root.appendChild(h);

  const intro = document.createElement("p");
  intro.className = "options-intro";
  intro.textContent =
    "The side panel needs an OpenAI API key to read the page and write your summary. Create a key at platform.openai.com (you may need a small credit balance). Only share pages you are allowed to send to OpenAI.";
  root.appendChild(intro);

  const warn = document.createElement("div");
  warn.className = "options-callout";
  warn.textContent =
    "Your key is stored in this browser like a saved password—fine for personal use; avoid on shared computers.";
  root.appendChild(warn);

  const step1 = document.createElement("h2");
  step1.className = "options-step-title";
  step1.textContent = "Step 1 — connect OpenAI";
  root.appendChild(step1);

  root.appendChild(field("input", "openaiKey", "API key", { type: "password", autocomplete: "off" } as Partial<HTMLInputElement>));
  const keyInput = document.getElementById("openaiKey") as HTMLInputElement | null;
  if (!keyInput) throw new Error("openaiKey input missing from DOM");
  keyInput.maxLength = 512;
  keyInput.spellcheck = false;
  const keyHint = document.createElement("p");
  keyHint.className = "key-hint";
  keyHint.textContent =
    "Use only the secret line from OpenAI (starts with sk- or sk-proj-, usually well under 200 characters). If this box looks “endless,” you pasted a whole page of JSON or text—clear it, copy just the key, or click Trim below.";
  root.appendChild(keyHint);
  const trimKey = document.createElement("button");
  trimKey.type = "button";
  trimKey.textContent = "Trim pasted text to the sk- key only";
  trimKey.addEventListener("click", () => {
    keyInput.value = normalizeOpenAiApiKey(keyInput.value);
  });
  root.appendChild(trimKey);

  root.appendChild(field("input", "openaiModel", "Model name (usually leave default)", { placeholder: DEFAULT_SETTINGS.openaiModel } as Partial<HTMLInputElement>));

  const advanced = document.createElement("details");
  advanced.className = "options-advanced";
  const advSum = document.createElement("summary");
  advSum.textContent = "Advanced — optional detector websites & privacy tweaks";
  advanced.appendChild(advSum);

  const advNote = document.createElement("p");
  advNote.className = "options-adv-note";
  advNote.textContent =
    "Only for people who already use separate “AI detector” APIs. Everyone else can ignore this section.";
  advanced.appendChild(advNote);

  advanced.appendChild(
    field("input", "openaiApiBase", "OpenAI API address (leave blank for normal accounts)", {
      placeholder: "https://api.openai.com/v1",
    } as Partial<HTMLInputElement>),
  );

  advanced.appendChild(
    field("input", "maxChars", "Maximum characters sent after masking (long pages are shortened)", {
      type: "number",
      min: "2000",
      max: "100000",
    } as Partial<HTMLInputElement>),
  );
  advanced.appendChild(
    field("textarea", "customRedact", "Extra masking patterns — one regular expression per line (expert only)", {
      className: "code",
    } as Partial<HTMLTextAreaElement>),
  );

  advanced.appendChild(detectorFieldset("Optional detector A", "detectorA"));
  advanced.appendChild(detectorFieldset("Optional detector B", "detectorB"));

  root.appendChild(advanced);

  const bar = document.createElement("div");
  bar.className = "toolbar";
  const save = document.createElement("button");
  save.type = "button";
  save.textContent = "Save";
  const testConn = document.createElement("button");
  testConn.type = "button";
  testConn.textContent = "Test OpenAI connection";
  const reset = document.createElement("button");
  reset.type = "button";
  reset.textContent = "Reset to defaults";
  const status = document.createElement("span");
  status.id = "options-status";
  bar.appendChild(save);
  bar.appendChild(testConn);
  bar.appendChild(reset);
  bar.appendChild(status);
  root.appendChild(bar);

  testConn.addEventListener("click", async () => {
    status.textContent = "Testing…";
    const keyEl = document.getElementById("openaiKey") as HTMLInputElement | null;
    const baseEl = document.getElementById("openaiApiBase") as HTMLInputElement | null;
    const r = (await chrome.runtime.sendMessage({
      type: "VERIFY_OPENAI_KEY",
      apiKey: keyEl?.value ?? "",
      apiBaseUrl: baseEl?.value ?? "",
    })) as { ok: boolean; status?: number; detail?: string };
    if (r.ok) {
      status.textContent = "Success — OpenAI accepted this key. Click Save to keep it.";
    } else {
      status.textContent = `Failed (HTTP ${String(r.status)}): ${(r.detail ?? "").slice(0, 280)}`;
    }
  });

  async function refresh(): Promise<void> {
    const s = await loadSettings();
    (document.getElementById("openaiKey") as HTMLInputElement).value = s.openaiApiKey;
    (document.getElementById("openaiModel") as HTMLInputElement).value = s.openaiModel;
    (document.getElementById("openaiApiBase") as HTMLInputElement).value = s.openaiApiBase;
    (document.getElementById("maxChars") as HTMLInputElement).value = String(s.maxCharsPerRequest);
    (document.getElementById("customRedact") as HTMLTextAreaElement).value = s.customRedactPatterns.join("\n");
    writeDetector("detectorA", s.detectorA);
    writeDetector("detectorB", s.detectorB);
    status.textContent = "";
  }

  save.addEventListener("click", async () => {
    const cur = await loadSettings();
    const keyEl = document.getElementById("openaiKey") as HTMLInputElement;
    keyEl.value = normalizeOpenAiApiKey(keyEl.value);
    const s: ExtensionSettings = {
      ...cur,
      openaiApiKey: keyEl.value.trim(),
      openaiModel: (document.getElementById("openaiModel") as HTMLInputElement).value.trim() || DEFAULT_SETTINGS.openaiModel,
      openaiApiBase: (document.getElementById("openaiApiBase") as HTMLInputElement).value.trim(),
      maxCharsPerRequest: Number((document.getElementById("maxChars") as HTMLInputElement).value || DEFAULT_SETTINGS.maxCharsPerRequest),
      customRedactPatterns: (document.getElementById("customRedact") as HTMLTextAreaElement).value
        .split("\n")
        .map((l) => l.trim())
        .filter(Boolean),
      detectorA: readDetector("detectorA"),
      detectorB: readDetector("detectorB"),
    };
    await saveSettings(s);
    status.textContent = "Saved.";
  });

  reset.addEventListener("click", async () => {
    await saveSettings({ ...DEFAULT_SETTINGS });
    await refresh();
    status.textContent = "Defaults restored.";
  });

  await refresh();
}

void mount();
