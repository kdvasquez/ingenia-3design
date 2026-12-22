import json
from pathlib import Path

from conftest import ADMIN, PNG, order_body, stock_of

import main


# ---------- catalog ----------
def test_products_are_seeded(client):
    r = client.get("/api/products")
    assert r.status_code == 200 and len(r.json()) > 20


def test_migrations_are_idempotent(client):
    main.run_migrations()  # running them a second time must not fail or change anything


# ---------- orders ----------
def test_order_total_and_deposit_come_from_the_server(client, product):
    r = client.post("/api/orders", json=order_body(product["id"], qty=2))
    assert r.status_code == 201
    data = r.json()
    assert float(data["total"]) == 80 and float(data["deposit"]) == 40 and float(data["balance"]) == 40


def test_order_ignores_prices_sent_by_the_browser(client, product):
    body = order_body(product["id"])
    body["items"][0]["unit_price"] = 0.01
    body["total"] = 0.01
    r = client.post("/api/orders", json=body)
    assert r.status_code == 201 and float(r.json()["total"]) == 40


def test_stock_goes_down_and_overselling_is_refused(client, product):
    assert client.post("/api/orders", json=order_body(product["id"], qty=5)).status_code == 201
    assert stock_of(product["id"]) == 0
    assert client.post("/api/orders", json=order_body(product["id"], qty=1)).status_code == 409


def test_factura_requires_an_11_digit_ruc(client, product):
    bad = client.post("/api/orders", json=order_body(product["id"], doc_type="factura", doc_number="123"))
    assert bad.status_code == 422
    ok = client.post(
        "/api/orders", json=order_body(product["id"], doc_type="factura", doc_number="20123456789")
    )
    assert ok.status_code == 201


def test_delivery_needs_an_address(client, product):
    r = client.post("/api/orders", json=order_body(product["id"], delivery="agencia", address=" "))
    assert r.status_code == 422


def test_invalid_payment_method_is_rejected(client, product):
    assert (
        client.post("/api/orders", json=order_body(product["id"], payment_method="bitcoin")).status_code
        == 422
    )


# ---------- admin ----------
def test_admin_routes_need_the_key(client):
    for path in ("/api/admin/orders", "/api/admin/quotes", "/api/admin/contacts"):
        assert client.get(path).status_code == 401
        assert client.get(path, headers={"X-Admin-Key": "wrong"}).status_code == 401
        assert client.get(path, headers=ADMIN).status_code == 200


def test_cancelling_returns_stock_and_cannot_be_undone(client, product):
    oid = client.post("/api/orders", json=order_body(product["id"], qty=2)).json()["id"]
    assert stock_of(product["id"]) == 3
    assert (
        client.patch(
            f"/api/admin/orders/{oid}/estado", json={"status": "cancelado"}, headers=ADMIN
        ).status_code
        == 200
    )
    assert stock_of(product["id"]) == 5
    assert (
        client.patch(f"/api/admin/orders/{oid}/estado", json={"status": "pagado"}, headers=ADMIN).status_code
        == 409
    )


def test_unknown_status_is_rejected(client, product):
    oid = client.post("/api/orders", json=order_body(product["id"])).json()["id"]
    assert (
        client.patch(f"/api/admin/orders/{oid}/estado", json={"status": "enviado"}, headers=ADMIN).status_code
        == 422
    )


def test_admin_file_endpoint_blocks_path_traversal(client):
    for name in ("../main.py", "..%2Fmain.py", "x.jpg", "a" * 32 + ".exe"):
        assert client.get(f"/api/admin/files/{name}", headers=ADMIN).status_code == 404


# ---------- voucher upload ----------
def _voucher(client, order, token=None, content=PNG, name="c.png"):
    return client.post(
        f"/api/orders/{order['id']}/comprobante",
        data={"token": token or order["token"]},
        files={"file": (name, content, "image/png")},
    )


def test_voucher_needs_the_orders_own_token(client, product):
    order = client.post("/api/orders", json=order_body(product["id"])).json()
    assert _voucher(client, order, token="0" * 32).status_code == 404
    assert _voucher(client, order).status_code == 200


