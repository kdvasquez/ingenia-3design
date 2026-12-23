# Deploying Ingenia 3Design

The shop runs as four pieces. All of them have a free plan, and the setup below costs **$0** to start.

| Piece | Service | Region | What it does |
|---|---|---|---|
| Database | **Neon** (Postgres 16) | AWS US East (N. Virginia) | Products, orders, quotes, messages, **and the uploaded receipts and photos** |
| API | **Render** Web Service (Docker, folder `api/`) | Virginia (US East) | FastAPI |
| Website | **Vercel** or **Render Static Site** (folder `web/`) | Global CDN | The built Angular files |
| Email | **Brevo** (HTTPS email API) | — | Alerts to the owner, confirmations to customers |

There are no servers in South America on these services, so everything sits in **US East**, the closest region to Peru. Keep the database and the API in the **same** region, because the API talks to the database many times per page.

## 0. Free now, about $7/month once real customers come

| | Free (stage 1) | Paid API (stage 2) |
|---|---|---|
| API sleeps after ~15 min without visitors | **Yes.** The next visit waits up to about a minute. | No |
| Email | Brevo API (free daily allowance; a "Sent with Brevo" footer) | Brevo, or Gmail SMTP |
| Receipts and photos | Kept (stored in the database) | Kept |
| Database | Neon free: no expiry, small storage limit | Same |

Before sharing the link with real customers, upgrade **only the Render API** to the cheapest paid instance. A customer opening the site from Instagram or WhatsApp on mobile data won't wait a minute for it to wake up.

## 1. Before you start

- The code is on GitHub (`kdvasquez/ingenia-3design`) and CI is green.
- Generate the admin key on your computer and keep it in a password manager. Never put it in code or chat.
  ```bash
  python3 -c "import secrets; print(secrets.token_urlsafe(32))"
  ```
- Have ready: the Yape/Plin holder name exactly as the app shows it, and the bank details for transfers.

## 2. Database: Neon

1. Sign up at **neon.com** (you can use GitHub).
2. Create a project: name `ingenia`, Postgres **16**, region **AWS US East (N. Virginia)**.
3. Copy the **connection string**: `postgresql://user:password@ep-....us-east-1.aws.neon.tech/neondb?sslmode=require`.
   It contains a password. Paste it only into Render's settings.

Nothing else to do here. The API creates the tables and loads the sample products on its first start.

## 3. Email: Brevo

1. Sign up at **brevo.com** (free plan).
2. **Senders, Domains & Dedicated IPs → Senders → Add a sender**, for example `Ingenia 3Design <ingenia3design@gmail.com>`, and confirm the email Brevo sends to that inbox. Brevo only sends from verified senders.
   Once the shop has its own domain, verify the domain in Brevo too and send from something like `pedidos@tudominio.pe`. That reaches inboxes more reliably than a Gmail address.
3. **SMTP & API → API Keys → Generate a new API key**. Copy it; you'll paste it into Render as `BREVO_API_KEY`.

## 4. API: Render

1. Sign up at **render.com** with GitHub and allow access to `ingenia-3design`.
2. **New → Web Service** → pick the repo.
   - Name: `ingenia-api`
   - Language: **Docker**
   - Root Directory: `api`
   - Region: **Virginia (US East)**
   - Instance type: **Free** (stage 1)
   - Advanced → Health Check Path: `/api/config`
3. **Environment variables:**

| Variable | Value | Required |
|---|---|---|
| `DATABASE_URL` | Neon connection string (step 2) | Yes |
| `ADMIN_KEY` | Your admin key (20+ characters) | Yes |
| `SITE_URL` | The website's address, e.g. `https://ingenia-web.vercel.app` (no trailing `/`). Use your best guess now and fix it in step 6. | Yes |
| `TRUSTED_PROXY_HOPS` | `1`. Check it in step 8. | Yes |
| `YAPE_NAME` | Holder name shown for Yape/Plin payments | Recommended |
| `BANK_INFO` | Bank, account, CCI and holder for transfers | Recommended |
| `BREVO_API_KEY` | From step 3 | For email |
| `MAIL_FROM` | The sender you verified in Brevo, e.g. `Ingenia 3Design <ingenia3design@gmail.com>` | For email |
| `OWNER_EMAIL` | Where order, quote and message alerts go | For email |
| `DEPOSIT_PERCENT` | `50` | Optional |
| `UNPAID_ORDER_HOURS` | `48`: orders without a receipt are cancelled after this long and their stock returns | Optional |
| `OWNER_WHATSAPP`, `WHATSAPP_TOKEN`, `WHATSAPP_PHONE_ID`, `WHATSAPP_TEMPLATE` | See docs/GUIA-DUENA.md | Optional |

Don't set `PORT`; Render sets it. No disk is needed, because uploads are stored in the database.

4. **Deploy**. When it's *Live*, open `https://<api-address>/api/config`. You should see `{"deposit_percent":50,"phone":"941 411 955"}`.

**If the deploy fails:** the API refuses to start in production when `SITE_URL` isn't `https://`, `ADMIN_KEY` is short, or the database password is a default one. The log names the exact setting. Database migrations run automatically on every start.

