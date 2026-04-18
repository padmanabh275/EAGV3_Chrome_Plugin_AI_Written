const SKIP = new Set(["SCRIPT", "STYLE", "NOSCRIPT", "TEMPLATE", "SVG"]);

function isHidden(el: Element): boolean {
  if (!(el instanceof HTMLElement)) return false;
  if (el.hidden) return true;
  const st = window.getComputedStyle(el);
  if (st.display === "none" || st.visibility === "hidden" || Number(st.opacity) === 0) return true;
  return false;
}

function walk(node: Node, parts: string[]): void {
  if (node.nodeType === Node.TEXT_NODE) {
    const t = node.textContent?.replace(/\s+/g, " ").trim();
    if (t) parts.push(t);
    return;
  }
  if (node.nodeType !== Node.ELEMENT_NODE) return;
  const el = node as Element;
  if (SKIP.has(el.tagName)) return;
  if (isHidden(el)) return;
  for (const c of el.childNodes) walk(c, parts);
}

/**
 * Best-effort extraction of human-visible text (not a layout engine).
 */
export function extractVisibleText(doc: Document = document): string {
  const body = doc.body;
  if (!body) return "";
  const parts: string[] = [];
  walk(body, parts);
  const joined = parts.join("\n").replace(/\n{3,}/g, "\n\n").trim();
  if (joined) return joined;
  return body.innerText?.replace(/\s+/g, " ").trim() ?? "";
}
