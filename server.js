"use strict";
const http = require("node:http");
const { DatabaseSync } = require("node:sqlite");
const { randomBytes, timingSafeEqual, createHash } = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const { homePage, sitemap } = require("./seo");

const states = [
  "received",
  "quoted",
  "booked",
  "pickedUp",
  "transit",
  "delivered",
  "cancelled",
];
const modes = ["ftl", "fcl", "lcl"];
const currencies = ["GEL", "USD", "EUR"];
const types = {
  ".js": "text/javascript; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".css": "text/css",
  ".woff2": "font/woff2",
  ".png": "image/png",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
  ".json": "application/json",
};
const files = new Set([
  "theme.js",
  "styles.css",
  "portal.css",
  "translations.js",
  "locales.js",
  "header.js",
  "main.js",
  "coverage-map.js",
  "portal.js",
  "admin.html",
  "admin.css",
  "admin.js",
]);

function check(ok, status = 400) {
  if (!ok) throw Object.assign(new Error("Request rejected"), { status });
}

function field(value, max, required = true) {
  check(
    typeof value === "string" &&
      value.length <= max &&
      (!required || value.trim()),
  );
  return value.trim();
}

function validateQuote(body) {
  const timing = field(body.timing, 10, false);
  if (timing) {
    const day = new Date(timing);
    check(
      /^\d{4}-\d{2}-\d{2}$/.test(timing) &&
      Number.isFinite(day.getTime()) &&
      day.toISOString().slice(0, 10) === timing
    );
  }
  const contact = field(body.contact, 160);
  check(
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact) ||
      (/^\+?[0-9 ()-]+$/.test(contact) &&
        /^\d{7,15}$/.test(contact.replace(/\D/g, ""))),
  );
  check(modes.includes(body.mode) && ["ka", "en", "ru"].includes(body.lang));
  check(/^[0-9a-f]{32}$/.test(field(body.requestId, 32)));
  return {
    pickup: field(body.pickup, 140),
    delivery: field(body.delivery, 140),
    cargo: field(body.cargo, 1500),
    timing,
    contact,
    mode: body.mode,
    lang: body.lang,
  };
}

function database(filename) {
  const db = new DatabaseSync(filename);
  db.exec(`
    PRAGMA journal_mode=WAL;
    PRAGMA busy_timeout=3000;
    CREATE TABLE IF NOT EXISTS requests(
      ref TEXT PRIMARY KEY, requestId TEXT UNIQUE NOT NULL,
      details TEXT NOT NULL, status TEXT NOT NULL, amount TEXT, currency TEXT,
      updated TEXT NOT NULL, version INTEGER DEFAULT 1
    );
    CREATE TABLE IF NOT EXISTS events(
      id INTEGER PRIMARY KEY, ref TEXT NOT NULL REFERENCES requests(ref),
      status TEXT NOT NULL, note TEXT, at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS timeline ON events(ref,id);
  `);
  function transaction(work) {
    db.exec("BEGIN IMMEDIATE");
    try {
      const result = work();
      db.exec("COMMIT");
      return result;
    } catch (err) {
      db.exec("ROLLBACK");
      throw err;
    }
  }
  const log = db.prepare(
    "INSERT INTO events(ref,status,note,at) VALUES (?,?,?,?)",
  );
  const history = db.prepare(
    "SELECT status,note,at FROM events WHERE ref=? ORDER BY id DESC",
  );
  const find = db.prepare(
    "SELECT ref,status,amount,currency,version FROM requests WHERE ref=?",
  );
  return {
    create(body) {
      const details = JSON.stringify(validateQuote(body));
      return transaction(() => {
        const old = db
          .prepare("SELECT ref,details FROM requests WHERE requestId=?")
          .get(body.requestId);
        if (old) {
          check(old.details === details, 409);
          return { ref: old.ref };
        }
        const ref = "CW-" + randomBytes(12).toString("hex").toUpperCase();
        const at = new Date().toISOString();
        db.prepare(
          "INSERT INTO requests(ref,requestId,details,status,updated) VALUES (?,?,?,'received',?)",
        ).run(ref, body.requestId, details, at);
        log.run(ref, "received", "", at);
        return { ref };
      });
    },
    track(ref) {
      const row = find.get(field(ref, 40).toUpperCase());
      check(row, 404);
      return { ...row, events: history.all(row.ref) };
    },
    list() {
      return db
        .prepare(
          "SELECT ref,status,amount,currency,updated,version,details FROM requests ORDER BY updated DESC, rowid DESC",
        )
        .all()
        .map((row) => ({ ...row, details: JSON.parse(row.details) }));
    },
    update({ ref, version, status, amount, currency, note }) {
      check(states.includes(status) && currencies.includes(currency));
      amount = field(amount, 13, false);
      note = field(note, 300, false);
      check(
        !amount ||
          (/^\d{1,10}(\.\d{1,2})?$/.test(amount) && Number(amount) > 0),
      );
      check(status !== "quoted" || amount);
      return transaction(() => {
        const row = find.get(field(ref, 40));
        check(row, 404);
        check(row.version === version, 409);
        const at = new Date().toISOString();
        db.prepare(
          "UPDATE requests SET status=?,amount=?,currency=?,updated=?,version=version+1 WHERE ref=?",
        ).run(status, amount || null, amount ? currency : null, at, ref);
        log.run(ref, status, note, at);
        return { saved: true };
      });
    },
    close() {
      db.close();
    },
  };
}

