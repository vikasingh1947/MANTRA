const assert = require("node:assert/strict");
const fs = require("node:fs");

const app = fs.readFileSync("app.js", "utf8");
const bridge = fs.readFileSync("vault-security-bridge.js", "utf8");
const vault = fs.readFileSync("vault-storage.js", "utf8");
const html = fs.readFileSync("index.html", "utf8");

assert.match(app, /function showVaultFailure\(error\)/);
assert.match(app, /vaultUnlock\(d\.method\|\|"pin",d\.secret\|\|""\)\.catch\(showVaultFailure\)/);
assert.match(app, /if\(securityGatePassed\)return/);
assert.doesNotMatch(app, /addEventListener\("mantra:security-unlocked",[\s\S]*?\{once:true\}/);
assert.match(bridge, /security\.js is the single source of successful-unlock notifications/);
assert.match(bridge, /if\(notified\)return/);
assert.doesNotMatch(bridge, /new MutationObserver/);
assert.match(vault, /Vault database open timed out/);
assert.match(vault, /onversionchange=\(\)=>opened\.close\(\)/);
assert.match(html, /mantra-startup-fallback/);

console.log("Phase 4 startup recovery static tests: PASS");
