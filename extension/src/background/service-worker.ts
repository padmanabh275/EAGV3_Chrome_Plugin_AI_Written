import type { MsgFromBackground, MsgFromSidePanel, MsgFromContent } from "../messaging/types";
import { DEFAULT_SETTINGS } from "../messaging/types";
import { loadSettings, saveSettings, toSnapshot } from "../storage/settings-store";
import { redactAndTruncate } from "../privacy/redact";
import { createHttpDetectorProvider } from "../detectors/http-detector";
import type { DetectorProvider } from "../detectors/types";
import { computeEnsemble } from "../detectors/ensemble";
import { citationScan, extractEvidenceSnippets, segmentBreakdown } from "../educator/tools";
import { runOpenAiAgentLoop } from "../agent/openai-agent";
import { buildScanInstructions, SCAN_TRACE_LABEL } from "../copy/scan-messages";
import { buildTraceExport, newTrace, type TraceExport } from "../trace/trace";
import { resolveOpenAiV1Base } from "../openai/openai-endpoint";
import { verifyOpenAiCredentials } from "../openai/verify-openai";

const latestByTab = new Map<number, { text: string; url: string; title: string; t: number }>();
let lastExport: TraceExport | null = null;

chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(() => undefined);

async function broadcastScanFlags(): Promise<void> {
  const s = await loadSettings();
  const tabs = await chrome.tabs.query({});
  for (const t of tabs) {
    if (!t.id || !t.url?.startsWith("http")) continue;
    try {
      await chrome.tabs.sendMessage(t.id, {
        type: "SET_SCAN_FLAGS",
        autoScan: s.autoScan,
        paused: s.pauseExtraction,
      });
    } catch {
      // tab may not have content script
    }
  }
}

chrome.runtime.onInstalled.addListener(() => {
  void broadcastScanFlags();
});

chrome.runtime.onStartup.addListener(() => {
  void broadcastScanFlags();
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (!message || typeof message !== "object") return;

  if ((message as MsgFromContent).type === "VISIBLE_TEXT_SNAPSHOT") {
    const m = message as MsgFromContent;
    const tabId = sender.tab?.id;
    if (tabId !== undefined) {
      latestByTab.set(tabId, { text: m.text, url: m.url, title: m.title, t: Date.now() });
    }
    sendResponse({ ok: true });
    return;
  }

  if ((message as { type: string }).type === "GET_SCAN_FLAGS") {
    void loadSettings().then((s) => {
      sendResponse({ autoScan: s.autoScan, paused: s.pauseExtraction });
    });
    return true;
  }

  const typed = message as MsgFromSidePanel;
  if (typed.type === "GET_SETTINGS_SNAPSHOT") {
    void loadSettings().then((s) => {
      const payload: MsgFromBackground = { type: "SETTINGS_SNAPSHOT", snapshot: toSnapshot(s) };
      sendResponse(payload);
    });
    return true;
  }

  if (typed.type === "GET_TRACE") {
    sendResponse({ exportPayload: lastExport });
    return true;
  }

  if (typed.type === "SET_AUTO_SCAN") {
    void (async () => {
      const s = await loadSettings();
      s.autoScan = typed.enabled;
      await saveSettings(s);
      await broadcastScanFlags();
      sendResponse({ ok: true, snapshot: toSnapshot(s) });
    })();
    return true;
  }

  if (typed.type === "SET_PAUSE_EXTRACTION") {
    void (async () => {
      const s = await loadSettings();
      s.pauseExtraction = typed.paused;
      await saveSettings(s);
      await broadcastScanFlags();
      sendResponse({ ok: true, snapshot: toSnapshot(s) });
    })();
    return true;
  }

  if (typed.type === "ANALYZE_TAB") {
    void handleAnalyzeTab(typed.query, typed.tabId).then(sendResponse).catch((e) => {
      sendResponse({ error: e instanceof Error ? e.message : String(e) });
    });
    return true;
  }

  if ((message as { type: string }).type === "VERIFY_OPENAI_KEY") {
    const m = message as { type: "VERIFY_OPENAI_KEY"; apiKey?: string; apiBaseUrl?: string };
    void (async () => {
      const s = await loadSettings();
      const apiKey = m.apiKey !== undefined && m.apiKey !== "" ? m.apiKey : s.openaiApiKey;
      const baseRaw = m.apiBaseUrl !== undefined ? m.apiBaseUrl : s.openaiApiBase;
      const r = await verifyOpenAiCredentials({ apiKey, apiBaseUrl: baseRaw });
      sendResponse(r);
    })();
    return true;
  }

  return;
});

function isInjectableUrl(url: string | undefined): boolean {
  if (!url) return false;
  const u = url.toLowerCase();
  if (!u.startsWith("http://") && !u.startsWith("https://")) return false;
  if (u.includes("chromewebstore.google.com")) return false;
  if (u.includes("chrome.google.com/webstore")) return false;
  return true;
}

