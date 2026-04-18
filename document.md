# Examples: running and using the “Is this page AI-written?” extension

This file walks through practical ways to build, load, and exercise the extension. It complements [README.md](README.md).

---

## 1. Build and load (first time)

### 1.1 Build from source

Using npm from Conda env `torch_env` (Windows-friendly):

```powershell
cd c:\Users\Padmanabh\OneDrive\Documents\EAGV3_S3
conda activate torch_env
npm install
npm run build
```

Or call npm without activating:

```powershell
& "$env:USERPROFILE\.conda\envs\torch_env\npm.cmd" run build
```

### 1.2 Load unpacked in Chrome

1. Open `chrome://extensions`.
2. Turn on **Developer mode**.
3. **Load unpacked** → choose the folder  
   `c:\Users\Padmanabh\OneDrive\Documents\EAGV3_S3\extension\dist`  
   (the directory that contains `manifest.json` after the build).

### 1.3 Pin or open the side panel

Click the extension’s toolbar icon (or use Chrome’s extension menu). The side panel should open; if not, ensure the manifest includes the side panel and that you granted normal extension permissions.

---

## 2. Minimal “happy path” example

**Goal:** Get a simple summary for a normal website.

1. Build and load the extension (section 1).
2. Open **Settings** from the side panel and paste your **OpenAI API key**, then **Save**.
3. Open a normal tab, e.g. `https://example.com`.
4. Open the **side panel** for that window.
5. Click **Scan this page** (leave the optional note blank unless you want a focus, e.g. “only the article body”).
6. Read **Your summary** at the top. Open **Behind the scenes** if you want step-by-step detail, or **Technical export** for JSON.

---

## 3. Example: local fixture page (file URL)

**Goal:** Predictable text (URLs, email-like strings) without relying on the live web.

1. Build and load the extension.
2. Open the fixture in the browser:  
   `file:///c:/Users/Padmanabh/OneDrive/Documents/EAGV3_S3/extension/fixtures/sample-page.html`  
   (adjust the path to match your machine.)
3. **Note:** Some Chrome policies restrict extension content scripts on `file://`. If analysis fails, host the same HTML on `http://localhost` instead, or use any `https://` page.

**Optional note** (in the side panel, if you want to steer the scan):

```text
Focus on the main article, not the navigation menu.
```

---

## 4. Example: Options — two HTTP detectors (conceptual)

**Goal:** Wire “Detector A” and “Detector B” to your own scoring endpoints (replace URLs and JSON paths with your API’s contract).

Assume each detector accepts POST JSON `{"text":"..."}` and returns JSON like:

```json
{ "score": 0.73, "label": "mixed" }
```

**Detector A — Options fields**

| Field | Example value |
|--------|----------------|
| Enabled | ✓ |
| Display name | My API Alpha |
| HTTP method | POST |
| Endpoint URL | `https://api.example.com/v1/ai-score` |
| Headers JSON | `{"Content-Type":"application/json","Authorization":"Bearer YOUR_TOKEN"}` |
| POST body template | `{"text":"{{TEXT}}"}` |
| Score JSON dot path | `score` |
| Label JSON dot path | `label` |
| Weight | `0.5` |

**Detector B** — same idea with a second URL and weight `0.5`.

**Important:** Header values must be plain ASCII/Latin-1 in the worker (smart quotes or Unicode in pasted headers can break `fetch`; the extension sanitizes non–Latin-1 characters to avoid crashes).

With detectors configured, a normal **Scan this page** run will use them automatically. If detectors are disabled or URLs are empty, the assistant still explains that no extra detector apps were connected.

---

## 5. Example: Educator-style optional notes

Put plain instructions in the **optional note** box; the assistant is already guided to use structure, links, and samples, but you can steer it:

```text
We are reviewing a student essay: mention sources, quote two strong examples, and say how confident you are.
```

---

## 6. Example: Auto-scan vs manual analyze

**Auto-scan (side panel checkbox):** Periodically sends **visible text snapshots** to the background script for the current tab (debounced). It does **not** by itself call OpenAI on every change; it is meant for lighter “live capture” behavior.

**Manual scan:** Runs the full check once when you click **Scan this page**.

**Typical workflow**

1. Leave **Keep updating as I browse** off on sensitive sites.
2. On a research tab, you can turn it on if you want the extension to follow text changes (still no full scan until you press **Scan this page**).
3. When ready, click **Scan this page**.

**Pause extraction:** Stops the content script from posting snapshots while auto-scan is on.

---

## 7. Example: After install or code update

**Goal:** Avoid “Receiving end does not exist” / missing content script.

1. Run `npm run build` again.
2. On `chrome://extensions`, click **Reload** on this extension.
3. **Reload the webpage tab** (F5) you want to analyze.
4. Run **Scan this page** again on an `http://` or `https://` page (not Web Store, not `chrome://`).

---

## 8. Example: Verifying the project (developers)

```powershell
conda activate torch_env
cd c:\Users\Padmanabh\OneDrive\Documents\EAGV3_S3
npm test
```

If `conda run -n torch_env npm test` errors on Windows consoles, use:

```powershell
& "$env:USERPROFILE\.conda\envs\torch_env\npm.cmd" test
```

---

## 9. Quick reference — what must be true

| Requirement | Why |
|-------------|-----|
| OpenAI API key in Options | Agent and tool orchestration use OpenAI. |
| Tab is `http` or `https` | Content script and `tabs.sendMessage` need a normal page. |
| Tab reloaded after extension changes | Ensures the content script is attached. |
| Optional detector permissions | First call to a new detector host may prompt for host access. |

---

## 10. Export shape (for automation)

After a run, **Download JSON** produces an object roughly like:

- `events`: ordered trace (`user_query`, `assistant`, `tool_call`, `tool_result`, `final`).
- `chainString`: single-line arrow-separated summary for quick logs.
- `resultSummary`: final assistant summary string when present.

You can grep or pipe these files into your own pipelines for experiments or coursework.
