import logging
import os
import re
import secrets
import time
import uuid
from contextlib import asynccontextmanager
from datetime import datetime, timedelta, timezone
from decimal import ROUND_HALF_UP, Decimal
from io import BytesIO
from pathlib import Path
from typing import Literal, Optional

from alembic import command as alembic_command
from alembic.config import Config as AlembicConfig
from fastapi import BackgroundTasks, Depends, FastAPI, File, Form, Header, HTTPException, Request, UploadFile
from fastapi.encoders import jsonable_encoder
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, Response
from PIL import Image, ImageOps, UnidentifiedImageError
from pydantic import BaseModel, EmailStr, Field, field_validator
from sqlalchemy import (
    Boolean,
    DateTime,
    ForeignKey,
    Integer,
    LargeBinary,
    Numeric,
    String,
    create_engine,
    func,
    select,
)
from sqlalchemy.engine import make_url
from sqlalchemy.orm import DeclarativeBase, Mapped, Session, mapped_column, relationship, sessionmaker

from notify import notify_owner, send_email
from seed_data import SEED

DEPOSIT_PERCENT = Decimal(os.getenv("DEPOSIT_PERCENT", "50"))
SITE_URL = os.getenv("SITE_URL", "http://localhost:4200").rstrip("/")
PHONE = "941 411 955"
log = logging.getLogger("ingenia")
WEAK_ADMIN_KEYS = {"", "cambia-esta-clave"}  # the panel stays closed until a real key is set in .env
DEV_DOCS = SITE_URL.startswith(
    ("http://localhost", "http://127.0.0.1")
)  # API docs only on a developer machine
PRODUCTION = not DEV_DOCS  # any public SITE_URL means the strict production checks apply
# How many reverse proxies (load balancers) sit in front of the API and append to X-Forwarded-For.
# 0 = ignore the header (local / docker compose). Render, Railway, one Nginx: 1. See docs/DEPLOYMENT.md.
TRUSTED_PROXY_HOPS = max(0, int(os.getenv("TRUSTED_PROXY_HOPS", "0")))
# Largest request body accepted. Quotes carry up to 3 images of 5 MB each, so the default leaves room for that.
MAX_BODY_BYTES = int(float(os.getenv("MAX_BODY_MB", "16")) * 1024 * 1024)
DEFAULT_DB_PASSWORDS = {"", "ingenia", "postgres", "password"}
# Unpaid orders (no receipt, deposit not confirmed) are cancelled after this many hours and their stock returns.
UNPAID_ORDER_HOURS = int(os.getenv("UNPAID_ORDER_HOURS", "48"))
CONFIRM_PROMISE = "Confirmamos tu adelanto el mismo día (lunes a sábado)."
CATEGORIES = ("decoracion", "coleccionables", "articulados", "doglover", "fidget", "personalizados")


def database_url(raw: str) -> str:
    """Hosts like Render hand out postgres:// or postgresql:// URLs; this app talks to Postgres through psycopg 3."""
    for prefix in ("postgres://", "postgresql://"):
        if raw.startswith(prefix):
            return "postgresql+psycopg://" + raw[len(prefix) :]
    return raw


DATABASE_URL = database_url(
    os.getenv("DATABASE_URL", "postgresql+psycopg://ingenia:ingenia@localhost/ingenia")
)


def config_problems(site_url: str, admin_key: str, db_url: str) -> list[str]:
    """Settings that are fine on a laptop but unsafe on the internet. Checked at startup in production."""
    problems = []
    if not site_url.startswith("https://"):
        problems.append("SITE_URL must be the public https:// address of the web shop.")
    if admin_key in WEAK_ADMIN_KEYS or len(admin_key) < 20:
        problems.append("ADMIN_KEY must be a random key of at least 20 characters.")
    url = make_url(db_url)
    if url.get_backend_name() != "sqlite" and (url.password or "") in DEFAULT_DB_PASSWORDS:
        problems.append("DATABASE_URL uses an empty or default database password.")
    return problems


engine = create_engine(DATABASE_URL, pool_pre_ping=True)
SessionLocal = sessionmaker(engine)


class Base(DeclarativeBase):
    pass


def utcnow() -> datetime:
    """Current UTC time as a naive datetime (same format the database columns already use)."""
    return datetime.now(timezone.utc).replace(tzinfo=None)


class Product(Base):
    __tablename__ = "products"
    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(120))
    category: Mapped[str] = mapped_column(String(40))
    description: Mapped[str] = mapped_column(String(400), default="")
    price: Mapped[Decimal] = mapped_column(Numeric(10, 2))  # PEN
    sale_price: Mapped[Optional[Decimal]] = mapped_column(Numeric(10, 2), nullable=True)
    stock: Mapped[int] = mapped_column(Integer, default=0)
    image_url: Mapped[Optional[str]] = mapped_column(String(300), nullable=True)
    featured: Mapped[bool] = mapped_column(Boolean, default=False)
    active: Mapped[bool] = mapped_column(Boolean, default=True)  # hidden products stay in old orders


