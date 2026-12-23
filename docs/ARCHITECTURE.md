# How Ingenia 3Design works

A guide for the developer (you) on what each piece is, how they talk to each other, and what happens when a customer buys something. The `README.md` in the root presents the project; the shop owner's guide is `docs/GUIA-DUENA.md` (Spanish).

## The tech stack

| Layer | Technology | What it does here |
|---|---|---|
| Frontend | **Angular 18** + TypeScript | Everything the customer sees: catalog, cart, checkout, admin panel. Runs in the browser. |
| Backend | **FastAPI** (Python) | The API. Validates orders, calculates prices, stores data, sends notifications. |
| Database | **PostgreSQL 16** | Products, orders, quotes and messages. |
| Database access | **SQLAlchemy 2** + **Alembic** | SQLAlchemy maps Python classes to tables. Alembic applies schema changes (`api/migrations`). |
| Validation | **Pydantic** | Describes what a valid order or message looks like and rejects everything else. |
| Notifications | **SMTP email** + **WhatsApp Cloud API** | Tells the customer and the owner what happened. Optional, logged if not configured. |
| Packaging | **Docker Compose** | Starts the database and the API with one command. |
| Tests / CI | **pytest** + **GitHub Actions** | `api/tests`, `.github/workflows/ci.yml`. |

Why two programs instead of one? Angular only runs in the browser, so it cannot be trusted with prices, stock, passwords or the database. Anything that must be correct or secret lives in the API. The browser only shows things and asks the API to do them.

## The big picture

```
 Customer's browser                               Your server (docker compose)
┌─────────────────────┐                        ┌───────────────────────────────┐
│  Angular app        │   HTTP + JSON          │  FastAPI  (api/main.py)       │
│  web/src/app/*.ts   │ ─────────────────────► │   - checks every request      │
│                     │   /api/products        │   - recalculates prices       │
│  catalog, cart,     │   /api/orders          │   - reads / writes the DB     │
│  checkout, admin    │ ◄───────────────────── │   - sends emails, WhatsApp    │
└─────────────────────┘                        └──────┬──────────────┬─────────┘
                                                      │              │
                                              ┌───────▼──────┐   ┌───▼─────────────────┐
                                              │ PostgreSQL   │   │ email: Brevo API    │
                                              │ tables +     │   │ or SMTP             │
                                              └──────────────┘   └─────────────────────┘
```

While developing, `ng serve` (port 4200) forwards every `/api/...` call to the API on port 8000 (`web/proxy.conf.json`), so the browser thinks it is talking to one server.

## What happens when a customer buys something

1. **Browsing.** The Angular `Catalogo` page calls `GET /api/products`. The API reads the `products` table and returns JSON. Filtering, sorting and pagination happen in the browser.
2. **Adding to the order.** The `Cart` class in `web/src/app/services.ts` keeps the cart in memory (a signal). Nothing is sent to the server yet. The cart control on each product (`AddToCart` in `ui.ts`) shows how many are in the order and lets you remove them.
3. **Checkout.** On `/carrito` the customer enters their details, picks delivery and payment (Yape, Plin or bank transfer) and presses "Confirmar pedido". The browser sends `POST /api/orders` with only the product ids and quantities. **It does not send prices**, and if it did the API would ignore them.
4. **The API creates the order** (`create_order` in `api/main.py`):
   - validates the data with Pydantic (e.g. a RUC must have 11 digits for a factura);
   - rate-limits the sender;
   - for each item, locks the product row, checks stock, and reads the price from the database;
   - subtracts the stock, computes the total and the 50 % deposit;
   - saves the order as `pendiente` with a random **token**;
   - queues the emails and WhatsApp alert (background tasks, so the customer does not wait).
5. **The customer sees payment instructions.** The API answers with the order id, token, amounts and the Yape/Plin/bank text. The browser shows the three steps and remembers the order in `sessionStorage`.
6. **Receipt.** The customer pays in their own banking app, then either sends the screenshot by WhatsApp or uploads it: `POST /api/orders/{id}/comprobante`. The API accepts it only with the order's token, only while the order is `pendiente`, only if the file really is a JPG/PNG/WEBP under 5 MB, and stores it under a random name. The owner is notified.
7. **The owner confirms.** At `/admin` she enters the admin key, opens the order, sees the screenshot, **checks the money arrived in her own Yape/Plin app**, and presses "Confirmar adelanto". The API changes the status to `adelanto_pagado` and emails the customer.
8. **Finishing.** She later marks it `pagado` (full payment).

Order states: `pendiente` → `adelanto_pagado` → `pagado`, or `cancelado` (the admin panel only offers it before `pagado`). A cancelled order returns its stock and cannot be reactivated.

No payment passes through this software. Money moves directly between the customer's and the owner's Yape/Plin/bank accounts, and a human confirms it. That is why there is no card data to protect.

## Where things live

```
ingenia/
├── docker-compose.yml      starts PostgreSQL + the API
├── .env.example            copy to .env to configure email, WhatsApp, admin key
├── api/
│   ├── main.py             the whole API: models, validation, routes
│   ├── notify.py           send_email, send_whatsapp, notify_owner
│   ├── seed_data.py        sample products (added on startup if missing)
│   ├── send_test_email.py  checks your SMTP settings and says what is wrong
│   ├── migrations/         Alembic: versions of the database structure
│   └── tests/              automatic tests (run: pytest)
└── web/
    ├── angular.json, package.json, proxy.conf.json
    ├── public/             images served as-is (/productos/*.jpg, logo)
    └── src/
        ├── main.ts         app starts here
        ├── styles.css      global styles
        └── app/
            ├── routes.ts      URL → page
            ├── shell.ts       header, footer, WhatsApp button
            ├── pages.ts       Home, Catálogo, Nosotros, Testimonios, Contacto
            ├── carrito.ts     checkout + payment instructions + receipt upload
            ├── cotizar.ts     custom quote form
            ├── admin.ts       owner panel
            ├── politicas.ts   shipping/returns/privacy/terms
            ├── services.ts    Api (all backend calls), Cart, constants
            ├── phone.ts       phone number rules (Peru or any country code)
            └── ui.ts          small reusable pieces
```

