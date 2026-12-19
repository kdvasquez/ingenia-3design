"""Send one test email with the SMTP settings from .env and show exactly what went wrong, if anything.

docker compose run --rm api python send_test_email.py you@example.com
"""

import os
import smtplib
import sys
from email.message import EmailMessage

to = sys.argv[1] if len(sys.argv) > 1 else os.getenv("OWNER_EMAIL", "")
host, port = os.getenv("SMTP_HOST", ""), int(os.getenv("SMTP_PORT", "587"))
user, password = os.getenv("SMTP_USER", ""), os.getenv("SMTP_PASSWORD", "")

if not host:
    sys.exit(
        "SMTP_HOST is empty. Open .env, fill in the EMAIL lines, remove the leading '#' and restart Docker."
    )
if not to:
    sys.exit("Tell me where to send it:  python send_test_email.py you@example.com")

msg = EmailMessage()
msg["From"] = os.getenv("MAIL_FROM") or user
msg["To"] = to
msg["Subject"] = "Prueba de correo | Ingenia 3Design"
msg.set_content("Si lees esto, el correo de la tienda está funcionando.")

try:
    server = smtplib.SMTP_SSL(host, port, timeout=20) if port == 465 else smtplib.SMTP(host, port, timeout=20)
    with server:
        if port != 465:
            server.starttls()
        if user:
            server.login(user, password)
        server.send_message(msg)
except smtplib.SMTPAuthenticationError:
    sys.exit(
        "Login refused. With Gmail you need an App Password (not your normal password) and 2-Step Verification on."
    )
except Exception as e:
    sys.exit(f"Could not send: {type(e).__name__}: {e}")
print(f"Sent to {to}. Check the inbox (and the spam folder).")
