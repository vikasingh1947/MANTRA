# MANTRA AI — Phase 4 encrypted vault integration candidate

**This is a reviewed integration candidate, not yet a production-approved release.** It replaces the plaintext app data paths with encrypted IndexedDB records and encrypted v2 file/Drive backups. The current live site is not changed by this package.

## Files to copy into the repository root

Replace these existing files:
- `index.html`
- `app.js`
- `service-worker.js`

Add these new files:
- `crypto-core.js`
- `vault-storage.js`
- `vault-security-bridge.js`
- `drive-vault.js`

Keep the existing `security.js`, `security.css`, `styles.css`, `manifest.webmanifest`, and `icon-512.png`. The security bridge hooks the existing PIN/pattern screen; it does not change the existing credential database.

## Security and migration behavior

- AES-256-GCM encrypts each chat and memory record with a fresh random 96-bit IV and store/id-bound additional authenticated data.
- A random 256-bit data-encryption key (DEK) is wrapped independently by PIN, a newly generated Vault Recovery Key, and (if the user first unlocks using an enrolled pattern) the pattern.
- PBKDF2-HMAC-SHA256 uses 310,000 iterations for each wrapping envelope.
- Existing plaintext `conversations` and `memories` are copied into `vaultRecords`, then every staged record is decrypted and verified before activation continues.
- The app requires the user to save the new Vault Recovery Key and download an encrypted v2 backup before clearing legacy plaintext stores.
- Old `formatVersion: 1` JSON backups are not imported automatically. The old Google Drive v1 backup filename is not read, overwritten, or deleted.
- Google Drive uses a separate `MANTRA-private-backup-v2.json` file and stores encrypted v2 data only.
- Same-device encrypted v2 restore uses the existing vault key. Portable cross-device migration is supported by fresh exports containing a `vaultRecovery` envelope; it re-wraps the data key using the new device's PIN and the old Vault Recovery Key.
- Pattern unlock is supported as a vault envelope once it is enrolled through a successful pattern unlock plus PIN verification. PIN and Vault Recovery Key remain the fallback paths.

## Moving MANTRA to a new phone (portable v2 backup)

1. On the old phone, open MANTRA, unlock the vault, and choose **Export encrypted backup**. Use a fresh export made after the portable-backup update; it must contain a `vaultRecovery` envelope.
2. Keep the exported JSON file and the Vault Recovery Key separately. Never share either with anyone.
3. On the new phone, open the same MANTRA deployment and create/unlock its device PIN.
4. During first vault setup, choose **Restore encrypted backup from old phone**, select the fresh JSON file, and enter the old phone's Vault Recovery Key. MANTRA re-wraps the same data-encryption key with the new phone's 4-digit PIN, then restores chats and memories. If a vault is already set up, use **Import encrypted backup** instead.
5. Confirm the expected chats and memories are present on the new phone before clearing or resetting the old phone.

**Important:** Older v2 exports created before the `vaultRecovery` field was added cannot be used for first-time migration to a different phone. Keep the old phone intact until the new phone shows the restored data. The recovery envelope is encrypted under the high-entropy Vault Recovery Key; the recovery key itself is not stored in the backup.

## Test

Node.js 18+:

```bash
node tests/crypto-core.test.cjs
node tests/integration-static.test.cjs
```

The static integration tests and crypto tests do not replace a real browser/Android IndexedDB end-to-end test. Do not deploy to `main` until the mobile checklist is completed.

## Required mobile validation before production

1. Open the staging build over HTTPS; verify existing PIN gate.
2. First activation: save Vault Recovery Key, download encrypted backup, confirm, and check chats/memories still appear.
3. Reload, unlock with PIN, then lock/reopen and verify data.
4. Verify pattern unlock (where enrolled), wrong PIN, device-PIN reset followed by Vault Recovery Key re-wrap, and Vault Recovery Key recovery.
5. Add/edit/delete chats and memories; inspect IndexedDB `vaultRecords` and verify no plaintext chat text is present there.
6. Export v2, restore v2 with the same vault key, reject a v1 backup.
7. Connect Google Drive on both an existing vault and a fresh device; verify portable restore with the old Vault Recovery Key and current device PIN. Confirm only `MANTRA-private-backup-v2.json` is created/updated; old v1 file remains untouched.
8. Test offline reload and service-worker cache update.

## Known limitations / safety notes

- Browser/PWA encryption protects data at rest in the app's IndexedDB; it does not protect against a compromised browser, malicious same-origin script, rooted device, or an unlocked session inspected by hostile code.
- PIN-only wrapping is constrained by PIN entropy; keep the high-entropy Vault Recovery Key safe and offline.
- The device-lock Recovery Key and Vault Recovery Key are separate credentials. If the device PIN changes, MANTRA asks for the Vault Recovery Key, unlocks the existing data key, and re-wraps it with the new device PIN. Do not lose the Vault Recovery Key.
- Native Android Keystore/APK encryption is outside Phase 4 PWA scope.
- Do not upload the ZIP itself as an app file. Extract it and copy the listed files into the repository root on a staging branch first.