def test_voucher_must_be_a_real_image(client, product):
    order = client.post("/api/orders", json=order_body(product["id"])).json()
    assert _voucher(client, order, content=b"<script>alert(1)</script>", name="evil.png").status_code == 422


def test_replacing_a_voucher_deletes_the_old_file(client, product):
    order = client.post("/api/orders", json=order_body(product["id"])).json()
    _voucher(client, order)
    first = client.get("/api/admin/orders", headers=ADMIN).json()
    first = next(o for o in first if o["id"] == order["id"])["voucher"]
    with main.SessionLocal() as s:
        assert s.get(main.Upload, first) is not None
    _voucher(client, order, content=PNG + b"2")
    with main.SessionLocal() as s:
        assert s.get(main.Upload, first) is None


def test_voucher_refused_once_order_is_not_pending(client, product):
    order = client.post("/api/orders", json=order_body(product["id"])).json()
    client.patch(f"/api/admin/orders/{order['id']}/estado", json={"status": "cancelado"}, headers=ADMIN)
    assert _voucher(client, order).status_code == 409


# ---------- contact and quotes ----------
def test_contact_needs_a_way_to_reply(client):
    base = {"name": "Ana", "message": "Hola, quiero información"}
    assert client.post("/api/contact", json=base).status_code == 422
    assert client.post("/api/contact", json={**base, "phone": "999888777"}).status_code == 201


def test_quote_accepts_up_to_three_images(client):
    files = [("files", (f"{i}.png", PNG, "image/png")) for i in range(4)]
    data = {"name": "Ana", "phone": "999888777", "description": "Un funko de mi perro"}
    assert client.post("/api/quotes", data=data, files=files).status_code == 422
    assert client.post("/api/quotes", data=data, files=files[:3]).status_code == 201


# ---------- abuse protection ----------
def test_public_forms_are_rate_limited(client):
    body = {"name": "Ana", "phone": "999888777", "message": "Hola, quiero información"}
    codes = [client.post("/api/contact", json=body).status_code for _ in range(8)]
    assert codes[:6] == [201] * 6 and 429 in codes[6:]


# ---------- database migrations ----------
def test_baseline_migration_upgrades_an_old_database(tmp_path):
    """A database created before Alembic (orders table without deposit/token/voucher/notes) keeps its data."""
    import sqlalchemy as sa
    from alembic import command
    from alembic.config import Config

    eng = sa.create_engine(f"sqlite:///{tmp_path}/old.db")
    with eng.begin() as c:
        c.execute(
            sa.text(
                "CREATE TABLE orders (id INTEGER PRIMARY KEY, created DATETIME NOT NULL, name VARCHAR(120) NOT NULL,"
                " phone VARCHAR(20) NOT NULL, email VARCHAR(120), delivery VARCHAR(20) NOT NULL, address VARCHAR(200) NOT NULL,"
                " doc_type VARCHAR(10) NOT NULL, doc_number VARCHAR(11) NOT NULL, payment_method VARCHAR(20) NOT NULL,"
                " status VARCHAR(20) NOT NULL, total NUMERIC(10,2) NOT NULL)"
            )
        )
        c.execute(
            sa.text(
                "INSERT INTO orders VALUES (1, '2026-01-01 10:00:00', 'Vieja Orden', '999888777', NULL, 'recojo', '',"
                " 'boleta', '', 'yape', 'pendiente', 50)"
            )
        )

    cfg = Config()
    cfg.set_main_option("script_location", str(Path(main.__file__).parent / "migrations"))
    with eng.begin() as conn:
        cfg.attributes["connection"] = conn
        command.upgrade(cfg, "head")

    insp = sa.inspect(eng)
    assert {"deposit", "token", "voucher", "notes"} <= {c["name"] for c in insp.get_columns("orders")}
    assert {"products", "order_items", "quotes", "contacts", "alembic_version"} <= set(insp.get_table_names())
    with eng.connect() as conn:
        assert conn.execute(sa.text("SELECT name FROM orders WHERE id = 1")).scalar() == "Vieja Orden"