class Order(Base):
    __tablename__ = "orders"
    id: Mapped[int] = mapped_column(primary_key=True)
    created: Mapped[datetime] = mapped_column(DateTime, default=utcnow)
    name: Mapped[str] = mapped_column(String(120))
    phone: Mapped[str] = mapped_column(String(20))
    email: Mapped[Optional[str]] = mapped_column(String(120), nullable=True)
    delivery: Mapped[str] = mapped_column(String(20))
    address: Mapped[str] = mapped_column(String(200), default="")
    doc_type: Mapped[str] = mapped_column(String(10), default="boleta")  # boleta | factura
    doc_number: Mapped[str] = mapped_column(String(11), default="")  # DNI or RUC
    payment_method: Mapped[str] = mapped_column(String(20))
    status: Mapped[str] = mapped_column(String(20), default="pendiente")
    total: Mapped[Decimal] = mapped_column(Numeric(10, 2))
    deposit: Mapped[Decimal] = mapped_column(Numeric(10, 2), default=0)  # adelanto (50 %)
    token: Mapped[str] = mapped_column(String(32), default="")  # permite al cliente subir su comprobante
    voucher: Mapped[Optional[str]] = mapped_column(String(60), nullable=True)
    notes: Mapped[str] = mapped_column(String(500), default="")
    items: Mapped[list["OrderItem"]] = relationship(cascade="all, delete-orphan")


class OrderItem(Base):
    __tablename__ = "order_items"
    id: Mapped[int] = mapped_column(primary_key=True)
    order_id: Mapped[int] = mapped_column(ForeignKey("orders.id"))
    product_id: Mapped[int] = mapped_column(ForeignKey("products.id"))
    qty: Mapped[int]
    unit_price: Mapped[Decimal] = mapped_column(Numeric(10, 2))


class Quote(Base):
    __tablename__ = "quotes"
    id: Mapped[int] = mapped_column(primary_key=True)
    created: Mapped[datetime] = mapped_column(DateTime, default=utcnow)
    name: Mapped[str] = mapped_column(String(120))
    phone: Mapped[str] = mapped_column(String(20))
    email: Mapped[Optional[str]] = mapped_column(String(120), nullable=True)
    description: Mapped[str] = mapped_column(String(1500))
    files: Mapped[str] = mapped_column(String(300), default="")  # nombres separados por coma
    status: Mapped[str] = mapped_column(String(20), default="nueva")  # nueva | respondida


class Contact(Base):
    __tablename__ = "contacts"
    id: Mapped[int] = mapped_column(primary_key=True)
    created: Mapped[datetime] = mapped_column(DateTime, default=utcnow)
    name: Mapped[str] = mapped_column(String(120))
    phone: Mapped[str] = mapped_column(String(20), default="")
    email: Mapped[Optional[str]] = mapped_column(String(120), nullable=True)
    order_ref: Mapped[str] = mapped_column(String(20), default="")
    message: Mapped[str] = mapped_column(String(1500))


class Upload(Base):
    """Payment receipts and quote photos. Kept in the database (not on disk) so they survive restarts and
    redeploys on hosts without a persistent disk, and are included in every database backup."""

    __tablename__ = "uploads"
    name: Mapped[str] = mapped_column(String(40), primary_key=True)  # <32 hex>.<jpg|png|webp>
    created: Mapped[datetime] = mapped_column(DateTime, default=utcnow)
    data: Mapped[bytes] = mapped_column(LargeBinary)
    public: Mapped[bool] = mapped_column(Boolean, default=False)  # product photos: yes. Receipts: never.


class ProductOut(BaseModel):
    model_config = {"from_attributes": True}
    id: int
    name: str
    category: str
    description: str
    price: Decimal
    sale_price: Optional[Decimal]
    stock: int
    image_url: Optional[str]
    featured: bool


class AdminProductOut(ProductOut):
    active: bool


Money = Field(gt=0, le=99999, max_digits=7, decimal_places=2)


class ProductIn(BaseModel):
    """A new product from the owner's panel."""

    name: str = Field(min_length=2, max_length=120)
    category: Literal[CATEGORIES]
    description: str = Field(default="", max_length=400)
    price: Decimal = Money
    sale_price: Optional[Decimal] = Field(default=None, gt=0, le=99999, max_digits=7, decimal_places=2)
    stock: int = Field(default=0, ge=0, le=9999)
    featured: bool = False
    active: bool = True

    @field_validator("name", "description")
    @classmethod
    def _clean(cls, v):
        if "\x00" in v:
            raise ValueError("El texto contiene caracteres no válidos.")
        return v.strip()


class ProductPatch(BaseModel):
    """Only the fields the owner changed."""

    name: Optional[str] = Field(default=None, min_length=2, max_length=120)
    category: Optional[Literal[CATEGORIES]] = None
    description: Optional[str] = Field(default=None, max_length=400)
    price: Optional[Decimal] = Field(default=None, gt=0, le=99999, max_digits=7, decimal_places=2)
    sale_price: Optional[Decimal] = Field(default=None, gt=0, le=99999, max_digits=7, decimal_places=2)
    clear_sale_price: bool = False
    stock: Optional[int] = Field(default=None, ge=0, le=9999)
    featured: Optional[bool] = None
    active: Optional[bool] = None

    @field_validator("name", "description")
    @classmethod
    def _clean(cls, v):
        if v is not None and "\x00" in v:
            raise ValueError("El texto contiene caracteres no válidos.")
        return v.strip() if v is not None else v


PHONE_HELP = "Escribe tu celular de Perú (9 dígitos) o con código de país, por ejemplo +1 831 555 1234."