function isNoContentScriptReceiverError(err: unknown): boolean {
  const m = err instanceof Error ? err.message : String(err);
  return m.includes("Receiving end does not exist") || m.includes("Could not establish connection");
}

async function collectTabText(tabId: number): Promise<{ text: string; url: string; title: string }> {
  const tab = await chrome.tabs.get(tabId);
  if (!isInjectableUrl(tab.url)) {
    throw new Error(
      "This tab cannot run the page scanner. Open a normal http(s) page, reload after installing the extension, and avoid Chrome Web Store, PDF viewer, and chrome:// URLs.",
    );
  }

  type CollectRes = { ok?: boolean; text?: string; url?: string; title?: string };

  async function askPage(): Promise<CollectRes> {
    return (await chrome.tabs.sendMessage(tabId, { type: "COLLECT_TEXT" })) as CollectRes;
  }

  let res: CollectRes;
  try {
    res = await askPage();
  } catch (e) {
    if (!isNoContentScriptReceiverError(e)) throw e;
    try {
      await chrome.scripting.executeScript({ target: { tabId }, files: ["content-script.js"] });
    } catch (inj) {
      const msg = inj instanceof Error ? inj.message : String(inj);
      throw new Error(
        `No listener on this page yet (${msg}). Reload the tab, then analyze again.`,
      );
    }
    res = await askPage();
  }

  if (!res?.ok) throw new Error("Could not read page text (try reloading the tab).");
  return { text: res.text ?? "", url: res.url ?? "", title: res.title ?? "" };
}

async function handleAnalyzeTab(query: string, tabIdArg?: number): Promise<{ exportPayload: TraceExport } | { error: string }> {
  const settings = await loadSettings();
  if (!settings.openaiApiKey.trim()) {
    return { error: "OpenAI API key missing. Add it in the Options page." };
  }

  const tab =
    tabIdArg !== undefined
      ? await chrome.tabs.get(tabIdArg)
      : (await chrome.tabs.query({ active: true, currentWindow: true }))[0];
  if (!tab?.id) return { error: "No active tab." };

  let page: { text: string; url: string; title: string };
  try {
    page = await collectTabText(tab.id);
  } catch (e) {
    return { error: e instanceof Error ? e.message : String(e) };
  }

  const { text: redacted, stats } = redactAndTruncate(page.text, {
    maxLength: settings.maxCharsPerRequest,
    customRegexSources: settings.customRedactPatterns,
  });

  const trace = newTrace();

  const providers: DetectorProvider[] = [
    createHttpDetectorProvider("detectorA", settings.detectorA),
    createHttpDetectorProvider("detectorB", settings.detectorB),
  ].filter(Boolean) as DetectorProvider[];

  const toolExecutor = async (name: string, args: Record<string, unknown>) => {
    switch (name) {
      case "run_detector_ensemble": {
        if (!providers.length) {
          return { note: "No HTTP detectors enabled.", ensemble: null };
        }
        const weighted = [];
        for (const p of providers) {
          const r = await p.analyze(redacted);
          weighted.push({ result: { ...r, provider: p.id }, weight: p.weight });
        }
        return computeEnsemble(weighted);
      }
      case "extract_evidence_snippets": {
        const max = Number(args.maxSnippets ?? 4);
        return { snippets: extractEvidenceSnippets(redacted, max) };
      }
      case "citation_scan": {
        return citationScan(redacted);
      }
      case "segment_breakdown": {
        const n = Number(args.numSegments ?? 4);
        return { segments: segmentBreakdown(redacted, n) };
      }
      default:
        return { error: `Unknown tool: ${name}` };
    }
  };

  const redactionSummary =
    stats.truncated || stats.emails || stats.phones || stats.cards || stats.custom
      ? `Some fragments were masked or the text was shortened before analysis. Summary: ${JSON.stringify(stats)}.`
      : "Little or nothing needed masking on this page.";

  const instructions = buildScanInstructions({
    pageUrl: page.url,
    pageTitle: page.title,
    redactionSummary,
    optionalReaderNote: query.trim() || undefined,
  });

  const displayUserQuery = query.trim().length > 0 ? `${SCAN_TRACE_LABEL} (with your note)` : SCAN_TRACE_LABEL;

  const apiBaseUrl = resolveOpenAiV1Base(settings.openaiApiBase);

  const finalText = await runOpenAiAgentLoop({
    apiKey: settings.openaiApiKey,
    apiBaseUrl,
    model: settings.openaiModel.trim() || DEFAULT_SETTINGS.openaiModel,
    userQuery: instructions,
    displayUserQuery,
    analysisText: redacted,
    trace: (ev) => trace.push(ev),
    toolExecutor,
  });

  const exportPayload = buildTraceExport(trace.events, finalText);
  lastExport = exportPayload;
  return { exportPayload };
}
