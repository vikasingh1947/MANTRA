MANTRA AI — Google Drive private backup update

FILES IN THIS UPDATE
- index.html: adds the Google Identity Services loader and Drive backup controls; keeps the existing MANTRA layout and IDs.
- drive-backup.js: new Google Drive appDataFolder authentication, merge and backup module.
- service-worker.js: cache version v4 and precaches drive-backup.js.
- app.js and styles.css are intentionally NOT replaced. The existing app.js IndexedDB writes are observed by the new module so chat and memory changes schedule backups.

SECURITY
- Uses only the public OAuth Client ID in the browser.
- Does NOT use or contain a Client Secret. Never upload OAuth client_secret JSON to GitHub or Vercel.
- Requests only https://www.googleapis.com/auth/drive.appdata.
- Backup goes into the hidden Drive appDataFolder, not the visible My Drive folder.
- The backup JSON is not end-to-end encrypted by this implementation. Anyone who can access the Google account may be able to access app data through the authorized app.

GOOGLE CLOUD REQUIREMENTS
- Google Drive API enabled.
- OAuth consent screen: External, Testing.
- Your Google account added as a test user.
- Scope https://www.googleapis.com/auth/drive.appdata saved in Data Access.
- OAuth client type: Web application.
- Authorized JavaScript origin: https://vikasingh1947.github.io

INSTALLATION
In the repository root, replace ONLY index.html and service-worker.js, and add drive-backup.js. Leave app.js, styles.css, api/, manifest.webmanifest, and icon files unchanged. Do NOT upload any OAuth JSON file.

FIRST CONNECTION
1. Open MANTRA at https://vikasingh1947.github.io/MANTRA/ and refresh after deployment.
2. Tap Connect Google Drive and approve the appData permission using the test-user Google account.
3. The app checks for an existing MANTRA backup. If found, it merges records by ID into local IndexedDB without clearing local data, then uploads the merged snapshot. If no cloud backup exists, it uploads the current local chats and memories.
4. If remote records were merged and do not immediately appear in the current screen, reload MANTRA once after the status reports success.
5. Changes to conversations and memories automatically schedule a backup while the Google access token remains valid. Token is kept in memory only; after expiry or page reload, tap Connect Google Drive again. Use Sync now for a manual sync.

LIMITATIONS / TESTING
- Syntax checks do not prove Google OAuth or Drive upload works. A live test on the deployed GitHub Pages origin is still required.
- This implementation uses the browser OAuth token flow and does not store tokens or client secrets.
- If the app is in Testing mode, only listed test users can connect; Google may require reconnecting after token expiry.
- Backups are snapshots. If a record was deleted on one device before that device synced, an older cloud copy may reappear during merge from another device.
