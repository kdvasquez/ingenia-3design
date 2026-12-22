"""Send one test email with the settings from .env (Brevo or SMTP) and show exactly what went wrong.

Locally:     docker compose run --rm api python send_test_email.py you@example.com
On Render:   open the API's Shell tab and run  python send_test_email.py you@example.com
"""

import os
import smtplib
import sys
import urllib.error

from notify import email_channel, send_via_brevo, send_via_smtp

to = sys.argv[1] if len(sys.argv) > 1 else os.getenv("OWNER_EMAIL", "")
if not to:
    sys.exit("Tell me where to send it:  python send_test_email.py you@example.com")
channel = email_channel()
if channel == "log":
    sys.exit("No email is configured. Set BREVO_API_KEY (and MAIL_FROM), or the SMTP_ lines, then restart.")

subject = "Prueba de correo | Ingenia 3Design"
body = "Si lees esto, el correo de la tienda está funcionando."
try:
    if channel == "brevo":
        send_via_brevo(to, subject, body)
    else:
        send_via_smtp(to, subject, body)
except urllib.error.HTTPError as e:
    detail = e.read().decode(errors="replace")[:300]
    hint = {
        401: "BREVO_API_KEY is wrong or was deleted.",
        400: "Usually MAIL_FROM is not a sender you verified in Brevo (Senders & IP).",
    }
    sys.exit(f"Brevo refused it ({e.code}). {hint.get(e.code, '')}\n{detail}")
except smtplib.SMTPAuthenticationError:
    sys.exit(
        "Login refused. With Gmail you need an App Password (not your normal password) and 2-Step Verification on."
    )
except Exception as e:
    sys.exit(f"Could not send through {channel}: {type(e).__name__}: {e}")
print(f"Sent to {to} through {channel}. Check the inbox (and the spam folder).")
