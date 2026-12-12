"use strict";
const assert = require("node:assert/strict");
const { chromium } = require("playwright");
const { spawn } = require("node:child_process");

(async () => {
  const server = spawn("python3", ["-m", "http.server", "4174", "--bind", "127.0.0.1"], { stdio: "ignore" });
  let browser;
  try {
    await new Promise((resolve, reject) => {
      const started = Date.now();
      const poll = setInterval(async () => {
        try {
          const response = await fetch("http://127.0.0.1:4174/tests/phase4-vault-browser.html");
          if (response.ok) { clearInterval(poll); resolve(); }
        } catch {}
        if (Date.now() - started > 10000) { clearInterval(poll); reject(new Error("Local test server did not start.")); }
      }, 100);
    });
    browser = await chromium.launch({ headless: true });
    const context = await browser.newContext({ serviceWorkers: "block" });
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    await page.goto("http://127.0.0.1:4174/tests/phase4-vault-browser.html", { waitUntil: "load", timeout: 15000 });
    await page.waitForFunction(() => document.title === "PASS" || document.title === "FAIL", { timeout: 20000 });
    const report = await page.locator("#out").textContent();
    assert.equal(await page.title(), "PASS", report);
    assert.deepEqual(errors, [], "vault integration test must not produce uncaught browser errors");
    console.log(report);
    await context.close();
  } finally {
    if (browser) await browser.close();
    server.kill();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
