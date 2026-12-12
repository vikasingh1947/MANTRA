"use strict";
const assert = require("node:assert/strict");
const { chromium } = require("playwright");
const { spawn } = require("node:child_process");

(async () => {
  const server = spawn("python3", ["-m", "http.server", "4173", "--bind", "127.0.0.1"], { stdio: "ignore" });
  let browser;
  try {
    await new Promise((resolve, reject) => {
      const started = Date.now();
      const poll = setInterval(async () => {
        try {
          const response = await fetch("http://127.0.0.1:4173/");
          if (response.ok) { clearInterval(poll); resolve(); }
        } catch {}
        if (Date.now() - started > 10000) { clearInterval(poll); reject(new Error("Local test server did not start.")); }
      }, 100);
    });
    browser = await chromium.launch({ headless: true });
    const context = await browser.newContext({ serviceWorkers: "block" });
    const page = await context.newPage();
    // The security gate must not depend on Google sign-in or any third-party network.
    await page.route("https://**/*", route => route.abort());
    const pageErrors = [];
    page.on("pageerror", error => pageErrors.push(error.message));
    page.on("console", message => { if (message.type() === "error") pageErrors.push("console: " + message.text()); });
    const response = await page.goto("http://127.0.0.1:4173/", { waitUntil: "commit", timeout: 10000 });
    assert.equal(response.status(), 200, "MANTRA entry page loads");
    try {
      await page.locator("#ml-content input#ml-pin").waitFor({ state: "visible", timeout: 10000 });
    } catch (error) {
      const diagnostic = await page.evaluate(() => ({ url: location.href, readyState: document.readyState, startup: window.__MANTRA_STARTUP_DIAGNOSTIC, scripts: window.__MANTRA_SCRIPT_STATUS, lock: !!document.querySelector("#mantra-lock"), lockText: document.querySelector("#mantra-lock")?.innerText, fallback: document.querySelector("#mantra-startup-detail")?.innerText, loadedScripts: [...document.scripts].map(s => s.src).filter(Boolean) }));
      throw new Error("PIN screen did not appear. Browser diagnostics: " + JSON.stringify({diagnostic,pageErrors}) + ". " + error.message);
    }
    assert.equal(await page.locator("#ml-content h3").textContent(), "Set your 4-digit PIN");
    assert.equal(await page.locator("#mantra-startup-fallback").isVisible(), false, "startup watchdog must not cover a ready PIN screen");
    assert.equal(await page.locator(".app-shell").evaluate(el => getComputedStyle(el).visibility), "hidden", "workspace remains hidden until vault unlock");
    assert.deepEqual(pageErrors, [], "no uncaught browser JavaScript errors during security startup");
    console.log("PASS: real Chromium loads MANTRA, initializes IndexedDB security, displays first-run PIN setup, hides watchdog, and keeps workspace gated.");
    await context.close();
  } finally {
    if (browser) await browser.close();
    server.kill();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
