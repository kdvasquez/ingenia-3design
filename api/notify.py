"""Avisos: correo (SMTP) y WhatsApp (Cloud API de Meta). Si no hay credenciales configuradas,
el mensaje solo se escribe en el log del servidor, así nada falla mientras pruebas."""

import json
import logging
import os
import smtplib
import urllib.request
from email.message import EmailMessage

log = logging.getLogger("ingenia.notify")


def send_email(
    to: str, subject: str, body: str, attachments: list[tuple[str, bytes, str]] | None = None
) -> None:
    host = os.getenv("SMTP_HOST")
    if not host or not to:
        log.warning("CORREO (sin SMTP configurado) para %s | %s\n%s", to, subject, body)
        return
    msg = EmailMessage()
    msg["From"] = os.getenv("MAIL_FROM") or os.getenv("SMTP_USER", "")
    msg["To"] = to
    msg["Subject"] = subject
    msg.set_content(body)
    for name, data, mime in attachments or []:
        main, _, sub = mime.partition("/")
        msg.add_attachment(data, maintype=main, subtype=sub, filename=name)
    port = int(os.getenv("SMTP_PORT", "587"))
    try:
        if port == 465:
            s = smtplib.SMTP_SSL(host, port, timeout=20)
        else:
            s = smtplib.SMTP(host, port, timeout=20)
            s.starttls()
        with s:
            if os.getenv("SMTP_USER"):
                s.login(os.getenv("SMTP_USER", ""), os.getenv("SMTP_PASSWORD", ""))
            s.send_message(msg)
    except Exception:
        log.exception("No se pudo enviar el correo a %s", to)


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


def notify_owner(subject: str, text: str, attachments: list[tuple[str, bytes, str]] | None = None) -> None:
    """Correo + WhatsApp para la dueña. Cada canal falla por separado sin afectar al otro."""
    send_email(os.getenv("OWNER_EMAIL", ""), subject, text, attachments)
    send_whatsapp(subject + ": " + text)
