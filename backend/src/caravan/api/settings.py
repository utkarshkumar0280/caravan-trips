"""Every address comes from the environment (ADR-0009), so moving to the cloud
later is a configuration change, not a code change."""

from typing import Literal
from urllib.parse import urlsplit

from pydantic import SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict

from caravan.services.mail import BrevoMail, ConsoleMail, Mail, SmtpMail


class Settings(BaseSettings):
    # A line left empty in .env counts as not there.
    model_config = SettingsConfigDict(env_ignore_empty=True)

    # Read from MONGODB_URI and CARAVAN_DEMO_ENABLED, the same names the Java app used.
    mongodb_uri: str = "mongodb://localhost:27017/caravan?directConnection=true"
    caravan_demo_enabled: bool = True

    # Where people open the web app. Sign-in links point here, and only pages
    # from here may change anything with someone's session.
    caravan_web_url: str = "http://localhost:5173"
    # How many of our own proxies stand in front of the API (nginx in Compose is 1).
    caravan_proxy_hops: int = 0
    # Online, our Cloudflare Worker stands in front and tells the API who is asking.
    # It proves it is ours with this secret (see ``client_address``).
    caravan_proxy_secret: SecretStr | None = None

    # How often the clock looks for missed check-ins and waiting emails (ADR-0010). 0 stops it.
    caravan_clock_seconds: float = 15

    # Where to send traces, numbers and logs, for example Grafana in Docker (ADR-0015).
    # Empty means nowhere: the logs still show up where the API runs.
    otel_exporter_otlp_endpoint: str | None = None

    # Email. BREVO_API_KEY sends real ones. With no key and no SMTP_HOST, a laptop
    # prints emails in the API's log.
    mail_from: str = "Caravan Trips <no-reply@caravan.localhost>"
    brevo_api_key: SecretStr | None = None
    smtp_host: str | None = None
    # Where a person can open the pretend inbox, when SMTP_HOST is one (Mailpit).
    caravan_test_inbox_url: str | None = None
    smtp_port: int = 587
    smtp_security: Literal["none", "starttls", "tls"] = "starttls"
    smtp_username: str | None = None
    smtp_password: SecretStr | None = None

    @property
    def is_https(self) -> bool:
        return urlsplit(self.caravan_web_url).scheme == "https"

    @property
    def where_test_emails_go(self) -> str | None:
        """On a laptop with no real mail set up: the test inbox's address, or ``log``.

        ``None`` means that emails are real. A real site never says anything else.
        """
        if self.is_https or self.brevo_api_key:
            return None
        if self.smtp_host:
            return self.caravan_test_inbox_url
        return "log"

    def mail(self) -> Mail | None:
        if self.brevo_api_key:
            return BrevoMail(self.brevo_api_key.get_secret_value(), self.mail_from)
        if self.smtp_host:
            password = self.smtp_password.get_secret_value() if self.smtp_password else None
            return SmtpMail(
                self.smtp_host,
                self.smtp_port,
                self.mail_from,
                self.smtp_security,
                self.smtp_username,
                password,
            )
        # A real site must never write working sign-in links into its log, so
        # there it is a mail server or no sign-in at all.
        return None if self.is_https else ConsoleMail()