# ---------- phone numbers ----------

PHONE_CASES = json.loads((Path(__file__).parent / "phone_cases.json").read_text())


def test_normalize_phone_matches_the_shared_cases():
    for raw, expected in PHONE_CASES:
        if expected is None:
            try:
                main.normalize_phone(raw)
            except ValueError:
                continue
            raise AssertionError(f"{raw!r} should have been rejected")
        assert main.normalize_phone(raw) == expected, raw


def test_order_accepts_peruvian_and_foreign_numbers_and_saves_them_with_country_code(client, product):
    for raw, saved in (("941 411 955", "+51941411955"), ("+1 (831) 789-0338", "+18317890338")):
        oid = client.post("/api/orders", json=order_body(product["id"], phone=raw)).json()["id"]
        order = next(o for o in client.get("/api/admin/orders", headers=ADMIN).json() if o["id"] == oid)
        assert order["phone"] == saved


def test_order_rejects_a_bad_phone_with_a_readable_message(client, product):
    r = client.post(
        "/api/orders", json=order_body(product["id"], phone="831 789 0338")
    )  # US number, no country code
    assert (
        r.status_code == 422
        and isinstance(r.json()["detail"], str)
        and "código de país" in r.json()["detail"]
    )


def test_too_long_fields_are_a_422_not_a_server_error(client, product):
    for field, value in (
        ("name", "x" * 121),
        ("address", "x" * 201),
        ("doc_number", "1" * 12),
        ("phone", "9" * 41),
        ("email", "a" * 120 + "@example.com"),
    ):
        r = client.post("/api/orders", json=order_body(product["id"], **{field: value}))
        assert r.status_code == 422, field


def test_boleta_document_number_must_be_digits(client, product):
    assert (
        client.post("/api/orders", json=order_body(product["id"], doc_number="ABC12345")).status_code == 422
    )


def test_contact_and_quote_also_normalize_phones(client):
    assert (
        client.post(
            "/api/contact",
            json={"name": "Ana", "message": "Hola, quiero información", "phone": "+1 831 789 0338"},
        ).status_code
        == 201
    )
    msg = next(
        c
        for c in client.get("/api/admin/contacts", headers=ADMIN).json()
        if c["name"] == "Ana" and c["phone"]
    )
    assert msg["phone"] == "+18317890338"
    bad = {"name": "Ana", "phone": "12345", "description": "Un funko de mi perro"}
    assert client.post("/api/quotes", data=bad).status_code == 422
    good = client.post("/api/quotes", data={**bad, "phone": "941411955"})
    assert good.status_code == 201
    assert any(q["phone"] == "+51941411955" for q in client.get("/api/admin/quotes", headers=ADMIN).json())


# ---------- security ----------
def test_non_ascii_admin_key_is_a_401_not_a_crash(client):
    r = client.get("/api/admin/orders", headers={"X-Admin-Key": "caf\u00e9".encode("latin-1")})
    assert r.status_code == 401


def test_non_ascii_voucher_token_is_a_404_not_a_crash(client, product):
    order = client.post("/api/orders", json=order_body(product["id"])).json()
    r = client.post(
        f"/api/orders/{order['id']}/comprobante",
        data={"token": "caf\u00e9"},
        files={"file": ("c.png", PNG, "image/png")},
    )
    assert r.status_code == 404


def test_admin_locks_out_repeated_wrong_keys(client):
    codes = [
        client.get("/api/admin/orders", headers={"X-Admin-Key": f"guess{i}"}).status_code for i in range(12)
    ]
    assert codes[:10] == [401] * 10 and codes[10:] == [429, 429]
    assert client.get("/api/admin/orders", headers=ADMIN).status_code == 429  # even the right key waits


def test_placeholder_admin_key_never_opens_the_panel(client, monkeypatch):
    monkeypatch.setenv("ADMIN_KEY", "cambia-esta-clave")
    assert client.get("/api/admin/orders", headers={"X-Admin-Key": "cambia-esta-clave"}).status_code == 401
    monkeypatch.setenv("ADMIN_KEY", "")
    assert client.get("/api/admin/orders", headers={"X-Admin-Key": ""}).status_code == 401


