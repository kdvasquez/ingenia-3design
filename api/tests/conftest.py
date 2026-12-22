"""Test setup: a throw-away SQLite database and upload folder, created before the app is imported."""

import os
import tempfile

_tmp = tempfile.mkdtemp(prefix="ingenia-tests-")
os.environ["DATABASE_URL"] = f"sqlite:///{_tmp}/test.db"
os.environ["UPLOAD_DIR"] = f"{_tmp}/uploads"
os.environ["ADMIN_KEY"] = "test-admin-key"
os.environ["DEPOSIT_PERCENT"] = "50"
for var in (
    "BREVO_API_KEY",
    "SMTP_HOST",
    "OWNER_EMAIL",
    "WHATSAPP_TOKEN",
    "WHATSAPP_PHONE_ID",
    "OWNER_WHATSAPP",
):
    os.environ.pop(var, None)  # never send real emails or WhatsApp messages from tests

import pytest
from fastapi.testclient import TestClient

import main

ADMIN = {"X-Admin-Key": "test-admin-key"}
PNG = b"\x89PNG\r\n\x1a\n" + b"\x00" * 64  # starts with the real PNG signature


@pytest.fixture(scope="session")
def client():
    with TestClient(main.app) as c:  # entering the context runs migrations and seeding
        yield c


@pytest.fixture(autouse=True)
def reset_rate_limits():
    main._hits.clear()
    main._admin_fails.clear()
    yield


@pytest.fixture
def product(client):
    """A product with plenty of stock, with its current stock readable through the API."""
    with main.SessionLocal() as s:
        p = main.Product(
            name=f"Test {os.urandom(4).hex()}", category="decoracion", price=40, sale_price=None, stock=5
        )
        s.add(p)
        s.commit()
        return {"id": p.id, "price": 40}


def order_body(product_id, qty=1, **over):
    body = {
        "name": "Ana Prueba",
        "phone": "999888777",
        "delivery": "recojo",
        "payment_method": "yape",
        "items": [{"product_id": product_id, "qty": qty}],
    }
    body.update(over)
    return body


def stock_of(product_id):
    with main.SessionLocal() as s:
        return s.get(main.Product, product_id).stock
