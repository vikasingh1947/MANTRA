MANTRA AI - PIN + Pattern Lock update

This update adds optional 3x3 pattern unlock alongside the existing 4-digit PIN.
Existing Recovery Key and 5-attempt lockout are retained. Pattern is stored as a salted PBKDF2 verifier in the separate mantra-security-v1 IndexedDB database. It does NOT encrypt chat data.

IMPORTANT: Back up your MANTRA chats before updating. Do not clear browser/site data.

GitHub repository: vikasingh1947/MANTRA
Upload these 3 files to the repository root:
1) Replace security.js
2) Add security.css
3) Replace service-worker.js

No changes are needed to index.html: the current version already loads security.css and security.js.
After committing, open the PWA/site, refresh once, then close and reopen it. The login screen will show PIN and Pattern. Select "Set up Pattern" and verify your current PIN; draw and confirm a pattern with at least 4 dots.

Keep your current Recovery Key safe. Pattern is an additional unlock option; Recovery Key continues to reset the PIN and produces a fresh Recovery Key. Re-set a new pattern after PIN recovery if desired.

Technical note: This is a PWA access lock, not database encryption or Android Keystore. Do not forget both the PIN and Recovery Key. Avoid clearing site data.