def normalize_phone(raw: str) -> str:
    """Return the number as +<country code><number>, digits only after the +.
    Accepts a Peruvian mobile (9 digits starting with 9) or any international number written with its country code."""
    s = raw.strip()
    digits = re.sub(r"\D", "", s)
    if s.startswith("00"):  # 0051 941 411 955  ->  +51 941 411 955
        s, digits = "+", digits[2:]
    if s.startswith("+"):
        if digits.startswith("51"):
            ok = len(digits) == 11 and digits[2] == "9"
        else:
            ok = 8 <= len(digits) <= 15 and not digits.startswith("0")
        if ok:
            return "+" + digits
    elif len(digits) == 9 and digits[0] == "9":
        return "+51" + digits
    elif len(digits) == 11 and digits.startswith("51") and digits[2] == "9":
        return "+" + digits
    raise ValueError(PHONE_HELP)


def short_email(v):
    if v and len(v) > 120:
        raise ValueError("El correo es demasiado largo.")
    return v


class ItemIn(BaseModel):
    product_id: int
    qty: int = Field(ge=1, le=20)


def no_nul(v):
    if isinstance(v, str) and "\x00" in v:
        raise ValueError("El texto contiene caracteres no válidos.")
    return v


class OrderIn(BaseModel):
    # Every text field has a maximum that matches its database column, so long input is a clear 422, never a 500.
    name: str = Field(min_length=2, max_length=120)
    phone: str = Field(min_length=5, max_length=40)
    email: Optional[EmailStr] = None
    delivery: Literal["recojo", "delivery_arequipa", "agencia"]
    address: str = Field(default="", max_length=200)
    doc_type: Literal["boleta", "factura"] = "boleta"
    doc_number: str = Field(default="", max_length=11)
    payment_method: Literal["yape", "plin", "transferencia"]
    notes: str = Field(default="", max_length=500)
    items: list[ItemIn] = Field(min_length=1, max_length=50)

    @field_validator("*", mode="before")
    @classmethod
    def _no_nul(cls, v):
        return no_nul(v)

    @field_validator("phone")
    @classmethod
    def _phone(cls, v):
        return normalize_phone(v)

    @field_validator("email")
    @classmethod
    def _email(cls, v):
        return short_email(v)

    @field_validator("doc_number")
    @classmethod
    def _doc(cls, v):
        if v and not v.isdigit():
            raise ValueError("El documento solo debe tener números.")
        return v


def run_migrations() -> None:
    """Bring the database schema up to date (see api/migrations). Safe on new and existing databases."""
    cfg = AlembicConfig()
    cfg.set_main_option("script_location", str(Path(__file__).parent / "migrations"))
    with engine.begin() as connection:
        cfg.attributes["connection"] = connection
        alembic_command.upgrade(cfg, "head")


def seed_products() -> None:
    """Load the sample catalog into an empty database, once. After that the owner manages products in /admin,
    so renamed or hidden products are never brought back."""
    with SessionLocal() as s:
        if s.scalar(select(func.count()).select_from(Product)):
            return
        s.add_all(
            Product(name=n, category=c, price=p, sale_price=sp, stock=st, image_url=img, featured=f)
            for n, c, p, sp, st, img, f in SEED
        )
        s.commit()


@asynccontextmanager
async def lifespan(_: FastAPI):
    if PRODUCTION:
        problems = config_problems(SITE_URL, os.getenv("ADMIN_KEY", ""), DATABASE_URL)
        for problem in problems:
            log.error("Unsafe production setting: %s", problem)
        if problems:
            raise RuntimeError("Refusing to start with unsafe production settings (see the errors above).")
    elif os.getenv("ADMIN_KEY", "") in WEAK_ADMIN_KEYS:
        log.warning(
            "ADMIN_KEY is empty or still the placeholder: the /admin panel is closed. Set a real key in .env."
        )
    run_migrations()
    seed_products()
    yield


app = FastAPI(
    title="Ingenia 3Design",
    lifespan=lifespan,
    redoc_url=None,
    docs_url="/docs" if DEV_DOCS else None,
    openapi_url="/openapi.json" if DEV_DOCS else None,
)


class BodySizeLimit:
    """Reject request bodies larger than MAX_BODY_BYTES before they are read into memory or onto disk."""

    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http":
            return await self.app(scope, receive, send)
        limit_bytes = MAX_BODY_BYTES
        declared = dict(scope["headers"]).get(b"content-length", b"")
        if declared.isdigit() and int(declared) > limit_bytes:
            return await self.reject(send)
        received, too_large, replaced = 0, False, False

        async def counted_receive():
            nonlocal received, too_large
            if too_large:
                return {"type": "http.disconnect"}
            message = await receive()
            if message["type"] == "http.request":
                received += len(message.get("body", b""))
                if received > limit_bytes:  # also catches bodies sent without a Content-Length
                    too_large = True
                    return {"type": "http.disconnect"}  # stop reading; the app gives up on the request
            return message

        async def guarded_send(message):
            nonlocal replaced
            if too_large:  # whatever the app answered (often a 400), the visitor gets a clear 413
                if not replaced:
                    replaced = True
                    await self.reject(send)
                return
            await send(message)

        try:
            await self.app(scope, counted_receive, guarded_send)
        except Exception:
            if not too_large:  # a real error: let the normal error handling deal with it
                raise
        if too_large and not replaced:
            await self.reject(send)

    @staticmethod
    async def reject(send):
        body = b'{"detail":"El env\xc3\xado es demasiado grande."}'
        headers = [(b"content-type", b"application/json"), (b"content-length", str(len(body)).encode())]
        await send({"type": "http.response.start", "status": 413, "headers": headers})
        await send({"type": "http.response.body", "body": body})