### Reading an Angular file

Each page is a class with an HTML `template` inside the `@Component` decorator. In the template:

- `{{ value }}` prints a value; `[property]="value"` binds one; `(click)="doSomething()"` reacts to an event.
- `@if (...) { }`, `@for (x of list; track x.id) { }` are conditions and loops.
- `signal(...)` is a value the page watches. Reading is `name()`, writing is `name.set(...)`. When it changes, the part of the page that uses it updates.
- `inject(Api)` gives the class the shared `Api` service.

## Common tasks

| I want to… | Do this |
|---|---|
| Run it | `docker compose up --build` in `ingenia`, then `npm install && npm start` in `web`. |
| Change a product, price or stock | Edit `api/seed_data.py` for new products. Existing products are not overwritten, so change prices and stock directly in the database for now (an admin product editor does not exist yet). |
| Add a column or table | Change the class in `api/main.py`, then run `docker compose run --rm -v "$PWD/api:/app" api alembic revision -m "what changed"` (the `-v` makes the new file appear in your `api/migrations/versions` folder) and write the change in it. It is applied automatically the next time the API starts. |
| Add a page | Create a component, add it to `routes.ts`, link to it in `shell.ts`. |
| Run the tests | `cd api && pip install -r requirements-dev.txt && pytest` |

## Phone numbers

A customer can type a Peruvian mobile (`941 411 955`) or any international number with its country code (`+1 831 789 0338`). The browser (`web/src/app/phone.ts`) and the API (`normalize_phone` in `api/main.py`) apply the same rules, and both are tested against the same list (`api/tests/phone_cases.json`). The database always stores the clean form, e.g. `+51941411955`, and the admin panel builds WhatsApp links from it.

## Email

Emails are only written to the log until SMTP is configured in `.env` (see the comments in that file). Check it with `docker compose run --rm api python send_test_email.py you@example.com`. A failed send never blocks an order; it only appears in `docker compose logs api`.

## Security decisions already in the code

- Prices, totals and stock are decided only by the server.
- Admin routes need the `X-Admin-Key` header. The key is compared in constant time; 10 wrong tries from one IP lock it for 15 minutes; an empty key or the old placeholder (`cambia-esta-clave`) never opens the panel.
- Uploads are checked by their real file signature, limited to 5 MB and saved under random names; the admin file route only accepts that name pattern.
- A customer can only upload a receipt to their own order (random token) and only while it is `pendiente`.
- Public forms are rate-limited per IP and per endpoint (in memory, see the notes below).
- Every text field has a maximum length matching its database column, and NUL characters are refused (PostgreSQL cannot store them).
- Responses carry `X-Content-Type-Options`, `X-Frame-Options` and `Referrer-Policy`; admin responses are never cached.
- The interactive API docs (`/docs`) exist only when `SITE_URL` is a localhost address.

## Features added for the launch

- **Customer order page** `/pedido/<id>?t=<token>` (`web/src/app/pedido.ts`, `GET /api/orders/{id}` with the token in the `X-Order-Token` header). Checkout lands there; the link also goes in the confirmation email and the WhatsApp message. It shows the payment steps, the deadline and the current status.
- **Unpaid orders expire** after `UNPAID_ORDER_HOURS` (48) without a receipt: `expire_unpaid_orders` in `api/main.py` cancels them, returns the stock and emails the customer. It runs on normal traffic at most every 5 minutes, so no scheduler is needed. Orders with a receipt are never auto-cancelled.
- **Product editor** in `/admin` → Productos (`web/src/app/admin-products.ts`, `/api/admin/products...`): edit price, offer price, stock, text, featured; hide products (they stay in old orders); add new products with a photo. Photos are resized to 1600 px WEBP with Pillow, which also drops EXIF data such as the phone's GPS location, and are served publicly from `/api/images/<name>`. Receipts and quote photos are never served there.
- The sample catalog is loaded only into an **empty** database, so the owner's edits are never overwritten.

Production guards added for deployment (see `docs/DEPLOYMENT.md`):

- With a public `SITE_URL` the API refuses to start unless `SITE_URL` is `https://`, `ADMIN_KEY` has 20+ random characters and the database password is not a default one.
- `TRUSTED_PROXY_HOPS` tells the API how many proxies sit in front of it, so rate limits and the admin lockout use the visitor's real IP. Addresses a visitor writes into `X-Forwarded-For` themselves are ignored.
- Request bodies over `MAX_BODY_MB` (16 MB) are refused with 413 before they are stored.
- Receipts and quote photos are stored in the database (`uploads` table), so they survive restarts on hosts without a disk and are part of every database backup.
- Email goes through Brevo's HTTPS API when `BREVO_API_KEY` is set (free hosts block SMTP), otherwise SMTP.
- CORS allows only `SITE_URL` in production; HSTS is sent; the container runs as an unprivileged user.

Known gaps, in priority order:

1. Unpaid orders never expire, so stock stays held (needs a scheduled job that cancels old `pendiente` orders).
2. Rate limits live in memory: they reset when the API restarts and only work with one API instance.
3. Angular 18 is out of support and `npm audit` lists advisories against it; they concern features this site does not use (server rendering transfer cache, XSRF cookies, user-chosen date/number formats), but plan an upgrade to a supported version.
4. A quote cannot become a tracked order, and there is no product editor in `/admin`.