def test_each_endpoint_has_its_own_rate_limit(client, product):
    body = {"name": "Ana", "phone": "999888777", "message": "Hola, quiero información"}
    for _ in range(7):
        client.post("/api/contact", json=body)  # contact form is now blocked
    assert client.post("/api/contact", json=body).status_code == 429
    assert client.post("/api/orders", json=order_body(product["id"])).status_code == 201  # orders are not


def test_nul_bytes_are_refused(client, product):
    assert client.post("/api/orders", json=order_body(product["id"], name="Ana\u0000x")).status_code == 422
    assert (
        client.post(
            "/api/contact",
            json={"name": "A\u0000na", "message": "Hola, quiero información", "email": "a@b.co"},
        ).status_code
        == 422
    )
    data = {"name": "Ana\u0000", "phone": "999888777", "description": "Un funko de mi perro"}
    assert client.post("/api/quotes", data=data).status_code == 422


def test_security_headers_are_sent(client):
    r = client.get("/api/products")
    assert r.headers["x-content-type-options"] == "nosniff" and r.headers["x-frame-options"] == "DENY"
    assert client.get("/api/admin/orders", headers=ADMIN).headers["cache-control"] == "no-store"


# --- deployment safety -------------------------------------------------------------------------------------

STRONG = "x" * 32


def test_production_settings_are_checked():
    good = main.config_problems(
        "https://ingenia3design.com", STRONG, "postgresql+psycopg://u:S3cret-pass@h/db"
    )
    assert good == []
    problems = main.config_problems(
        "http://ingenia3design.com", "short", "postgresql+psycopg://u:ingenia@h/db"
    )
    assert len(problems) == 3
    assert main.config_problems("https://a.pe", "cambia-esta-clave", "sqlite:///x.db") != []


def test_host_database_urls_use_psycopg():
    assert main.database_url("postgres://u:p@h/db") == "postgresql+psycopg://u:p@h/db"
    assert main.database_url("postgresql://u:p@h/db") == "postgresql+psycopg://u:p@h/db"
    assert main.database_url("postgresql+psycopg://u:p@h/db") == "postgresql+psycopg://u:p@h/db"


def test_forwarded_ip_only_trusted_from_configured_proxies(client, monkeypatch):
    wrong = {"X-Admin-Key": "nope", "X-Forwarded-For": "1.1.1.1, 203.0.113.7"}
    monkeypatch.setattr(main, "TRUSTED_PROXY_HOPS", 0)
    client.get("/api/admin/orders", headers=wrong)
    assert "testclient" in main._admin_fails  # header ignored without a configured proxy
    main._admin_fails.clear()
    monkeypatch.setattr(main, "TRUSTED_PROXY_HOPS", 1)
    client.get("/api/admin/orders", headers=wrong)
    assert list(main._admin_fails) == ["203.0.113.7"]  # the proxy's entry, never the faked one on the left


def test_faked_forwarded_header_cannot_dodge_the_admin_lockout(client, monkeypatch):
    monkeypatch.setattr(main, "TRUSTED_PROXY_HOPS", 1)
    codes = [
        client.get(
            "/api/admin/orders",
            headers={"X-Admin-Key": "nope", "X-Forwarded-For": f"10.0.0.{i}, 198.51.100.9"},
        ).status_code
        for i in range(12)
    ]
    assert codes[:10] == [401] * 10 and codes[10:] == [429, 429]


def test_oversized_bodies_are_refused(client, monkeypatch):
    monkeypatch.setattr(main, "MAX_BODY_BYTES", 1000)
    r = client.post("/api/contact", content=b"x" * 2000, headers={"Content-Type": "application/json"})
    assert r.status_code == 413

    def chunks():  # no Content-Length: the body is counted as it arrives
        for _ in range(5):
            yield b"x" * 400

    r = client.post("/api/contact", content=chunks(), headers={"Content-Type": "application/json"})
    assert r.status_code == 413