app.add_middleware(BodySizeLimit)
app.add_middleware(
    CORSMiddleware,
    # Production: only the shop itself may call the API from a browser. Development also allows ng serve.
    allow_origins=[SITE_URL] + ([] if PRODUCTION else ["http://localhost:4200"]),
    allow_methods=["GET", "POST", "PATCH"],
    allow_headers=["Content-Type", "X-Admin-Key", "X-Order-Token"],
)


@app.middleware("http")
async def security_headers(request: Request, call_next):
    response = await call_next(request)
    response.headers.setdefault("X-Content-Type-Options", "nosniff")
    response.headers.setdefault("X-Frame-Options", "DENY")
    response.headers.setdefault("Referrer-Policy", "no-referrer")
    if request.url.path.startswith("/api/admin"):
        response.headers.setdefault("Cache-Control", "no-store")
    if PRODUCTION:
        response.headers.setdefault("Strict-Transport-Security", "max-age=31536000")
    return response


@app.exception_handler(RequestValidationError)
async def friendly_validation_errors(_: Request, exc: RequestValidationError):
    """Our own Spanish messages (raised as ValueError) are returned as plain text the web app can show as-is."""
    custom = [e for e in exc.errors() if e.get("type") == "value_error"]
    detail = custom[0]["msg"].removeprefix("Value error, ") if custom else jsonable_encoder(exc.errors())
    return JSONResponse(status_code=422, content={"detail": detail})


def db():
    with SessionLocal() as s:
        yield s


@app.get("/api/products", response_model=list[ProductOut])
def products(
    bg: BackgroundTasks,
    category: Optional[str] = None,
    offers: bool = False,
    featured: bool = False,
    s: Session = Depends(db),
):
    expire_unpaid_orders(s, bg)
    q = select(Product).where(Product.active.is_(True)).order_by(Product.id)
    if category:
        q = q.where(Product.category == category)
    if offers:
        q = q.where(Product.sale_price.is_not(None))
    if featured:
        q = q.where(Product.featured.is_(True))
    return s.scalars(q).all()


S2 = Decimal("0.01")


def money(n) -> str:
    return f"S/ {Decimal(n):.2f}"


METHOD = {"yape": "Yape", "plin": "Plin", "transferencia": "transferencia bancaria"}
STATE = {
    "pendiente": "pendiente de adelanto",
    "adelanto_pagado": "adelanto recibido",
    "pagado": "pagado completo",
    "cancelado": "cancelado",
}


def pay_info(method: str) -> str:
    if method == "transferencia":
        return os.getenv("BANK_INFO") or "Te enviaremos los datos de la cuenta por WhatsApp."
    holder = os.getenv("YAPE_NAME", "").strip()  # the account holder's name, set in .env (never in the code)
    return f"{METHOD[method]} al {PHONE}" + (f" a nombre de {holder}." if holder else ".")


def client_ip(request: Request) -> str:
    """The visitor's IP, used for rate limits and the admin lockout.

    Behind TRUSTED_PROXY_HOPS proxies, each proxy appends the address it saw to X-Forwarded-For, so the
    real visitor is that many entries from the right. Entries further left were written by the visitor and
    can be faked, so they are never used.
    """
    peer = request.client.host if request.client else "?"
    if TRUSTED_PROXY_HOPS == 0:
        return peer
    chain = [h.strip() for h in request.headers.get("x-forwarded-for", "").split(",") if h.strip()]
    if not chain:
        return peer
    return chain[-min(TRUSTED_PROXY_HOPS, len(chain))][:64]


_hits: dict[str, list[float]] = {}


def limit(request: Request, n: int = 10, per: int = 3600):
    """Allow at most n requests per `per` seconds from one IP to one endpoint (every endpoint has its own counter)."""
    route = request.scope.get("route")
    key = f"{client_ip(request)}|{getattr(route, 'path', request.url.path)}"
    now = time.time()
    recent = [t for t in _hits.get(key, []) if now - t < per]
    if len(recent) >= n:
        _hits[key] = recent
        raise HTTPException(429, "Demasiados envíos. Inténtalo de nuevo más tarde.")
    _hits[key] = recent + [now]
    if len(_hits) > 5000:  # keep memory bounded: forget visitors that have been quiet for a while
        for k in [k for k, v in _hits.items() if not v or now - v[-1] >= per]:
            del _hits[k]


ADMIN_MAX_FAILS, ADMIN_LOCK_SECONDS = 10, 900
_admin_fails: dict[str, list[float]] = {}


def admin(request: Request, x_admin_key: str = Header(default="")):
    """Owner panel guard: header key, constant-time comparison, locked for 15 minutes after 10 wrong tries from one IP."""
    ip, now = client_ip(request), time.time()
    fails = [t for t in _admin_fails.get(ip, []) if now - t < ADMIN_LOCK_SECONDS]
    if len(fails) >= ADMIN_MAX_FAILS:
        _admin_fails[ip] = fails
        raise HTTPException(429, "Demasiados intentos fallidos. Espera 15 minutos.")
    key = os.getenv("ADMIN_KEY", "")
    if key in WEAK_ADMIN_KEYS or not secrets.compare_digest(
        x_admin_key.encode(), key.encode()
    ):  # bytes: non-ASCII input must not crash
        _admin_fails[ip] = fails + [now]
        log.warning("Wrong admin key from %s (%d recent failures)", ip, len(fails) + 1)
        raise HTTPException(401, "Clave incorrecta")


