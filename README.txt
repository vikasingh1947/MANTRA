MANTRA AI — Phase 3 Security Update

Files in this package:
- index.html (adds security.css and security.js; preserves Drive backup/restore and app.js)
- security.js (4-digit PIN setup, PIN on each reopen, recovery key, lockout after 5 incorrect PIN attempts)
- security.css (lock-screen styling)
- service-worker.js (cache version v6; precaches the security files)

INSTALL
1. Open your GitHub repository: vikasingh1947/MANTRA.
2. Upload and replace index.html and service-worker.js.
3. Upload security.js and security.css as new files in the repository root.
4. Commit all four files together, then open the Pages app and refresh once.
5. Create your PIN and save the displayed Recovery Key somewhere safe. The key is shown only during setup and after recovery.

IMPORTANT
- Existing app.js, chats, memories, Drive backup and Drive restore files are not changed by this package.
- The PIN/recovery verifier is stored in a separate local IndexedDB database on this browser/device. It is not synced to Google Drive. Each browser/device sets its own PIN.
- This is an app access gate, not encryption of the chat database. It does not protect against someone with developer-tools/device-level access. Full at-rest encryption and Android Keystore require a later dedicated implementation.
- Do not clear MANTRA site storage or uninstall the PWA as a way to test this update. That can remove local chat data and the local security record.
- Keep the Recovery Key private. Anyone with it can reset the PIN.
