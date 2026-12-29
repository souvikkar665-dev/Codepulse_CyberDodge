"""Email an update to everyone who opted in.

Preview:  python send_updates.py message.txt
Send:     python send_updates.py message.txt --send   (needs SMTP_* values in .env)
"""
import os
import smtplib
import sys
from contextlib import closing
from email.message import EmailMessage
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent / "backend"))
from app.accounts import connect  # noqa: E402
from app.config import load_env_file  # noqa: E402

load_env_file()
if len(sys.argv) < 2:
    sys.exit(__doc__)
body = Path(sys.argv[1]).read_text(encoding="utf-8")
body += "\n\nTo stop these emails, enter your name ID on the login page and untick daily updates."
with closing(connect()) as db:
    people = [row[0] for row in db.execute("SELECT email FROM accounts WHERE updates=1")]
print(f"{len(people)} subscriber(s).")
if "--send" not in sys.argv:
    sys.exit("Preview only. Add --send to deliver.")

with smtplib.SMTP(os.environ["SMTP_HOST"], int(os.getenv("SMTP_PORT", "587")), timeout=30) as smtp:
    smtp.starttls()
    smtp.login(os.environ["SMTP_USER"], os.environ["SMTP_PASSWORD"])
    for address in people:
        mail = EmailMessage()
        mail["Subject"], mail["From"], mail["To"] = "BriefReady daily update", os.getenv("SMTP_FROM") or os.environ["SMTP_USER"], address
        mail.set_content(body)
        smtp.send_message(mail)
print("Sent.")