async function readJson(req) {
  check(req.headers["content-type"]?.split(";")[0] === "application/json", 415);
  check(
    req.headers["x-crossway"] === "1" &&
      !["cross-site", "same-site"].includes(req.headers["sec-fetch-site"]),
    403,
  );
  let size = 0;
  const chunks = [];
  for await (const chunk of req) {
    size += chunk.length;
    check(size <= 16384, 413);
    chunks.push(chunk);
  }
  let body;
  try {
    body = JSON.parse(Buffer.concat(chunks).toString());
  } catch {
    check(false);
  }
  check(body && typeof body === "object" && !Array.isArray(body));
  return body;
}

function createServer({ filename, adminKey, origin = "" }) {
  if (
    !adminKey ||
    adminKey.trim() !== adminKey ||
    adminKey.length < 24 ||
    adminKey.length > 512
  )
    throw new Error(
      "Set ADMIN_KEY to a random secret of at least 24 characters.",
    );
  if (
    origin &&
    (new URL(origin).origin !== origin || !origin.startsWith("https://"))
  ) {
    throw new Error(
      "PUBLIC_ORIGIN must be an HTTPS origin without a trailing slash.",
    );
  }
  const db = database(filename);
  const sessions = new Map();
  const counters = new Map();
  const hash = (value) => createHash("sha256").update(value).digest();
  const keyHash = hash(adminKey);
  const cookie =
    "Path=/api/; HttpOnly; SameSite=Strict" + (origin ? "; Secure" : "");
  const clean = setInterval(() => {
    for (const [id, expiry] of sessions)
      if (expiry <= Date.now()) sessions.delete(id);
    for (const [id, limit] of counters)
      if (limit.until <= Date.now()) counters.delete(id);
  }, 60000).unref();
  function limit(req, action, max) {
    const key = action + ":" + req.socket.remoteAddress;
    let group = counters.get(key);
    if (!group || group.until <= Date.now()) {
      group = { count: 0, until: Date.now() + 60000 };
      counters.set(key, group);
    }
    check(++group.count <= max, 429);
  }
  const server = http.createServer(async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "no-referrer");
    res.setHeader(
      "Content-Security-Policy",
      "default-src 'self'; frame-ancestors 'none'; base-uri 'none'; object-src 'none'; style-src 'self' 'unsafe-inline'; form-action 'self'",
    );
    function send(status, content, type = "application/json") {
      res.writeHead(status, { "Content-Type": type });
      res.end(
        type === "application/json" &&
          typeof content !== "string" &&
          !Buffer.isBuffer(content)
          ? JSON.stringify(content)
          : content,
      );
    }
    try {
      const url = new URL(req.url, "http://localhost");
      const route = url.pathname;
      if (route.startsWith("/api/") || route.startsWith("/admin") || !origin)
        res.setHeader("X-Robots-Tag", "noindex");
      if (route.startsWith("/api/")) {
        if (route === "/api/health" && req.method === "GET")
          return send(200, { ready: true });
        check(req.method === "POST", 405);
        if (origin && req.headers.origin)
          check(req.headers.origin === origin, 403);
        const body = await readJson(req);
        if (route === "/api/quotes") {
          limit(req, "quote", 15);
          return send(201, db.create(body));
        }
        if (route === "/api/login") {
          limit(req, "login", 8);
          check(timingSafeEqual(hash(field(body.key, 512)), keyHash), 401);
          const token = randomBytes(32).toString("hex");
          sessions.set(token, Date.now() + 8 * 3600000);
          res.setHeader(
            "Set-Cookie",
            "cw_session=" + token + "; Max-Age=28800; " + cookie,
          );
          return send(200, { ok: true });
        }
        const token = req.headers.cookie?.match(
          /(?:^|; *)cw_session=([0-9a-f]{64})(?:;|$)/,
        )?.[1];
        check(sessions.get(token) > Date.now(), 401);
        if (route === "/api/track") {
          limit(req, "track", 90);
          return send(200, db.track(body.ref));
        }
        if (route === "/api/logout") {
          sessions.delete(token);
          res.setHeader("Set-Cookie", "cw_session=; Max-Age=0; " + cookie);
          return send(200, { ok: true });
        }
        if (route === "/api/requests") return send(200, db.list());
        if (route === "/api/update") return send(200, db.update(body));
        check(false, 404);
      }
      check(["GET", "HEAD"].includes(req.method), 405);
      if (route === "/" || route === "/index.html") {
        return send(
          200,
          homePage(url.searchParams.get("lang"), origin),
          types[".html"],
        );
      }
      if (route === "/robots.txt")
        return send(
          200,
          origin
            ? "User-agent: *\nDisallow: /admin\nDisallow: /api/\nSitemap: " +
                origin +
                "/sitemap.xml\n"
            : "User-agent: *\nDisallow: /\n",
          "text/plain",
        );
      if (route === "/sitemap.xml" && origin)
        return send(200, sitemap(origin), "application/xml");
      const name = route === "/admin" ? "admin.html" : route.slice(1);
      const type = types[path.extname(name)];
      check(
        type &&
          (files.has(name) ||
            /^assets\/(coverage-flags\/)?[\w-]+\.(png|webp|svg|woff2|json)$/.test(
              name,
            )),
        404,
      );
      const file = path.join(__dirname, name);
      check(fs.existsSync(file), 404);
      if (name.startsWith("assets/"))
        res.setHeader("Cache-Control", "public,max-age=86400");
      send(200, fs.readFileSync(file), type);
    } catch (error) {
      if (!error.status) console.error(error.code || error.name);
      send(error.status || 500, { error: true });
    }
  });
  server.on("close", () => {
    clearInterval(clean);
    db.close();
  });
  return server;
}

if (require.main === module) {
  process.umask(0o077);
  const dir = process.env.DATA_DIR || path.join(__dirname, "data");
  fs.mkdirSync(dir, { recursive: true });
  const origin = process.env.PUBLIC_ORIGIN || "";
  const host = process.env.HOST || "127.0.0.1";
  if (!origin && host !== "127.0.0.1")
    throw new Error("Configure PUBLIC_ORIGIN before exposing the server.");
  createServer({
    filename: path.join(dir, "freight.sqlite"),
    adminKey: process.env.ADMIN_KEY,
    origin,
  }).listen(Number(process.env.PORT || 3000), host, () =>
    console.log("Crossway ready"),
  );
}
module.exports = { createServer };
