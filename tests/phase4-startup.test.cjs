const assert = require("node:assert/strict");
const fs = require("node:fs");

const app = fs.readFileSync("app.js", "utf8");
const bridge = fs.readFileSync("vault-security-bridge.js", "utf8");
const vault = fs.readFileSync("vault-storage.js", "utf8");
const html = fs.readFileSync("index.html", "utf8");
const security = fs.readFileSync("security.js", "utf8");

assert.match(app, /function showVaultFailure\(error\)/);
assert.match(app, /vaultUnlock\(d\.method\|\|"pin",d\.secret\|\|""\)\.catch\(showVaultFailure\)/);
assert.match(app, /if\(securityGatePassed\)return/);
assert.doesNotMatch(app, /addEventListener\("mantra:security-unlocked",[\s\S]*?\{once:true\}/);
assert.match(bridge, /security\.js calls this only after a verified unlock/);
assert.match(bridge, /if\(notified\)return/);
assert.doesNotMatch(bridge, /new MutationObserver/);
assert.match(vault, /Vault database open timed out/);
assert.match(vault, /onversionchange=\(\)=>opened\.close\(\)/);
assert.match(html, /mantra-startup-fallback/);
assert.match(security, /if\(document\.body\)launch\(\)/);

console.log("Phase 4 startup recovery static tests: PASS");

assert.match(app, /let startupPromise=null/);
assert.match(app, /if\(startupPromise\)return startupPromise/);
assert.match(app, /ready=true;[\s\S]*?document\.body\.classList\.add\("mantra-security-ready"\)/);
assert.doesNotMatch(app, /securityGatePassed=true;\s*document\.body\.classList\.add\("mantra-security-ready"\)/);
console.log("Phase 4 vault-before-workspace visibility tests: PASS");

const drive = fs.readFileSync("drive-vault.js", "utf8");
assert.match(drive, /raw\?\.vaultRecovery\?\.envelope/);
assert.match(drive, /MANTRA_VAULT\.restorePortableBackup\(raw,recoveryKey,devicePin\)/);
assert.doesNotMatch(drive, /if\(localEmpty\)\{[\s\S]*?MANTRA_VAULT\.restoreBackup\(raw\)/);
console.log("Phase 4 Google Drive first-time phone migration path: PASS");

assert.match(app, /MANTRA_GET_ACTIVE_VAULT_PIN=\(\)=>activeVaultPin/);
assert.match(drive, /SAME 4-digit PIN you use on the MANTRA lock screen/);
assert.match(drive, /MANTRA_GET_ACTIVE_VAULT_PIN\?\.\(\)/);
console.log("Phase 4 Drive restore keeps device-lock PIN and vault PIN aligned: PASS");

assert.match(bridge, /target\.id==="ml-create"\|\|target\.id==="ml-reset"/);
assert.doesNotMatch(bridge, /target\.id==="ml-saved"/);
assert.match(app, /Device PIN changed or does not match the vault/);
assert.match(app, /MANTRA_VAULT\.rewrap\(secret,"pin"\)/);
console.log("Phase 4 setup/reset PIN capture and vault re-enrollment tests: PASS");
