import "./sidepanel.css";
import type { MsgFromBackground, SettingsSnapshot } from "../messaging/types";
import type { TraceExport, TraceEvent } from "../trace/trace";
import { SETTINGS_STORAGE_KEY } from "../storage/settings-store";

const root = document.getElementById("root");
if (!root) throw new Error("#root missing");

const TOOL_FRIENDLY: Record<string, string> = {
  run_detector_ensemble: "Optional automated detectors (if you set them up)",
  extract_evidence_snippets: "Sample longer passages from the page",
  citation_scan: "Links and references found on the page",
  segment_breakdown: "Whether the text is very even from start to finish",
};

let latestSnapshot: SettingsSnapshot | null = null;

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Record<string, string | boolean | undefined> = {},
  children: (string | Node)[] = [],
): HTMLElement {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v === undefined) continue;
    if (k === "className") node.className = String(v);
    else if (k.startsWith("data")) node.setAttribute(k, String(v));
    else if (typeof v === "boolean") {
      if (v) (node as HTMLInputElement).setAttribute(k, "");
    } else (node as HTMLElement & Record<string, unknown>)[k] = v;
  }
  for (const c of children) node.appendChild(typeof c === "string" ? document.createTextNode(c) : c);
  return node;
}

function friendlyError(raw: string): string {
  if (raw.includes("invalid_api_key") || raw.includes("Incorrect API key")) {
    return "OpenAI still rejected the key. In Settings, click “Test OpenAI connection” (uses exactly what is in the API key box). If Test fails, open Advanced and check “OpenAI API address” is blank or exactly https://api.openai.com/v1 — unless you use a special proxy. Also paste only the sk-… line (no labels or extra text).";
  }
  if (raw.includes("OpenAI API key missing")) {
    return "Almost there — open Settings and paste your OpenAI API key, then save.";
  }
  if (raw.includes("cannot run the page scanner") || raw.includes("http(s)")) {
    return "Open a normal website (address starts with https://), then try again. This tool does not run on Chrome settings pages, the Web Store, or some PDFs.";
  }
  if (raw.includes("No listener") || raw.includes("Reload the tab")) {
    return "Refresh this webpage (press F5), then tap Scan again.";
  }
  return raw;
}

function friendlyToolLine(name: string): string {
  return TOOL_FRIENDLY[name] ?? name.replaceAll("_", " ");
}

function syncOptionalToolbarFromSnapshot(): void {
  const snap = latestSnapshot;
  const auto = document.getElementById("autoScan") as HTMLInputElement | null;
  const pause = document.getElementById("pause") as HTMLInputElement | null;
  if (auto && snap) auto.checked = snap.autoScan;
  if (pause && snap) pause.checked = snap.pauseExtraction;
}

async function refreshSettings(): Promise<void> {
  const res = (await chrome.runtime.sendMessage({ type: "GET_SETTINGS_SNAPSHOT" })) as MsgFromBackground;
  if (res?.type === "SETTINGS_SNAPSHOT") {
    latestSnapshot = res.snapshot;
    updateSetupBanner();
    updateScanButton();
    syncOptionalToolbarFromSnapshot();
  }
}

function updateSetupBanner(): void {
  const eln = document.getElementById("setupBanner");
  if (!eln || !latestSnapshot) return;
  if (latestSnapshot.hasOpenaiKey) {
    eln.className = "banner ok";
    eln.textContent = "You’re connected — pick a tab with a website and tap Scan this page.";
  } else {
    eln.className = "banner warn";
    eln.textContent = "One quick step: open Settings and add your OpenAI API key (used to read the page and write your summary).";
  }
}

function updateScanButton(): void {
  const btn = document.getElementById("scanBtn") as HTMLButtonElement | null;
  if (!btn || !latestSnapshot) return;
  btn.disabled = !latestSnapshot.hasOpenaiKey;
}

function renderSimpleSummary(exp: TraceExport | null): void {
  const box = document.getElementById("simpleSummary");
  if (!box) return;
  box.innerHTML = "";
  if (!exp?.resultSummary?.trim()) {
    box.appendChild(el("p", { className: "muted" }, ["Your plain-language summary will show up here after a scan."]));
    return;
  }
  box.appendChild(el("div", { className: "summary-text" }, [exp.resultSummary]));
}

