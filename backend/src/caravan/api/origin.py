"""Which website is asking, and from which address.

A browser attaches our session cookie to requests by itself. So another
website could try to make your browser change your trip behind your back
(this trick is called CSRF). Browsers always say which site a change came
from, in the ``Origin`` header, and a web page cannot fake it. We refuse any
change that did not come from our own web app.
"""

import hmac
from urllib.parse import urlsplit

from fastapi import Request

READ_ONLY = {"GET", "HEAD", "OPTIONS"}
LAPTOP = {"localhost", "127.0.0.1"}


class WrongOrigin(Exception):
    def __init__(self) -> None:
        super().__init__("This change came from another website, so it was refused.")


def _origin(url: str) -> tuple[str, str]:
    parts = urlsplit(url)
    return parts.scheme, parts.netloc.lower()


async def check_origin(request: Request) -> None:
    origin = request.headers.get("origin")
    # No Origin means it is not a web page: curl, a test, another server.
    if request.method in READ_ONLY or origin is None:
        return
    web_url: str = request.app.state.settings.caravan_web_url
    if _origin(origin) == _origin(web_url):
        return
    if _origin(origin)[1] == request.headers.get("host", "").lower():
        return  # the API's own /docs page
    # On a laptop the web app may run on port 5173, 4173 or 3000.
    if urlsplit(origin).hostname in LAPTOP and urlsplit(web_url).hostname in LAPTOP:
        return
    raise WrongOrigin


def client_address(request: Request) -> str:
    """Who is really asking, for the rate limits.

    Behind a proxy every request seems to come from the proxy. The proxy adds
    the real address at the END of ``X-Forwarded-For``. The start of that
    header is whatever the caller typed, so it is never trusted.

    Online the proxy is our Cloudflare Worker, and Render adds proxies of its own
    that we cannot count. So the Worker writes the address in its own header,
    next to a secret. Without the right secret the header is ignored.
    """
    secret = request.app.state.settings.caravan_proxy_secret
    if secret is not None:
        shown = request.headers.get("x-caravan-proxy", "")
        address = request.headers.get("x-caravan-client", "").strip()
        if address and hmac.compare_digest(shown.encode(), secret.get_secret_value().encode()):
            return address[:64]
    hops: int = request.app.state.settings.caravan_proxy_hops
    forwarded = [part.strip() for part in ",".join(request.headers.getlist("x-forwarded-for")).split(",")]
    if hops > 0 and len(forwarded) >= hops and forwarded[-hops]:
        return forwarded[-hops][:64]
    return request.client.host if request.client else "unknown"
