"""Avisos: correo (API de Brevo o SMTP) y WhatsApp (Cloud API de Meta). Si no hay credenciales configuradas,
el mensaje solo se escribe en el log del servidor, así nada falla mientras pruebas."""

import base64
import json
import logging
import os
import smtplib
import urllib.error
import urllib.request
from email.message import EmailMessage
from email.utils import parseaddr

log = logging.getLogger("ingenia.notify")


Attachment = tuple[str, bytes, str]  # (file name, content, MIME type)
BREVO_URL = "https://api.brevo.com/v3/smtp/email"


def email_channel() -> str:
    """Which way emails go out: Brevo's HTTPS API, SMTP, or nowhere (only logged)."""
    if os.getenv("BREVO_API_KEY"):
        return "brevo"
    return "smtp" if os.getenv("SMTP_HOST") else "log"


def send_email(to: str, subject: str, body: str, attachments: list[Attachment] | None = None) -> None:
    """Send one email. Never raises: a failed email must not break an order, it is only logged."""
    channel = email_channel()
    if channel == "log" or not to:
        log.warning("CORREO (sin correo configurado) para %s | %s\n%s", to, subject, body)
        return
    try:
        if channel == "brevo":
            send_via_brevo(to, subject, body, attachments)
        else:
            send_via_smtp(to, subject, body, attachments)
    except urllib.error.HTTPError as e:  # Brevo says why it refused: show that, not a long traceback
        reason = e.read().decode(errors="replace")[:300]
        log.error("No se pudo enviar el correo a %s: Brevo respondió %s %s", to, e.code, reason)
    except Exception:
        log.exception("No se pudo enviar el correo a %s", to)


def _sender() -> tuple[str, str]:
    name, address = parseaddr(os.getenv("MAIL_FROM") or os.getenv("SMTP_USER", ""))
    return name or "Ingenia 3Design", address


def send_via_brevo(to: str, subject: str, body: str, attachments: list[Attachment] | None = None) -> None:
    """Brevo's transactional email API over HTTPS (port 443), for hosts that block SMTP ports.

    The sender address in MAIL_FROM must be verified in Brevo. If Brevo refuses the attachments,
    the email is sent again without them so the message itself still arrives.
    """
    name, address = _sender()
    if not address:
        raise RuntimeError("MAIL_FROM is empty: set it to an address verified in Brevo.")
    payload = {
        "sender": {"name": name, "email": address},
        "to": [{"email": to}],
        "subject": subject,
        "textContent": body,
    }
    if attachments:
        payload["attachment"] = [
            {"name": n, "content": base64.b64encode(data).decode()} for n, data, _ in attachments
        ]
    try:
        _post_brevo(payload)
    except urllib.error.HTTPError as e:
        if not attachments or e.code != 400:
            raise
        log.warning("Brevo rechazó los adjuntos (%s); se envía el correo sin ellos.", e.code)
        payload.pop("attachment")
        payload["textContent"] = body + "\n\n(Las imágenes están en el panel de administración.)"
        _post_brevo(payload)


def _post_brevo(payload: dict) -> None:
    req = urllib.request.Request(
        BREVO_URL,
        json.dumps(payload).encode(),
        {
            "api-key": os.getenv("BREVO_API_KEY", ""),
            "Content-Type": "application/json",
            "Accept": "application/json",
        },
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=20) as response:
        response.read()


def send_via_smtp(to: str, subject: str, body: str, attachments: list[Attachment] | None = None) -> None:
    host, port = os.getenv("SMTP_HOST", ""), int(os.getenv("SMTP_PORT", "587"))
    msg = EmailMessage()
    msg["From"] = os.getenv("MAIL_FROM") or os.getenv("SMTP_USER", "")
    msg["To"] = to
    msg["Subject"] = subject
    msg.set_content(body)
    for name, data, mime in attachments or []:
        main, _, sub = mime.partition("/")
        msg.add_attachment(data, maintype=main, subtype=sub, filename=name)
    s = smtplib.SMTP_SSL(host, port, timeout=20) if port == 465 else smtplib.SMTP(host, port, timeout=20)
    with s:
        if port != 465:
            s.starttls()
        if os.getenv("SMTP_USER"):
            s.login(os.getenv("SMTP_USER", ""), os.getenv("SMTP_PASSWORD", ""))
        s.send_message(msg)


def send_whatsapp(text: str) -> None:
    """Mensaje de plantilla (una variable {{1}} en el cuerpo) a OWNER_WHATSAPP, vía WhatsApp Cloud API."""
    token, phone_id, to = (
        os.getenv("WHATSAPP_TOKEN"),
        os.getenv("WHATSAPP_PHONE_ID"),
        os.getenv("OWNER_WHATSAPP"),
    )
    if not (token and phone_id and to):
        log.warning("WHATSAPP (sin Cloud API configurada) al dueño: %s", text)
        return
    body = {
        "messaging_product": "whatsapp",
        "to": to,
        "type": "template",
        "template": {
            "name": os.getenv("WHATSAPP_TEMPLATE", "aviso_ingenia"),
            "language": {"code": "es"},
            "components": [
                {"type": "body", "parameters": [{"type": "text", "text": " | ".join(text.split("\n"))[:900]}]}
            ],
        },
    }
    req = urllib.request.Request(
        f"https://graph.facebook.com/v20.0/{phone_id}/messages",
        json.dumps(body).encode(),
        {"Authorization": f"Bearer {token}", "Content-Type": "application/json"},
    )
    try:
        urllib.request.urlopen(req, timeout=15).read()
    except Exception:
        log.exception("No se pudo enviar el WhatsApp al dueño")


def notify_owner(subject: str, text: str, attachments: list[Attachment] | None = None) -> None:
    """Correo + WhatsApp para la dueña. Cada canal falla por separado sin afectar al otro."""
    send_email(os.getenv("OWNER_EMAIL", ""), subject, text, attachments)
    send_whatsapp(subject + ": " + text)