function renderBehindTheScenes(exp: TraceExport | null): void {
  const host = document.getElementById("friendlySteps");
  if (!host) return;
  host.innerHTML = "";
  if (!exp?.events?.length) {
    host.appendChild(el("p", { className: "muted" }, ["No scan yet."]));
    return;
  }
  for (const ev of exp.events) {
    host.appendChild(renderFriendlyStep(ev));
  }
  const ta = document.getElementById("exportJson") as HTMLTextAreaElement | null;
  if (ta) ta.value = JSON.stringify(exp, null, 2);
}

function renderFriendlyStep(ev: TraceEvent): HTMLElement {
  const wrap = el("div", { className: "step" });
  if (ev.type === "user_query") {
    wrap.appendChild(el("div", { className: "step-title" }, ["What you asked"]));
    wrap.appendChild(el("div", { className: "step-body" }, [ev.text]));
  } else if (ev.type === "assistant") {
    wrap.appendChild(el("div", { className: "step-title" }, ["Draft notes (before finishing)"]));
    wrap.appendChild(el("div", { className: "step-body prose" }, [ev.text]));
  } else if (ev.type === "tool_call") {
    wrap.appendChild(el("div", { className: "step-title" }, ["Checking: ", friendlyToolLine(ev.name)]));
    wrap.appendChild(el("div", { className: "step-body small" }, ["Details are used internally; your summary stays simple."]));
  } else if (ev.type === "tool_result") {
    wrap.appendChild(el("div", { className: "step-title" }, ["Result: ", friendlyToolLine(ev.name)]));
    wrap.appendChild(el("div", { className: "step-body small mono" }, [truncate(ev.resultJson, 400)]));
  } else if (ev.type === "final") {
    wrap.appendChild(el("div", { className: "step-title" }, ["Final takeaway"]));
    wrap.appendChild(el("div", { className: "step-body prose" }, [ev.summaryJson]));
  }
  return wrap;
}

function truncate(s: string, n: number): string {
  return s.length <= n ? s : `${s.slice(0, n)}…`;
}

async function runScan(): Promise<void> {
  const note = (document.getElementById("optionalNote") as HTMLTextAreaElement).value.trim();
  const status = document.getElementById("status");
  if (status) status.textContent = "Scanning this page… this can take a little while.";
  try {
    const res = await chrome.runtime.sendMessage({ type: "ANALYZE_TAB", query: note });
    if (res?.error) {
      if (status) status.textContent = friendlyError(res.error);
      return;
    }
    if (res?.exportPayload) {
      const exp = res.exportPayload as TraceExport;
      renderSimpleSummary(exp);
      renderBehindTheScenes(exp);
      if (status) status.textContent = "Done. Read the summary above — open “Behind the scenes” if you’re curious.";
    }
  } catch (e) {
    if (status) status.textContent = friendlyError(e instanceof Error ? e.message : String(e));
  }
}