## 5. Website: Vercel (or Render Static Site)

### Option A: Vercel
1. Sign up at **vercel.com** with GitHub → **Add New → Project** → import `ingenia-3design`.
2. **Root Directory:** `web`. The build settings come from `web/vercel.json`, including the rewrite that makes links like `/carrito` work when refreshed.
3. **Environment Variables:** `API_URL` = the API address from step 4, e.g. `https://ingenia-api.onrender.com` (https, no path, no trailing `/`). The build stops with a clear error if it's malformed.
4. **Deploy.**

### Option B: Render Static Site
1. **New → Static Site** → same repo.
   - Root Directory: `web`
   - Build Command: `npm ci && node scripts/set-api-base.mjs && npm run build`
   - Publish Directory: `dist/web/browser`
2. Environment variable `API_URL` as above.
3. After it's created, open **Redirects/Rewrites** and add: Source `/*` → Destination `/index.html` → **Rewrite**.
4. Optional **Headers** for `/*`: `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`.

## 6. Make the two addresses match

- On Render's API, `SITE_URL` must be **exactly** the website's address. Fix it if your guess was wrong; Render redeploys by itself.
- On the website, `API_URL` must be exactly the API's address. If you change it, redeploy the website.

If they don't match, the catalog is empty, because the browser blocks the website from calling the API.

## 7. Smoke test (after every deploy)

On a phone and on a computer:

1. The home page loads. Open `/catalogo` and **refresh**; it must not 404.
2. Products show with photos and prices.
3. Add 2 of a product, open **Mi pedido** and place an order with your own phone and email. The instructions show the deposit and the Yape name.
4. Upload a screenshot as the receipt. The owner's email arrives with it attached.
5. Open `/admin`, log in with the admin key, and open the receipt. **Confirmar adelanto** sends you the confirmation email.
6. In `/admin` → **Productos**, change a price and add a test product with a photo from your phone; check it in the catalog, then hide it.
7. **Cancel** a second test order; that product's stock goes back up.
8. Send **Contacto** and a **Cotizar** request with an image. Both appear in `/admin`.
9. `https://<api-address>/docs` returns **404**.
10. On Render, restart the API (**Manual Deploy → Restart service**) and open the old receipt in `/admin` again. It must still be there.

Test email on its own from the API's **Shell** tab on Render (paid instances), or locally:

```bash
python send_test_email.py you@example.com
```

It prints the exact reason when Brevo refuses, for example a sender that isn't verified.

## 8. Check that visitor IPs are read correctly

Rate limits and the admin lockout need each visitor's real IP.

1. Find your public IP (search "what is my ip").
2. Open `/admin` and enter a **wrong** key once.
3. In Render's API **Logs**, find `Wrong admin key from <ip>`.
   - It shows your IP: correct.
   - It shows a `10.x` or `172.x` address, or the same address for everyone: set `TRUSTED_PROXY_HOPS=2` and test again.

Never set it higher than needed. A value that's too high lets a visitor fake their IP.

## 9. Custom domain (later)

1. Buy the domain, for example a `.pe` through Punto.pe or a reseller.
2. Add it to the **website** (Vercel: Project → Settings → Domains; Render: Settings → Custom Domains) and create the DNS records it shows you at the domain registrar. HTTPS is set up automatically.
3. On the Render API, change `SITE_URL` to `https://tudominio.pe`.
4. Optional: add `api.tudominio.pe` to the Render API, set `API_URL` to it on the website, and redeploy the website.
5. Verify the domain in Brevo and switch `MAIL_FROM` to an address on it.

## 10. Backups

Everything, including receipts and photos, lives in the Neon database.

- Neon keeps a short history you can restore from (Neon console → your project → **Restore**). Check how far back the free plan goes.
- Keep your own copy too, before any risky change and about once a month:
  ```bash
  pg_dump "$NEON_CONNECTION_STRING" --format=custom --file=ingenia-$(date +%F).dump
  ```
  Restore into an empty database:
  ```bash
  pg_restore --no-owner --clean --if-exists --dbname="$NEON_CONNECTION_STRING" ingenia-2026-12-22.dump
  ```
- Storage on the free plan is limited. Photos are the biggest thing in the database, so when it starts filling up, upgrade Neon or remove the images of old, finished orders.

## 11. Rolling back

- **Code:** in Render (Events → pick the last good deploy → **Rollback**) or Vercel (Deployments → previous deployment → **Promote**).
- **Settings:** fix the environment variable; the service redeploys.
- **Database:** rolling back code does not undo a migration. Take a `pg_dump` (step 10) before deploying a version that adds one.

## 12. Running locally

`docker compose up --build` runs the database and API on your computer, and `npm start` (in `web/`) runs the website at http://localhost:4200. Email goes through Brevo if `BREVO_API_KEY` is in `.env`, through SMTP if the `SMTP_` lines are filled in, and otherwise only appears in the log.

If you get "Permission denied" on `/data/uploads` from an old local setup, run once:

```bash
docker compose run --rm --user root api chown -R 10001 /data/uploads
```
