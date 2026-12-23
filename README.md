# Ingenia 3Design: online shop for a 3D-printing business in Peru

A full-stack web shop for **Ingenia 3Design**, a small 3D-printing studio in Arequipa, Peru: product catalog, cart and checkout, custom-print quote requests, payment tracking, and an owner dashboard for orders and products.

**Live preview:** https://ingenia-web-unpu.onrender.com · **Case study:** [design and process](https://YOUR-PORTFOLIO/ingenia-3design)
(Free hosting: the first load after a quiet period can take up to a minute while the server wakes up.)

---

## The problem

Small businesses in Peru mostly sell through Instagram and WhatsApp, and customers pay with **Yape** and **Plin**, the local instant-payment apps, not with cards. Card processors like Stripe don't support Peruvian businesses, and the owner already handled every order by hand in chat.

The goal was a shop that feels **familiar to Peruvian buyers**, keeps the payment flow they already trust, and stops the owner from tracking orders, stock and receipts across chat threads.

## What it does

**For customers**
- Browse the catalog by category and offers, and add items to a cart. No account needed.
- Check out with Yape, Plin or bank transfer, paying a **50% deposit** up front.
- Get a **private order page** (`/pedido/<id>?t=<token>`) with payment steps, a one-tap "send receipt by WhatsApp" message, or a receipt upload. The page also shows live status and the payment deadline.
- Request a quote for a custom piece, with reference photos.
- Receive email confirmations at each step.

**For the owner** (`/admin`)
- Review orders and receipt images, confirm deposits and payments, or cancel (stock is returned).
- **Manage products** without a developer: prices, offers, stock and text; hide or show items; add new products with a phone photo, which is resized automatically and stripped of GPS data.
- Read quote requests and contact messages.
- Unpaid orders **cancel themselves after 48 hours** and release their stock.

## Tech stack

| Layer | Technology |
|---|---|
| Frontend | **Angular 18**, TypeScript (strict), standalone components, signals, plain CSS |
| Backend | **FastAPI** (Python 3.12), Pydantic v2 |
| Database | **PostgreSQL** with SQLAlchemy 2 and **Alembic** migrations |
| Images | Pillow (resizing, EXIF/GPS removal, WEBP) |
| Email | Brevo transactional API (SMTP fallback) |
| Infrastructure | Docker; Render (API + static site); Neon (serverless Postgres) |
| Quality | pytest (53 tests), ruff, Prettier, GitHub Actions CI |

```
Browser (Angular SPA)  ──HTTPS/JSON──▶  FastAPI (Docker, Render)  ──▶  PostgreSQL (Neon)
   static site on CDN                     │                               products, orders,
                                          └──▶ Brevo email API            receipts and photos
```

## Engineering decisions worth discussing

- **Payments without a payment processor.** Money moves directly between the customer's and the owner's Yape/Plin accounts, and a person verifies it. The software tracks state (`pendiente → adelanto_pagado → pagado`, or `cancelado`), so there is no card data to protect and no processor fees.
- **The server is the source of truth.** The browser sends only product IDs and quantities. Prices, stock and totals are recalculated on the server under a row lock, so a tampered request can't change a price or oversell stock.
- **Capability links instead of customer accounts.** Each order has a random token. The order page sends it in a request header rather than the URL query, so it never appears in API logs. Tokens are compared in constant time.
- **Security hardening**, covered by tests and live probes:
  - admin key compared in constant time, with a lockout after 10 failed attempts per IP
  - per-endpoint rate limits keyed on the real client IP behind a proxy, ignoring spoofed `X-Forwarded-For` entries
  - request-size limit that also covers bodies sent without `Content-Length`
  - uploads checked by file signature, not file extension
  - strict CORS, HSTS and security headers
  - the API **refuses to start in production** with a weak admin key, a default database password or a non-HTTPS site URL
- **Designed for free hosting constraints.** Render's free tier erases the disk on restart and blocks SMTP. Uploads are therefore stored in Postgres, which also puts them in every backup, and email goes through an HTTPS API. Expired orders are cleaned up on normal traffic at most every 5 minutes, with no scheduler.
- **Privacy.** Product photos are re-encoded so the owner's phone location never ends up on the site. Receipts and quote photos are never served publicly.
- **Safe schema changes.** Alembic migrations run on startup and work on both new and older databases, verified against real Postgres.

## Run it locally

Requirements: Docker and Node 22.

```bash
cp .env.example .env          # set ADMIN_KEY (instructions inside)
docker compose up --build     # API on http://localhost:8000 (+ Postgres)
cd web && npm install && npm start   # site on http://localhost:4200
```

Run the tests:

```bash
cd api && pip install -r requirements-dev.txt && pytest -q && ruff check .
cd web && npx prettier@3 --check "src/**/*.{ts,css,html}" && npm run build
```

## Project structure

```
api/            FastAPI app (main.py), email (notify.py), migrations/, tests/
web/            Angular app (src/app: pages, cart, order page, admin)
docs/           ARCHITECTURE.md · DEPLOYMENT.md · GUIA-DUENA.md (owner's guide, Spanish)
```

- [Architecture and purchase flow](docs/ARCHITECTURE.md)
- [Deployment guide](docs/DEPLOYMENT.md): Render, Neon, Brevo, custom domain, backups, rollbacks
- [Owner's guide (Spanish)](docs/GUIA-DUENA.md)

## What I'd build next

- Turn an accepted quote into a tracked order with a custom price
- Individual product pages with link previews for WhatsApp and Instagram sharing
- Owner-editable page content and categories
- Upgrade to a supported Angular version

## About

Built by **Karla Vásquez** (USC, Computer Science and Computer Engineering) as a freelance project for Ingenia 3Design.
[LinkedIn](https://www.linkedin.com/in/YOUR-PROFILE) · [Email](mailto:vasquez.karlad@gmail.com)
