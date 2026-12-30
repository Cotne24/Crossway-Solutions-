# Crossway Solutions

A Georgian, English and Russian freight site with a shared staff inbox. Run the site and API together on **Node.js 24 LTS** with a persistent local disk. It uses the Node SQLite module and has no runtime packages to install.

## Local use

Run these commands in the project directory in Bash.

```sh
npm test
export ADMIN_KEY="$(node -p "require('node:crypto').randomBytes(32).toString('hex')")"
npm start
```

Visit [the homepage](http://127.0.0.1:3000/) or [the staff desk](http://127.0.0.1:3000/admin). The admin key is the value of ADMIN_KEY in the launching shell. Save it privately in a password manager before starting the server, or supply your own randomly generated secret through your environment. A newly generated admin key replaces the old key on restart. Never commit or send it to customers.

The default database lives under `data/`. For tests and demos set DATA_DIR to a separate, private directory. Tests use temporary data. Restarting preserves requests and clears logged-in sessions.

## Customer and staff workflow

1. Customers submit a freight request and receive a reference for follow-up.
2. Sign in at **/admin**, refresh the desk and search by reference, route, contact or cargo. Enter the agreed price and currency and save the status.
3. Staff can keep a shipment history. Customer tracking is paused. Contact customers directly with quotes and shipment updates.
4. WhatsApp opens a draft addressed to the chosen number, +995 596 101 024 or +995 555 308 060. The user sends it in WhatsApp. WhatsApp chats do not create dashboard records.

## Deployment

- **Static hosting alone, including GitHub Pages, cannot run this API.** Keep the site and API on the same origin at the domain root. On a static copy only, phone and WhatsApp links remain available and online requests are disabled.
- Set PUBLIC_ORIGIN to the verified HTTPS origin with no trailing slash, e.g. `https://freight.example.org`. Point a TLS reverse proxy at the Node process, forwarding the original Origin header and all paths. Restrict direct access to the upstream. Public mode uses Secure staff cookies, canonical and alternate URLs, structured data, a sitemap at /sitemap.xml and an indexable robots.txt. Local mode is noindex.
- Set ADMIN_KEY in the host secret store to a long random secret (24–512 characters). The two founders share one staff role. Staff sessions last eight hours. Sign out on shared devices. Rotate the key and restart to end existing sessions. Use additional access controls at the proxy if individual staff identities are required.
- Run a single process. PORT defaults to 3000 and HOST defaults to 127.0.0.1. Set HOST to 0.0.0.0 only on a private container network with PUBLIC_ORIGIN configured. Set DATA_DIR to a private, persistent writable volume outside the public website. Keep backups using SQLite's online backup facility and test recovery.
- Use the included Dockerfile or start with npm start. The container listens on port 3000 and needs a writable /data volume for the node user plus ADMIN_KEY and PUBLIC_ORIGIN at runtime. A health check can request /api/health.
- Request limits use the direct peer address. A reverse proxy can make the service see a single shared address. Set limits appropriate to expected traffic at the edge and review the in-process caps before launch.
- Before taking real inquiries, confirm the advertised service areas and contact details, set a retention and deletion policy for customer records and backups, publish your privacy notice, and verify the quote and staff workflow on the final HTTPS domain. Keep the database, keys and private logs out of the repository.
