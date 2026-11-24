# MANTRA AI — Phase 1

A mobile-first, installable PWA foundation for the MANTRA AI project.

## Phase 1 includes
- Responsive MANTRA interface
- Web app manifest
- Service worker and basic offline app-shell caching
- GitHub Pages-compatible relative paths

## Important
This is the Phase 1 interface foundation. It does **not** yet contain an AI model, cloud API, document reader, RAG, persistent chat memory, llama.cpp, LiteRT, or Android native code. Those are later phases.

## Deploy with GitHub Pages
1. Create a public GitHub repository named `mantra-ai`.
2. Upload the contents of this folder to the repository root (not the ZIP file).
3. Open repository **Settings → Pages**.
4. Under **Build and deployment**, choose **Deploy from a branch**.
5. Select branch **main** and folder **/(root)**, then Save.
6. Wait for the Pages deployment to finish. Open the URL shown in Settings → Pages.

## Install on Android
1. Open the deployed HTTPS URL in Chrome.
2. Open Chrome menu (⋮).
3. Tap **Install app** or **Add to Home screen**.
4. Confirm installation.

## Updating
Upload changed files to the repository root and commit. GitHub Pages redeploys automatically.

## Project structure
- `index.html` — app screen
- `styles.css` — visual design
- `app.js` — UI interactions and service-worker registration
- `manifest.webmanifest` — install metadata
- `service-worker.js` — offline app-shell cache
- `icons/` — app icons
