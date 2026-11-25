# MANTRA AI — Phase 2 Files

Upload these files into the root of your `vikasingh1947/MANTRA` repository (keeping `api/chat.js` inside the `api/` folder) alongside your existing `index.html`, `styles.css`, and `icon-512.png`.

## Included Files
- `api/chat.js` — Serverless chat endpoint with CORS headers, `AbortController` timeout, input validation, and server-side system prompt
- `app.js` — Frontend chat client with timeout, retry handling, and service-worker registration
- `manifest.webmanifest` — PWA manifest pointing to `./icon-512.png`
- `service-worker.js` — Offline app-shell cache that bypasses `/api/` requests

## Vercel Environment Variables
- `AI_PROVIDER_API_KEY` — Your AI provider API key
- `AI_PROVIDER_MODEL` — Model name (e.g., `gpt-4o-mini`)
- `AI_PROVIDER_API_URL` — (Optional) Chat completions endpoint if not using OpenAI
- `ALLOWED_ORIGIN` — (Optional) Defaults to `https://vikasingh1947.github.io`