MAGIC = [(b"\xff\xd8\xff", "jpg", "image/jpeg"), (b"\x89PNG\r\n\x1a\n", "png", "image/png")]
MIME = {"jpg": "image/jpeg", "png": "image/png", "webp": "image/webp"}


async def save_image(f: UploadFile, s: Session) -> str:
    """Check that the upload is a real JPG/PNG/WEBP under 5 MB and add it to the session under a random name."""
    data = await f.read(5 * 1024 * 1024 + 1)
    if len(data) > 5 * 1024 * 1024:
        raise HTTPException(413, "Cada imagen debe pesar menos de 5 MB.")
    ext = next(
        (e for sig, e, _ in MAGIC if data.startswith(sig)),
        "webp" if data[:4] == b"RIFF" and data[8:12] == b"WEBP" else None,
    )
    if not ext:
        raise HTTPException(422, "Solo se aceptan imágenes JPG, PNG o WEBP.")
    name = f"{uuid.uuid4().hex}.{ext}"
    s.add(Upload(name=name, data=data))
    return name


def attach(s: Session, name: str):
    """An uploaded image as an email attachment: (file name, bytes, MIME type)."""
    return (name, s.get(Upload, name).data, MIME[name.rsplit(".", 1)[1]])


@app.get("/api/config")
def config():
    return {
        "deposit_percent": int(DEPOSIT_PERCENT),
        "phone": PHONE,
        "unpaid_order_hours": UNPAID_ORDER_HOURS,
        "confirm_promise": CONFIRM_PROMISE,
    }


def order_lines(o: Order, s: Session) -> str:
    return "\n".join(
        f"  {i.qty} × {s.get(Product, i.product_id).name} ({money(i.unit_price)})" for i in o.items
    )


@app.post("/api/orders", status_code=201)
def create_order(data: OrderIn, bg: BackgroundTasks, request: Request, s: Session = Depends(db)):
    limit(request, 20)
    if data.doc_type == "factura" and not (len(data.doc_number) == 11 and data.doc_number.isdigit()):
        raise HTTPException(422, "Para factura ingresa un RUC de 11 dígitos.")
    if data.delivery != "recojo" and not data.address.strip():
        raise HTTPException(422, "Ingresa la dirección o la agencia de envío.")
    order, total = (
        Order(**data.model_dump(exclude={"items"}), total=0, token=secrets.token_hex(16)),
        Decimal(0),
    )
    for it in data.items:  # prices and stock always come from the database, never from the browser
        p = s.get(Product, it.product_id, with_for_update=True)
        if not p or not p.active:
            raise HTTPException(409, "Uno de los productos ya no está disponible. Actualiza la página.")
        if p.stock < it.qty:
            raise HTTPException(409, f"Sin stock suficiente: {p.name}")
        price = p.sale_price or p.price
        p.stock -= it.qty
        total += price * it.qty
        order.items.append(OrderItem(product_id=p.id, qty=it.qty, unit_price=price))
    order.total = total
    order.deposit = (total * DEPOSIT_PERCENT / 100).quantize(S2, ROUND_HALF_UP)
    s.add(order)
    s.commit()
    info, dep, bal = pay_info(data.payment_method), order.deposit, order.total - order.deposit
    if order.email:
        bg.add_task(
            send_email,
            order.email,
            f"Recibimos tu pedido #{order.id} | Ingenia 3Design",
            f"Hola {order.name},\n\n¡Gracias por tu pedido #{order.id}!\n\n{order_lines(order, s)}\n\nTotal: {money(total)}\n"
            f"Para empezar a prepararlo, paga el adelanto del {int(DEPOSIT_PERCENT)} %: {money(dep)}.\n"
            f"Paga por {info}\nEl saldo ({money(bal)}) se paga al recibir o antes del envío.\n\n"
            f"Después de pagar, envía la captura del comprobante por WhatsApp al {PHONE} o súbela en la página de tu pedido:\n"
            f"{order_link(order)}\n\n{CONFIRM_PROMISE} Si no recibimos el adelanto en {UNPAID_ORDER_HOURS} horas, "
            f"el pedido se cancela y los productos vuelven a estar disponibles.\n\nIngenia 3Design",
        )
    bg.add_task(
        notify_owner,
        f"Pedido nuevo #{order.id}",
        f"{order.name}, cel. {order.phone}. Total {money(total)}, adelanto {money(dep)} por {METHOD[data.payment_method]}.\n{order_lines(order, s)}\nEntrega: {order.delivery}. Revisa: {SITE_URL}/admin",
    )
    return {
        "id": order.id,
        "token": order.token,
        "total": total,
        "deposit": dep,
        "balance": bal,
        "status": order.status,
        "pay_info": info,
        "link": order_link(order),
    }


def order_link(o: Order) -> str:
    """The customer's private page for one order (works without logging in; the token is the key)."""
    return f"{SITE_URL}/pedido/{o.id}?t={o.token}"


