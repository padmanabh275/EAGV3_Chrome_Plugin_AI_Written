# Is this page AI-written? (Chrome MV3)

Chrome/Edge extension for a **one-button scan** of the tab you are on: it reads visible text, masks obvious personal bits locally, runs automated checks (including optional detector APIs you add), and shows a **plain-language summary**. Open “Behind the scenes” or the JSON export if you want technical detail.

## Build (npm from `torch_env`)

If you use Conda and keep npm in `torch_env`:

```powershell
cd path\to\EAGV3_S3
conda run -n torch_env npm install
conda run -n torch_env npm run build
conda run -n torch_env npm test
```

Or activate once:

```powershell
conda activate torch_env
npm install
npm run build
```

If `conda run -n torch_env npm test` errors on Windows (Unicode console), call npm from the env directly:

```powershell
& "$env:USERPROFILE\.conda\envs\torch_env\npm.cmd" test
```

Load **Unpacked**: Chrome → Extensions → Developer mode → Load unpacked → select `extension/dist` (the folder that contains `manifest.json` after build).

The production build keeps **readable JavaScript** and **source maps** so DevTools can show `options.ts` / `sidepanel.ts` instead of only a minified bundle.

## Configure

1. Open **Settings** and paste your **OpenAI API key** (from [API keys](https://platform.openai.com/api-keys)), then click **Test OpenAI connection**. If that succeeds, click **Save**. Use **Test** whenever the key “should” work but scans fail.
2. Leave **OpenAI API address** (under Advanced) blank unless you use a compatible proxy; the default is `https://api.openai.com/v1`.
3. Optionally enable **Detector A / B** under Advanced. Chrome may ask for extra site permissions the first time a detector runs.

## Manual QA

Open `extension/fixtures/sample-page.html` in the browser (file URL), open the side panel, and click **Scan this page**.

## Privacy

Page text is redacted/truncated in the service worker before remote calls. **Keep updating as I browse** only streams text until you click **Scan this page**.
