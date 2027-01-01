import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { test } from "node:test";
import { Script } from "node:vm";
import { createTestHarness } from "wrangler";

const configPath = "./wrangler.example.jsonc";
const testToken = "local-smoke-test-only";
const testAdminPassword = "local-admin-smoke-test";
const testWebhookSecret = "local-webhook-smoke-test";

function signTelegramUser(id) {
  const data = new URLSearchParams({
    auth_date: String(Math.floor(Date.now() / 1000)),
    user: JSON.stringify({ id, first_name: "Local" }),
  });
  const key = createHmac("sha256", "WebAppData").update(testToken).digest();
  data.set("hash", createHmac("sha256", key).update(
    [...data].map(([name, value]) => name + "=" + value).sort().join("\n"),
  ).digest("hex"));
  return "tma " + data;
}

function checkPageScripts(html, name) {
  const scripts = [...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)]
    .map((match) => match[1]).filter((script) => script.trim());
  assert.ok(scripts.length >= 1);
  for (const script of scripts) new Script(script, { filename: name });
}

test("migrated Worker serves both interfaces and enforces authentication", async (context) => {
  const server = createTestHarness({
    workers: [{
      configPath,
      vars: { WEBAPP_URL: "http://localhost/app" },
      secrets: { BOT_TOKEN: testToken, ADMIN_PASSWORD: testAdminPassword, WEBHOOK_SECRET: testWebhookSecret },
    }],
  });
  context.after(() => server.close());
  await server.listen();
  const worker = server.getWorker();
  await worker.applyD1Migrations("DB");

  const health = await worker.fetch("/");
  assert.equal(health.status, 200);
  assert.match(await health.text(), /AnderX vpn-bot/);

  const app = await worker.fetch("/app");
  assert.equal(app.headers.get("X-AnderX-Version"), "4.0.0");
  assert.match(app.headers.get("Content-Security-Policy"), /frame-ancestors https:\/\/web\.telegram\.org/);
  const appHtml = await app.text();
  assert.match(appHtml, /const API = location\.origin;/);
  assert.match(appHtml, /telegram-web-app\.js/);
  assert.match(appHtml, /function adminMiniLoad/);
  assert.match(appHtml, /repTile/);
  assert.match(appHtml, /delete-all/);
  checkPageScripts(appHtml, "miniapp.html");

  const admin = await worker.fetch("/admin");
  assert.match(admin.headers.get("Content-Security-Policy"), /frame-ancestors 'none'/);
  checkPageScripts(await admin.text(), "admin.html");

  const catalog = await worker.fetch("/api/catalog");
  assert.equal(catalog.status, 200);
  const { categories, plans } = await catalog.json();
  assert.equal(categories.length, 2);
  assert.deepEqual(plans, []);

  const menuoff = await worker.fetch("/api/menuoff");
  assert.equal(menuoff.status, 200);
  assert.equal((await menuoff.json()).ok, true);
  assert.equal((await worker.fetch("/api/service/delete-all", { method: "POST", body: "{}" })).status, 401);
  assert.equal((await worker.fetch("/api/rep")).status, 401);
  assert.equal((await worker.fetch("/internal/bc-continue", { method: "POST", body: "{}" })).status, 404);
  for (const route of ["/api/wallet", "/admin/api/settings", "/admin/api/reps"]) {
    const rejected = await worker.fetch(route);
    assert.equal(rejected.status, 401, route);
  }
  const wallet = await worker.fetch("/api/wallet", {
    headers: { Authorization: signTelegramUser(1) },
  });
  assert.equal(wallet.status, 200);
  assert.equal((await wallet.json()).balance, 0);

  const login = await worker.fetch("/admin/api/login", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ password: testAdminPassword }),
  });
  assert.equal(login.status, 200);
  const { token } = await login.json();
  const settings = await worker.fetch("/admin/api/settings", {
    headers: { Authorization: "Bearer " + token },
  });
  assert.equal(settings.status, 200);
  assert.equal((await settings.json()).settings.support, "");
  const reps = await worker.fetch("/admin/api/reps", { headers: { Authorization: "Bearer " + token } });
  assert.equal(reps.status, 200);
  const repsJson = await reps.json();
  assert.deepEqual(repsJson.pending, []);
  assert.deepEqual(repsJson.reps, []);
  const menuget = await worker.fetch("/admin/api/reps", {
    method: "POST", headers: { Authorization: "Bearer " + token, "content-type": "application/json" },
    body: JSON.stringify({ action: "menuget" }),
  });
  assert.equal(menuget.status, 200);
  const menuJson = await menuget.json();
  assert.equal(menuJson.items.length, 13);
  assert.equal(menuJson.mini.length, 8);

  const webhook = await worker.fetch("/webhook", { method: "POST" });
  assert.equal(webhook.status, 401);
  for (const route of ["/setup", "/setup?key=incorrect"]) {
    assert.equal((await worker.fetch(route)).status, 404);
  }
  const unsupportedSetupMethod = await worker.fetch("/setup", { method: "POST" });
  assert.equal(unsupportedSetupMethod.status, 404);
});

test("the Worker can initialize a blank local database", async (context) => {
  const server = createTestHarness({ workers: [{ configPath }] });
  context.after(() => server.close());
  await server.listen();
  const worker = server.getWorker();
  const catalog = await worker.fetch("/api/catalog");
  assert.equal(catalog.status, 200);
  const { categories, plans } = await catalog.json();
  assert.equal(categories.length, 2);
  assert.deepEqual(plans, []);
  const minute = await worker.scheduled({ cron: "* * * * *" });
  assert.equal(minute.outcome, "ok");
  const result = await worker.scheduled({ cron: "0 * * * *" });
  assert.equal(result.outcome, "ok");
});