def find_order(s: Session, oid: int, token: str) -> Order:
    o = s.get(Order, oid)
    if not o or not secrets.compare_digest(token.encode(), (o.token or "x").encode()):
        raise HTTPException(404, "Pedido no encontrado")
    return o


@app.get("/api/orders/{oid}")
def order_page(
    oid: int,
    request: Request,
    bg: BackgroundTasks,
    x_order_token: str = Header(default=""),
    s: Session = Depends(db),
):
    """What the customer sees on /pedido/<id>. The token travels in a header so it never appears in server logs."""
    limit(request, 120)
    expire_unpaid_orders(s, bg)
    o = find_order(s, oid, x_order_token)
    waiting = o.status == "pendiente" and not o.voucher
    return {
        "id": o.id,
        "created": o.created,
        "first_name": o.name.split()[0],
        "status": o.status,
        "status_label": STATE[o.status],
        "items": [
            {"name": s.get(Product, i.product_id).name, "qty": i.qty, "unit_price": i.unit_price}
            for i in o.items
        ],
        "total": o.total,
        "deposit": o.deposit,
        "balance": o.total - o.deposit,
        "payment_method": o.payment_method,
        "pay_info": pay_info(o.payment_method),
        "delivery": o.delivery,
        "has_voucher": bool(o.voucher),
        "has_email": bool(o.email),
        "expires_at": (o.created + timedelta(hours=UNPAID_ORDER_HOURS)).isoformat() + "Z"
        if waiting
        else None,
        "confirm_promise": CONFIRM_PROMISE,
    }


_last_expiry_check = 0.0


def expire_unpaid_orders(s: Session, bg: Optional[BackgroundTasks] = None, force: bool = False) -> int:
    """Cancel orders that waited longer than UNPAID_ORDER_HOURS without a receipt, and return their stock.

    Runs at most every 5 minutes, piggybacking on normal traffic (no scheduler needed). Orders with a receipt
    are left alone: the owner still has to look at them.
    """
    global _last_expiry_check
    now = time.time()
    if not force and now - _last_expiry_check < 300:
        return 0
    _last_expiry_check = now
    cutoff = utcnow() - timedelta(hours=UNPAID_ORDER_HOURS)
    stale = s.scalars(
        select(Order)
        .where(Order.status == "pendiente", Order.voucher.is_(None), Order.created < cutoff)
        .with_for_update(skip_locked=True)
    ).all()
    for o in stale:
        for i in o.items:
            s.get(Product, i.product_id).stock += i.qty
        o.status = "cancelado"
        note = f"Cancelado automáticamente: sin adelanto en {UNPAID_ORDER_HOURS} h."
        o.notes = (f"{o.notes} | {note}" if o.notes else note)[:500]
        if o.email and bg is not None:
            bg.add_task(
                send_email,
                o.email,
                f"Tu pedido #{o.id} fue cancelado | Ingenia 3Design",
                f"Hola {o.name},\n\nComo no recibimos el adelanto en {UNPAID_ORDER_HOURS} horas, cancelamos tu pedido "
                f"#{o.id} y los productos volvieron a estar disponibles.\nSi ya pagaste o aún lo quieres, escríbenos por "
                f"WhatsApp al {PHONE} y lo vemos.\n\nIngenia 3Design",
            )
    if stale:
        s.commit()
        log.info("Cancelled %d unpaid order(s) older than %d h", len(stale), UNPAID_ORDER_HOURS)
    return len(stale)


@app.post("/api/orders/{oid}/comprobante")
async def upload_voucher(
    oid: int,
    request: Request,
    bg: BackgroundTasks,
    token: str = Form(),
    file: UploadFile = File(),
    s: Session = Depends(db),
):
    limit(request)
    o = find_order(s, oid, token)
    if o.status == "cancelado":
        raise HTTPException(409, f"Este pedido fue cancelado. Escríbenos por WhatsApp al {PHONE} y lo vemos.")
    if o.status != "pendiente":
        raise HTTPException(409, "Este pedido ya no acepta comprobantes. Escríbenos por WhatsApp.")
    previous, o.voucher = o.voucher, await save_image(file, s)
    if previous and (old := s.get(Upload, previous)):
        s.delete(old)  # don't keep replaced screenshots
    s.commit()
    bg.add_task(
        notify_owner,
        f"Comprobante del pedido #{o.id}",
        f"{o.name} subió su comprobante (adelanto {money(o.deposit)}). Confírmalo en {SITE_URL}/admin",
        [attach(s, o.voucher)],
    )
    return {"ok": True}