def test_payment_text_without_a_holder_name(monkeypatch):
    monkeypatch.delenv("YAPE_NAME", raising=False)
    assert main.pay_info("yape") == f"Yape al {main.PHONE}."
    monkeypatch.setenv("YAPE_NAME", "Titular Prueba")
    assert main.pay_info("plin") == f"Plin al {main.PHONE} a nombre de Titular Prueba."


def test_cors_allows_only_known_origins(client):
    evil = client.options(
        "/api/orders", headers={"Origin": "https://evil.example", "Access-Control-Request-Method": "POST"}
    )
    assert "access-control-allow-origin" not in evil.headers


# --- uploads in the database, email through Brevo --------------------------------------------------------


def test_uploaded_images_live_in_the_database(client, product):
    order = client.post("/api/orders", json=order_body(product["id"])).json()
    assert _voucher(client, order, content=PNG + b"db").status_code == 200
    name = next(o for o in client.get("/api/admin/orders", headers=ADMIN).json() if o["id"] == order["id"])[
        "voucher"
    ]
    r = client.get(f"/api/admin/files/{name}", headers=ADMIN)
    assert r.status_code == 200 and r.content == PNG + b"db" and r.headers["content-type"] == "image/png"
    assert client.get("/api/admin/files/" + "0" * 32 + ".png", headers=ADMIN).status_code == 404
    assert client.get("/api/admin/files/../main.py", headers=ADMIN).status_code == 404


def test_quote_images_are_stored_and_attached(client, monkeypatch):
    sent = []
    monkeypatch.setattr(
        main, "notify_owner", lambda subject, text, attachments=None: sent.append(attachments)
    )
    files = [("files", ("a.png", PNG + b"a", "image/png")), ("files", ("b.png", PNG + b"b", "image/png"))]
    data = {"name": "Ana", "phone": "999888777", "description": "Un funko de mi perro"}
    assert client.post("/api/quotes", data=data, files=files).status_code == 201
    assert [a[1] for a in sent[-1]] == [PNG + b"a", PNG + b"b"]


class _FakeResponse:
    def __enter__(self):
        return self

    def __exit__(self, *a):
        return False

    def read(self):
        return b"{}"


def test_brevo_is_used_when_configured(monkeypatch):
    import json as _json

    import notify

    calls = []

    def fake_urlopen(req, timeout):
        calls.append((req.full_url, dict(req.header_items()), _json.loads(req.data)))
        return _FakeResponse()

    monkeypatch.setenv("BREVO_API_KEY", "test-brevo-key")
    monkeypatch.setenv("MAIL_FROM", "Ingenia 3Design <pedidos@example.com>")
    monkeypatch.setattr(notify.urllib.request, "urlopen", fake_urlopen)
    notify.send_email("ana@example.com", "Hola", "Texto", [("r.png", b"abc", "image/png")])
    url, headers, body = calls[0]
    assert url == notify.BREVO_URL and headers["Api-key"] == "test-brevo-key"
    assert body["sender"] == {"name": "Ingenia 3Design", "email": "pedidos@example.com"}
    assert body["to"] == [{"email": "ana@example.com"}] and body["attachment"][0]["content"] == "YWJj"


def test_brevo_retries_without_attachments_and_never_raises(monkeypatch):
    import io
    import urllib.error

    import notify

    bodies = []

    def fake_urlopen(req, timeout):
        bodies.append(req.data)
        if len(bodies) == 1:
            raise urllib.error.HTTPError(req.full_url, 400, "bad attachment", {}, io.BytesIO(b""))
        return _FakeResponse()

    monkeypatch.setenv("BREVO_API_KEY", "k")
    monkeypatch.setenv("MAIL_FROM", "x@example.com")
    monkeypatch.setattr(notify.urllib.request, "urlopen", fake_urlopen)
    notify.send_email("a@example.com", "S", "B", [("r.webp", b"x", "image/webp")])
    assert len(bodies) == 2 and b"attachment" not in bodies[1]

    def broken(req, timeout):
        raise OSError("network down")

    monkeypatch.setattr(notify.urllib.request, "urlopen", broken)
    notify.send_email("a@example.com", "S", "B")  # logged, not raised
