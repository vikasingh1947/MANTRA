MANTRA AI — Google Drive Restore update

Upload/replace these files in the GitHub repository root:
1. index.html
2. service-worker.js
3. Add new file drive-restore.js

Keep app.js, drive-backup.js, styles.css and manifest.webmanifest unchanged.

This adds a dedicated Restore from Google Drive button. It searches the appDataFolder for MANTRA-private-backup.json and merges the backup into local IndexedDB. Existing local chats and memories are preserved; for matching chat IDs, the newer updatedAt copy wins. It reloads MANTRA after restore.

After upload, close MANTRA completely and reopen the website/PWA. Do not clear browser/site storage during the test. The ↓ and ↑ buttons remain local JSON export/import; use the new named Restore button for Drive.