@app.post("/api/quotes", status_code=201)
async def create_quote(
    request: Request,
    bg: BackgroundTasks,
    name: str = Form(min_length=2, max_length=120),
    phone: str = Form(min_length=5, max_length=40),
    email: str = Form(default=""),
    description: str = Form(min_length=5, max_length=1500),
    files: list[UploadFile] = File(default=[]),
    s: Session = Depends(db),
):
    limit(request, 6)
    if any("\x00" in x for x in (name, phone, email, description)):
        raise HTTPException(422, "El texto contiene caracteres no válidos.")
    try:
        phone = normalize_phone(phone)
    except ValueError as e:
        raise HTTPException(422, str(e)) from None
    files = [f for f in files if f.filename]
    if len(files) > 3:
        raise HTTPException(422, "Puedes subir hasta 3 imágenes.")
    if email and (len(email) > 120 or not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", email)):
        raise HTTPException(422, "Correo no válido.")
    names = [await save_image(f, s) for f in files]
    q = Quote(name=name, phone=phone, email=email or None, description=description, files=",".join(names))
    s.add(q)
    s.commit()
    if q.email:
        bg.add_task(
            send_email,
            q.email,
            "Recibimos tu solicitud de cotización | Ingenia 3Design",
            f"Hola {name},\n\nRecibimos tu solicitud de cotización #{q.id}. Revisaremos tu referencia y te escribiremos por WhatsApp al número que dejaste ({phone}).\n\nIngenia 3Design",
        )
    bg.add_task(
        notify_owner,
        f"Cotización nueva #{q.id}",
        f"{name}, cel. {phone}. Pide: {description[:300]}. {len(names)} imagen(es). Revisa: {SITE_URL}/admin",
        [attach(s, n) for n in names],
    )
    return {"id": q.id}


class ContactIn(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    email: Optional[EmailStr] = None
    phone: str = Field(default="", max_length=40)
    order_ref: str = Field(default="", max_length=20)
    message: str = Field(min_length=5, max_length=1500)

    @field_validator("*", mode="before")
    @classmethod
    def _no_nul(cls, v):
        return no_nul(v)

    @field_validator("phone")
    @classmethod
    def _phone(cls, v):
        return normalize_phone(v) if v.strip() else ""

    @field_validator("email")
    @classmethod
    def _email(cls, v):
        return short_email(v)


@app.post("/api/contact", status_code=201)
def contact(data: ContactIn, bg: BackgroundTasks, request: Request, s: Session = Depends(db)):
    limit(request, 6)
    if not data.email and not data.phone:
        raise HTTPException(422, "Déjanos tu correo o tu celular para poder responderte.")
    c = Contact(**data.model_dump())
    s.add(c)
    s.commit()
    bg.add_task(
        notify_owner,
        f"Mensaje nuevo #{c.id}",
        f"{c.name}. Cel. {c.phone or '-'}, correo {c.email or '-'}"
        + (f", pedido {c.order_ref}" if c.order_ref else "")
        + f". Dice: {c.message[:300]}. Revisa: {SITE_URL}/admin",
    )
    if c.email:
        bg.add_task(
            send_email,
            c.email,
            "Recibimos tu mensaje | Ingenia 3Design",
            f"Hola {c.name},\n\nRecibimos tu mensaje y te responderemos lo antes posible.\n\nIngenia 3Design",
        )
    return {"id": c.id}


# ---------- Panel de la dueña (header X-Admin-Key) ----------
class StatusIn(BaseModel):
    status: str


@app.get("/api/admin/orders", dependencies=[Depends(admin)])
def admin_orders(bg: BackgroundTasks, s: Session = Depends(db)):
    expire_unpaid_orders(s, bg)
    return [
        {
            "id": o.id,
            "created": o.created,
            "name": o.name,
            "phone": o.phone,
            "email": o.email,
            "delivery": o.delivery,
            "address": o.address,
            "doc_type": o.doc_type,
            "doc_number": o.doc_number,
            "payment_method": o.payment_method,
            "status": o.status,
            "total": o.total,
            "deposit": o.deposit,
            "voucher": o.voucher,
            "notes": o.notes,
            "link": order_link(o),
            "items": [
                {"name": s.get(Product, i.product_id).name, "qty": i.qty, "unit_price": i.unit_price}
                for i in o.items
            ],
        }
        for o in s.scalars(select(Order).order_by(Order.id.desc()))
    ]


@app.patch("/api/admin/orders/{oid}/estado", dependencies=[Depends(admin)])
def order_status(oid: int, data: StatusIn, bg: BackgroundTasks, s: Session = Depends(db)):
    if data.status not in STATE:
        raise HTTPException(422, "Estado no válido")
    o = s.get(Order, oid)
    if not o:
        raise HTTPException(404)
    if o.status == data.status:
        return {"id": o.id, "status": o.status}
    if o.status == "cancelado":
        raise HTTPException(409, "Un pedido cancelado no se puede reactivar.")
    if data.status == "cancelado":
        for i in o.items:
            s.get(Product, i.product_id).stock += i.qty  # devuelve el stock
    o.status = data.status
    s.commit()
    if o.email and data.status == "adelanto_pagado":
        bg.add_task(
            send_email,
            o.email,
            f"Confirmamos tu adelanto | Pedido #{o.id}",
            f"Hola {o.name},\n\nConfirmamos tu adelanto de {money(o.deposit)}. Ya estamos preparando tu pedido #{o.id}.\n"
            f"Saldo pendiente: {money(o.total - o.deposit)}.\nTe escribiremos por WhatsApp para coordinar la entrega.\n\nIngenia 3Design",
        )
    if o.email and data.status == "pagado":
        bg.add_task(
            send_email,
            o.email,
            f"Pago completo | Pedido #{o.id}",
            f"Hola {o.name},\n\nRecibimos el pago completo de tu pedido #{o.id} ({money(o.total)}). ¡Gracias por tu compra!\n\nIngenia 3Design",
        )
    return {"id": o.id, "status": o.status}


@app.get("/api/admin/quotes", dependencies=[Depends(admin)])
def admin_quotes(s: Session = Depends(db)):
    return [
        {
            "id": q.id,
            "created": q.created,
            "name": q.name,
            "phone": q.phone,
            "email": q.email,
            "description": q.description,
            "files": [f for f in q.files.split(",") if f],
            "status": q.status,
        }
        for q in s.scalars(select(Quote).order_by(Quote.id.desc()))
    ]


@app.patch("/api/admin/quotes/{qid}/estado", dependencies=[Depends(admin)])
def quote_status(qid: int, data: StatusIn, s: Session = Depends(db)):
    q = s.get(Quote, qid)
    if not q or data.status not in ("nueva", "respondida"):
        raise HTTPException(404)
    q.status = data.status
    s.commit()
    return {"id": q.id, "status": q.status}


@app.get("/api/admin/files/{name}", dependencies=[Depends(admin)])
def admin_file(name: str, s: Session = Depends(db)):
    upload = s.get(Upload, name) if re.fullmatch(r"[0-9a-f]{32}\.(jpg|png|webp)", name) else None
    if not upload:
        raise HTTPException(404)
    return Response(upload.data, media_type=MIME[name.rsplit(".", 1)[1]])


# ---------- Productos (panel de la dueña) ----------
PRODUCT_PHOTO_MAX = 12 * 1024 * 1024  # phone photos are big; they are shrunk before saving
PRODUCT_PHOTO_SIDE = 1600
Image.MAX_IMAGE_PIXELS = 50_000_000  # refuse "decompression bomb" images


def product_photo(data: bytes) -> bytes:
    """Turn a phone photo into a web-friendly WEBP: upright, at most 1600 px, no EXIF (so no GPS location)."""
    try:
        with Image.open(BytesIO(data)) as img:
            if img.format not in ("JPEG", "PNG", "WEBP", "MPO"):
                raise UnidentifiedImageError
            img = ImageOps.exif_transpose(img)
            img.thumbnail((PRODUCT_PHOTO_SIDE, PRODUCT_PHOTO_SIDE))
            out = BytesIO()
            img.convert("RGB").save(out, "WEBP", quality=82, method=4)
            return out.getvalue()
    except (UnidentifiedImageError, Image.DecompressionBombError, OSError, SyntaxError):
        raise HTTPException(422, "Solo se aceptan fotos JPG, PNG o WEBP.") from None


@app.get("/api/admin/products", response_model=list[AdminProductOut], dependencies=[Depends(admin)])
def admin_products(s: Session = Depends(db)):
    return s.scalars(select(Product).order_by(Product.id.desc())).all()


def check_prices(price: Decimal, sale_price: Optional[Decimal]) -> None:
    if sale_price is not None and sale_price >= price:
        raise HTTPException(422, "El precio de oferta debe ser menor que el precio normal.")


@app.post(
    "/api/admin/products", status_code=201, response_model=AdminProductOut, dependencies=[Depends(admin)]
)
def admin_create_product(data: ProductIn, s: Session = Depends(db)):
    check_prices(data.price, data.sale_price)
    p = Product(**data.model_dump(), image_url=None)
    s.add(p)
    s.commit()
    return p


@app.patch("/api/admin/products/{pid}", response_model=AdminProductOut, dependencies=[Depends(admin)])
def admin_update_product(pid: int, data: ProductPatch, s: Session = Depends(db)):
    p = s.get(Product, pid)
    if not p:
        raise HTTPException(404)
    changes = data.model_dump(exclude_unset=True, exclude={"clear_sale_price"})
    if data.clear_sale_price:
        changes["sale_price"] = None
    price = changes.get("price", p.price)
    check_prices(price, changes["sale_price"] if "sale_price" in changes else p.sale_price)
    for field, value in changes.items():
        setattr(p, field, value)
    s.commit()
    return p


@app.post("/api/admin/products/{pid}/foto", response_model=AdminProductOut, dependencies=[Depends(admin)])
async def admin_product_photo(pid: int, file: UploadFile = File(), s: Session = Depends(db)):
    p = s.get(Product, pid)
    if not p:
        raise HTTPException(404)
    data = await file.read(PRODUCT_PHOTO_MAX + 1)
    if len(data) > PRODUCT_PHOTO_MAX:
        raise HTTPException(413, "La foto debe pesar menos de 12 MB.")
    name = f"{uuid.uuid4().hex}.webp"
    s.add(Upload(name=name, data=product_photo(data), public=True))
    old = p.image_url or ""
    p.image_url = f"/api/images/{name}"
    if old.startswith("/api/images/") and (previous := s.get(Upload, old.removeprefix("/api/images/"))):
        s.delete(previous)  # the replaced photo is no longer used anywhere
    s.commit()
    return p


@app.get("/api/images/{name}")
def public_image(name: str, s: Session = Depends(db)):
    """Product photos uploaded in /admin. Only images marked public: receipts and quote photos never come out here."""
    upload = s.get(Upload, name) if re.fullmatch(r"[0-9a-f]{32}\.webp", name) else None
    if not upload or not upload.public:
        raise HTTPException(404)
    return Response(
        upload.data, media_type="image/webp", headers={"Cache-Control": "public, max-age=31536000, immutable"}
    )


@app.get("/api/admin/contacts", dependencies=[Depends(admin)])
def admin_contacts(s: Session = Depends(db)):
    return [
        {
            "id": c.id,
            "created": c.created,
            "name": c.name,
            "phone": c.phone,
            "email": c.email,
            "order_ref": c.order_ref,
            "message": c.message,
        }
        for c in s.scalars(select(Contact).order_by(Contact.id.desc()))
    ]
