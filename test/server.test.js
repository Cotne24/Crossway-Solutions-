const test = require("node:test");
const assert = require("node:assert/strict");
const { randomBytes } = require("node:crypto");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { createServer } = require("../server");

const adminKey = randomBytes(32).toString("hex");
const request = {
  pickup: "Poti",
  delivery: "Istanbul",
  contact: "customer@example.org",
  timing: "",
  lang: "ka",
  mode: "ftl",
  cargo: "Sample cargo",
  requestId: randomBytes(16).toString("hex"),
};

async function start(t, options = {}) {
  const server = createServer({ filename: ":memory:", adminKey, ...options });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const base = "http://127.0.0.1:" + server.address().port;
  const get = (url) => fetch(base + url);
  const post = (url, body, cookie = "") =>
    fetch(base + "/api/" + url, {
      method: "POST",
      headers: {
        "X-Crossway": "1",
        "Content-Type": "application/json",
        cookie,
      },
      body: JSON.stringify(body),
    });
  function close() {
    if (!server.listening) return;
    return new Promise((resolve) => server.close(resolve));
  }
  t.after(close);
  return { get, post, close };
}

test("request → staff pricing → shipment updates → staff history", async (t) => {
  const { post } = await start(t);
  const result = await post("quotes", request);
  assert.equal(result.status, 201);
  const { ref } = await result.json();
  assert.match(ref, /^CW-[A-F0-9]{24}$/);
  const login = await post("login", { key: adminKey });
  const cookie = login.headers.get("set-cookie").split(";")[0];
  const [row] = await (await post("requests", {}, cookie)).json();
  assert.equal(row.details.contact, request.contact);
  const quote = {
    ref,
    status: "quoted",
    version: 1,
    amount: "750.50",
    currency: "EUR",
    note: "Port to port",
  };
  assert.equal((await post("update", quote, cookie)).status, 200);
  assert.equal((await post("update", quote, cookie)).status, 409);
  assert.equal(
    (
      await post(
        "update",
        { ...quote, version: 2, status: "transit", note: "On the road" },
        cookie,
      )
    ).status,
    200,
  );
  assert.equal((await post("track", { ref })).status, 401);
  const result2 = await post("track", { ref: ref.toLowerCase() }, cookie);
  const tracked = await result2.json();
  assert.equal(tracked.amount, "750.50");
  assert.deepEqual(
    tracked.events.map((item) => item.status),
    ["transit", "quoted", "received"],
  );
  for (const value of [
    request.contact,
    request.pickup,
    request.cargo,
    request.requestId,
  ]) {
    assert.ok(!JSON.stringify(tracked).includes(value));
  }
  assert.equal((await post("logout", {}, cookie)).status, 200);
  assert.equal((await post("requests", {}, cookie)).status, 401);
});

test("contact validation, required fields, staff access and no private file serving", async (t) => {
  const { post, get } = await start(t);
  for (const change of [
    { cargo: " " },
    { contact: "none" },
    { mode: "unknown" },
    { timing: "2028-02-30" },
    { timing: "invalid" },
    { delivery: "x".repeat(141) },
  ]) {
    assert.equal((await post("quotes", { ...request, ...change })).status, 400);
  }
  assert.equal((await post("requests", {})).status, 401);
  assert.equal((await post("update", {})).status, 401);
  for (const file of [
    "/data/freight.sqlite",
    "/server.js",
    "/.env",
    "/test/server.test.js",
  ]) {
    assert.equal((await get(file)).status, 404);
  }
  assert.equal((await get("/admin")).headers.get("x-robots-tag"), "noindex");
  assert.equal((await get("/")).headers.get("x-robots-tag"), "noindex");
});

test("duplicate retries return the same code after a restart", async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "crossway-test-"));
  const filename = path.join(dir, "test.sqlite");
  const first = await start(t, { filename });
  const saved = await (await first.post("quotes", request)).json();
  await first.close();
  const second = await start(t, { filename });
  assert.deepEqual(await (await second.post("quotes", request)).json(), saved);
  assert.equal(
    (await second.post("quotes", { ...request, cargo: "Different" })).status,
    409,
  );
  await second.close();
  fs.rmSync(dir, { recursive: true });
});

test("localized HTML, public SEO links, working map and valid metadata", async (t) => {
  const origin = "https://example.org";
  const { get } = await start(t, { origin });
  const sitemap = await (await get("/sitemap.xml")).text();
  assert.equal((sitemap.match(/<loc>/g) || []).length, 3);
  for (const lang of ["ka", "en", "ru"]) {
    const res = await get("/?lang=" + lang);
    const html = await res.text();
    assert.equal(res.headers.has("x-robots-tag"), false);
    assert.ok(html.includes('<html lang="' + lang + '">'));
    assert.ok(html.includes('rel="canonical" href="' + origin + "/"));
    assert.ok(!html.includes("undefined"));
    assert.doesNotMatch(html, /(?:id="|href="#)(?:about|cargo|faq)"/);
    for (const id of ["coverage", "how-we-work", "routes", "shipment", "contact"]) {
      assert.ok(html.includes('id="' + id + '"'));
      assert.ok(html.includes('href="#' + id + '"'));
    }
    assert.equal((html.match(/type="submit"/g) || []).length, 1);
    assert.ok(!html.includes("data-track"));
    const org = JSON.parse(
      html.match(/application\/ld\+json">(.+?)<\/script>/)[1],
    );
    assert.equal(org.contactPoint.length, 2);
  }
  assert.ok(
    (await (await get("/assets/coverage-map.json")).json()).countries.GE,
  );
});


test("each freight type accepts a pickup date and stores it unchanged", async (t) => {
  const { post } = await start(t);
  for (const mode of ["ftl", "fcl", "lcl"]) {
    const res = await post("quotes", {
      ...request, mode, timing: "2030-05-20",
      requestId: randomBytes(16).toString("hex"),
    });
    assert.equal(res.status, 201);
  }
  const login = await post("login", { key: adminKey });
  const cookie = login.headers.get("set-cookie").split(";")[0];
  const rows = await (await post("requests", {}, cookie)).json();
  assert.equal(rows.length, 3);
  assert.ok(rows.every(row => row.details.timing === "2030-05-20"));
});
