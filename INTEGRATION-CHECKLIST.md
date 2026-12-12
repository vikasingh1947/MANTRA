# Phase 4 integration checklist

- [x] AES-256-GCM record encryption and independent PIN / Recovery / optional Pattern envelopes.
- [x] Versioned IndexedDB vault stores; legacy stores retained until encrypted backup confirmation.
- [x] Staged migration with decrypt verification and record-count validation.
- [x] App chat and memory CRUD routed through encrypted vault API.
- [x] Encrypted v2 local export and same-vault-key restore; v1 import rejected.
- [x] Google Drive backup uses a separate encrypted v2 filename; old v1 backup is not overwritten.
- [x] Service worker cache version bumped and new scripts included.
- [x] Security bridge connects existing PIN / Pattern gate to vault unlock.
- [x] Google Drive first-device restore uses the existing device-lock PIN for the vault envelope; automated regression assertion passes.
- [ ] Real Android Chrome/PWA end-to-end test on the user's device.
- [ ] Confirm Drive OAuth client ID is authorized for the production origin.
- [ ] Staging deployment and review before merge to `main`.

## Release gate

Do not deploy to the production branch until all unchecked device / origin checks pass.
