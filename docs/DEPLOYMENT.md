# Deploying Ingenia 3Design (first round)

This guide puts the shop online on [Render](https://render.com) as three pieces:

| Piece | Render service | What it runs |
|---|---|---|
| Database | **Postgres** | Products, orders, quotes, messages |
| API | **Web Service** (Docker, folder `api/`) | FastAPI. Also stores uploaded receipts and quote photos on a disk |
| Website | **Static Site** (folder `web/`) | The built Angular files |

The website calls the API directly at its own address (for example `https://ingenia-api.onrender.com`). The build writes that address into the site from the `API_URL` setting.

## 0. Decide the plan first

Render's free tier is fine for looking at the site, but it breaks three things this shop needs:

| Need | Free tier | What works |
|---|---|---|
| Emails to the owner and customers | **Blocked.** Free web services cannot connect to SMTP ports 465/587. | Any paid instance type for the API (Starter is the cheapest). |
| Keeping receipts and quote photos | **Lost** on every restart or deploy. Free services have no persistent disk. | A paid instance with a **disk** mounted at `/data/uploads`. |
| Keeping orders | Free Postgres **stops working after 30 days** and is deleted 14 days later, with no backups. | A paid Postgres plan (includes point-in-time recovery). |

Recommended for a real test with the owner: **API on Starter + a 1 GB disk, Postgres on the smallest paid plan, Static Site free.** Check current prices on Render's pricing page before you create anything.

For a short look-only test you can use free everywhere. Expect no emails and expect uploads to vanish.

## 1. Before you start

- The code is on GitHub (`kdvasquez/ingenia-3design`) and CI is green.
- Generate the admin key on your own computer and keep it in a password manager:
  ```bash
  python3 -c "import secrets; print(secrets.token_urlsafe(32))"
  ```
- Have ready: the Yape/Plin holder name exactly as the app shows it, the bank details for transfers, and (for email) a Gmail **App Password** for `ingenia3design@gmail.com`.

## 2. Create the database

1. Render Dashboard → **New → Postgres**.
2. Name `ingenia-db`, Postgres **16**, the same region you'll use for the API.
3. After it's created, copy the **Internal Database URL**. You'll paste it into the API as `DATABASE_URL`. The app accepts the `postgresql://...` form Render gives you as-is.

## 3. Create the API

1. **New → Web Service** → connect the GitHub repo.
2. **Language: Docker**. **Root Directory: `api`**. Dockerfile path: `./Dockerfile`.
3. Instance type: see section 0.
4. **Advanced → Health Check Path:** `/api/config`.
5. **Disks** (paid only): add a disk, mount path **`/data/uploads`**, 1 GB.
6. **Environment variables:**

| Variable | Value | Required |
|---|---|---|
| `DATABASE_URL` | Internal Database URL from step 2 | Yes |
| `ADMIN_KEY` | The key you generated (20+ characters) | Yes |
| `SITE_URL` | The website's address, e.g. `https://ingenia-web.onrender.com` (no trailing `/`). Fill in after step 4 and redeploy. | Yes |
| `TRUSTED_PROXY_HOPS` | `1` (Render's load balancer sits in front). Verify in step 6. | Yes |
| `YAPE_NAME` | Holder name shown for Yape/Plin payments | Recommended |
| `BANK_INFO` | Bank, account, CCI and holder for transfers | Recommended |
| `DEPOSIT_PERCENT` | `50` | Optional |
| `SMTP_HOST` / `SMTP_PORT` | `smtp.gmail.com` / `587` | For email |
| `SMTP_USER` / `SMTP_PASSWORD` | Gmail address / App Password | For email |
| `MAIL_FROM` | `Ingenia 3Design <ingenia3design@gmail.com>` | For email |
| `OWNER_EMAIL` | Where order, quote and message alerts go | For email |
| `OWNER_WHATSAPP`, `WHATSAPP_TOKEN`, `WHATSAPP_PHONE_ID`, `WHATSAPP_TEMPLATE` | See README | Optional |
| `MAX_BODY_MB` | `16` | Optional |

Don't set `PORT` or `UPLOAD_DIR`. Render sets `PORT`, and the image already uses `/data/uploads`.

**The API refuses to start** in production if `SITE_URL` isn't `https://`, if `ADMIN_KEY` is short or a placeholder, or if the database password is a default one. The deploy log lists exactly which setting is wrong. Database migrations run by themselves every time the API starts.

When it's live, open `https://<api-address>/api/config`. You should see `{"deposit_percent":50,"phone":"941 411 955"}`.

## 4. Create the website

1. **New → Static Site** → same repo.
2. **Root Directory:** `web`
3. **Build Command:**
   ```bash
   npm ci && node scripts/set-api-base.mjs && npm run build
   ```
4. **Publish Directory:** `dist/web/browser`
5. **Environment variable:** `API_URL` = the API address from step 3, e.g. `https://ingenia-api.onrender.com` (https, no path, no trailing `/`). The build stops with an error if it's malformed.
6. **Redirects/Rewrites:** add one rule so links like `/carrito` work when opened directly or refreshed:

   | Source | Destination | Action |
   |---|---|---|
   | `/*` | `/index.html` | Rewrite |

7. **Headers** (optional, recommended), path `/*`: `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`.

Then go back to the API, set `SITE_URL` to this site's address, and redeploy the API. CORS only lets the browser call the API from `SITE_URL`.

### Custom domain (later)

Add the shop's domain to the **Static Site** (Settings → Custom Domains) and follow Render's DNS instructions. Then change `SITE_URL` on the API to `https://<the domain>` and redeploy. The `API_URL` can stay on the `onrender.com` address.

## 5. Smoke test after every deploy

Do these on a phone and on a computer:

1. Home page loads; open `/catalogo` and **refresh**. It must not 404.
2. Products show with photos and prices.
3. Add 2 of a product, open **Mi pedido**, place an order with your own phone and email. The instructions screen shows the deposit and the Yape name.
4. Upload a screenshot as the receipt.
5. Open `/admin`, log in with the admin key, see the order and the receipt image. **Confirmar adelanto** → you get the confirmation email (paid plan only).
6. **Cancel** the test order and check the product's stock went back up.
7. Send the **Contacto** form and a **Cotizar** request with an image; both appear in `/admin`, and the owner gets the email.
8. `https://<api-address>/docs` must return **404**.
9. Restart the API (Manual Deploy → Restart), then open the old receipt in `/admin` again. It must still be there. If it's gone, the disk isn't mounted at `/data/uploads`.

Check email delivery separately, from the API's **Shell** tab (paid plans):

```bash
python send_test_email.py you@example.com
```

## 6. Check that visitor IPs are read correctly

Rate limits and the admin lockout need each visitor's real IP.

1. Find your public IP (search "what is my ip").
2. Open `/admin` and type a **wrong** key once.
3. In the API's **Logs**, find `Wrong admin key from <ip>`.
   - It's your IP: correct, leave `TRUSTED_PROXY_HOPS=1`.
   - It's a `10.x`, `172.x` or Render address, or the same address for everyone: try `TRUSTED_PROXY_HOPS=2`, redeploy, test again.

Never set it higher than needed. A value that's too high lets a visitor fake their IP and dodge the limits.

## 7. Backups

**Database.** Paid Render Postgres has point-in-time recovery (see the database's Recovery tab). Also keep your own copy before any risky change. Use the **External Database URL** from the database page:

```bash
pg_dump "$EXTERNAL_DATABASE_URL" --format=custom --file=ingenia-$(date +%F).dump
```

Restore into an empty database:

```bash
pg_restore --no-owner --clean --if-exists --dbname="$EXTERNAL_DATABASE_URL" ingenia-2026-12-20.dump
```

The free database has no backups at all. Export it before day 30 if you want to keep anything.

**Uploads** (receipts and quote photos) live on the API's disk at `/data/uploads`. Check the disk's snapshot options in the API's Disks tab. To take a copy yourself, use the Shell tab: `tar czf /tmp/uploads.tgz -C /data uploads`. The owner also gets every receipt and quote photo attached to her alert emails.

## 8. Rolling back

- **Website or API code:** in the service's **Events** tab, pick the last good deploy → **Rollback**.
- **Settings:** fix the environment variable and save; Render redeploys.
- **Database:** there is only the baseline migration, so rolling back code never needs a database change. When a future migration is added, take a `pg_dump` first (step 7), because a rollback of the code does not undo a migration.

## 9. Running locally after these changes

The API container now runs as an unprivileged user. If receipt uploads fail locally with "Permission denied", the old uploads volume was created by root. Fix it once with:

```bash
docker compose run --rm --user root api chown -R 10001 /data/uploads
```

`ng serve` (`npm start`) uses the development build; `npm run build` makes the production build with hashed file names, so browsers always get the new version after a deploy.
