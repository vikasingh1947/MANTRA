# MANTRA AI — PWA package

## Included
- `index.html`, `styles.css`, `app.js`
- `manifest.webmanifest`, `service-worker.js`
- `icon-512.png`
- `api/chat.js` (existing Gemini server endpoint)

## Deploy
Upload the contents of this package into the root of `vikasingh1947/MANTRA`, preserving the `api/` folder. This package is intended for GitHub Pages frontend + Vercel API deployment.

## Vercel environment variables
- `GEMINI_API_KEY` — required; keep this only in Vercel Environment Variables.
- `GEMINI_MODEL` — optional; set to a currently supported Gemini model ID.
- `ALLOWED_ORIGINS` — optional comma-separated exact origins. Default: `https://vikasingh1947.github.io,https://mantra-ai-five.vercel.app`.

Do not put API keys in `app.js`, HTML, or GitHub.

## Current scope
Cloud chat is connected through the Vercel endpoint. Service worker caches the PWA shell only; chat requests are never cached. Conversation history currently exists only in the open page session. Local models, persistent memory, document RAG, PIN lock and native Android packaging are not included in this PWA build.

## Testing
Serve/deploy over HTTPS (or localhost). Open browser developer tools and check:
1. Manifest loads without errors.
2. Service worker installs and activates.
3. Reload once, then switch offline: the app shell should still open.
4. Online chat should call the Vercel endpoint and return a reply.
5. Offline chat should show a connection error; it is not an offline AI model.
