import { extractVisibleText } from "./extract-visible-text";
import type { MsgFromContent } from "../messaging/types";

/** `scripting.executeScript` reinjection would otherwise duplicate observers and listeners. */
const REENTRY = "__aiAuthContentScriptV1";
const g = globalThis as unknown as Record<string, boolean>;
if (g[REENTRY]) {
  // Already initialized on this document.
} else {
  g[REENTRY] = true;

const DEBOUNCE_MS = 1200;

let autoScan = false;
let paused = false;
let timer: number | undefined;

void chrome.runtime.sendMessage({ type: "GET_SCAN_FLAGS" }).then((r: unknown) => {
  const flags = r as { autoScan?: boolean; paused?: boolean } | undefined;
  if (!flags) return;
  autoScan = Boolean(flags.autoScan);
  paused = Boolean(flags.paused);
  if (autoScan && !paused) postSnapshot();
});

function postSnapshot() {
  if (paused || !autoScan) return;
  window.clearTimeout(timer);
  timer = window.setTimeout(async () => {
    try {
      const text = extractVisibleText();
      const msg: MsgFromContent = {
        type: "VISIBLE_TEXT_SNAPSHOT",
        text,
        url: location.href,
        title: document.title,
      };
      void chrome.runtime.sendMessage(msg);
    } catch {
      // ignore
    }
  }, DEBOUNCE_MS);
}

const mo = new MutationObserver(() => postSnapshot());
if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", () => {
    mo.observe(document.documentElement, { subtree: true, childList: true, characterData: true });
    postSnapshot();
  });
} else {
  mo.observe(document.documentElement, { subtree: true, childList: true, characterData: true });
  postSnapshot();
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type === "COLLECT_TEXT") {
    const text = extractVisibleText();
    sendResponse({
      ok: true,
      text,
      url: location.href,
      title: document.title,
    });
    return;
  }
  if (message?.type === "SET_SCAN_FLAGS") {
    autoScan = Boolean(message.autoScan);
    paused = Boolean(message.paused);
    if (autoScan && !paused) postSnapshot();
    sendResponse({ ok: true });
    return;
  }
  return false;
});

} // single-run guard