function mount(): void {
  root.appendChild(el("h1", { className: "app-title" }, ["Is this page AI-written?"]));

  root.appendChild(
    el("p", { className: "lede" }, [
      "This extension reads the text you see on the current tab, runs a few automated checks, and explains in everyday language how likely it is that the writing came from AI. It is not proof—just a guided second opinion.",
    ]),
  );

  root.appendChild(el("div", { id: "setupBanner", className: "banner" }, ["Checking setup…"]));

  root.appendChild(el("h2", { className: "section-title" }, ["Scan"]));
  root.appendChild(
    el("p", { className: "hint" }, [
      "Stay on the website you care about, then press the button. Optional: add a short note (for example, “focus on the product description”).",
    ]),
  );

  const noteLabel = document.createElement("label");
  noteLabel.className = "block-label";
  noteLabel.htmlFor = "optionalNote";
  noteLabel.textContent = "Optional note (only if you want something specific)";
  root.appendChild(noteLabel);
  const noteTa = document.createElement("textarea");
  noteTa.id = "optionalNote";
  noteTa.className = "optional-note";
  noteTa.placeholder = "Leave blank for a general scan.";
  noteTa.rows = 2;
  root.appendChild(noteTa);

  const row = el("div", { className: "cta-row" });
  const scanBtn = el("button", { className: "primary big", id: "scanBtn", type: "button" }, ["Scan this page"]) as HTMLButtonElement;
  row.appendChild(scanBtn);
  const settingsBtn = el("button", { type: "button", id: "openSettingsBtn", className: "secondary" }, ["Settings"]) as HTMLButtonElement;
  row.appendChild(settingsBtn);
  root.appendChild(row);

  settingsBtn.addEventListener("click", () => {
    if (chrome.runtime.openOptionsPage) void chrome.runtime.openOptionsPage();
  });
  scanBtn.addEventListener("click", () => void runScan());

  root.appendChild(el("div", { id: "status", className: "status-line" }, [""]));

  root.appendChild(el("h2", { className: "section-title" }, ["Your summary"]));
  root.appendChild(el("div", { id: "simpleSummary", className: "summary-card" }));

  const details = document.createElement("details");
  details.className = "details-block";
  const summ = document.createElement("summary");
  summ.textContent = "Behind the scenes (how the scan worked)";
  details.appendChild(summ);
  details.appendChild(
    el("p", { className: "muted inside-details" }, [
      "The assistant uses hidden steps—style samples, links, optional detector apps you configure, and simple structure checks—then writes the friendly summary you see above.",
    ]),
  );
  details.appendChild(el("div", { id: "friendlySteps", className: "steps" }));

  const tech = document.createElement("details");
  tech.className = "details-block";
  const techSum = document.createElement("summary");
  techSum.textContent = "Technical export (JSON) — for sharing with a teacher or developer";
  tech.appendChild(techSum);
  const exportRow = el("div", { className: "toolbar" });
  exportRow.appendChild(el("button", { type: "button", id: "copyJson" }, ["Copy JSON"]));
  exportRow.appendChild(el("button", { type: "button", id: "downloadJson" }, ["Download"]));
  tech.appendChild(exportRow);
  tech.appendChild(el("textarea", { id: "exportJson", className: "mono export-ta" }));
  root.appendChild(details);
  root.appendChild(tech);

  root.appendChild(el("h2", { className: "section-title" }, ["Live page updates (optional)"]));
  root.appendChild(
    el("p", { className: "hint" }, [
      "Turn on only if you want the extension to keep receiving text as the page changes. Turn off on bank or health sites. It does not run a full scan until you press Scan.",
    ]),
  );
  const toolbar = el("div", { className: "toolbar" });
  toolbar.appendChild(
    el("label", { className: "chk" }, [
      (() => {
        const i = document.createElement("input");
        i.type = "checkbox";
        i.id = "autoScan";
        i.addEventListener("change", async () => {
          await chrome.runtime.sendMessage({ type: "SET_AUTO_SCAN", enabled: i.checked });
          await refreshSettings();
        });
        return i;
      })(),
      el("span", {}, ["Keep updating as I browse"]),
    ]),
  );
  toolbar.appendChild(
    el("label", { className: "chk" }, [
      (() => {
        const i = document.createElement("input");
        i.type = "checkbox";
        i.id = "pause";
        i.addEventListener("change", async () => {
          await chrome.runtime.sendMessage({ type: "SET_PAUSE_EXTRACTION", paused: i.checked });
          await refreshSettings();
        });
        return i;
      })(),
      el("span", {}, ["Pause updates"]),
    ]),
  );
  root.appendChild(toolbar);

  root.appendChild(
    el("p", { className: "fine-print" }, [
      "Text you scan may be sent to OpenAI and to any optional detector websites you add in Settings. Only use pages you are allowed to share.",
    ]),
  );

  document.getElementById("copyJson")?.addEventListener("click", async () => {
    const ta = document.getElementById("exportJson") as HTMLTextAreaElement;
    await navigator.clipboard.writeText(ta.value);
    const st = document.getElementById("status");
    if (st) st.textContent = "JSON copied.";
  });
  document.getElementById("downloadJson")?.addEventListener("click", () => {
    const ta = document.getElementById("exportJson") as HTMLTextAreaElement;
    const blob = new Blob([ta.value], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `page-scan-${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  });

  void refreshSettings();

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== "local" || !changes[SETTINGS_STORAGE_KEY]) return;
    void refreshSettings();
  });

  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState !== "visible") return;
    void refreshSettings();
  });

  void chrome.runtime.sendMessage({ type: "GET_TRACE" }).then((r: unknown) => {
    const payload = (r as { exportPayload?: TraceExport } | null)?.exportPayload;
    if (payload) {
      renderSimpleSummary(payload);
      renderBehindTheScenes(payload);
    } else {
      renderSimpleSummary(null);
      renderBehindTheScenes(null);
    }
  });
}

mount();
