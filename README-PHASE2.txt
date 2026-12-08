MANTRA AI — PHASE 2 UPDATE

Files to replace in the root of vikasingh1947/MANTRA:
- index.html
- app.js
- styles.css
- service-worker.js

Keep existing files and folders, especially:
- api/chat.js
- manifest.webmanifest
- icon-512.png

Features in this update:
- Automatic local chat persistence using IndexedDB
- Multiple conversations, new chat, select chat, delete chat
- Personal memory list with add and delete
- Export all chats and memories to a JSON backup
- Restore a MANTRA JSON backup (replaces existing local records after confirmation)
- PWA cache version bumped to v3 so the new app shell is fetched

IMPORTANT DATA NOTICE:
Chats and memories are stored only in this browser's local IndexedDB on this device. They are not uploaded to GitHub or the MANTRA server. Clearing site data/storage or uninstalling the PWA may erase them. Export a JSON backup regularly. Browser cache-only clearing normally does not remove IndexedDB, but browser settings sometimes combine cache and site-data clearing.

Deploy:
Upload/replace these four files at the repository root. Do not delete the api folder. GitHub Pages serves the frontend; Vercel continues to serve /api/chat.

Security note:
The JSON backup contains conversation text and memory in readable form. Store it privately; do not share it publicly.
