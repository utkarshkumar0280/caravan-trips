#!/usr/bin/env bash
# Is everything up and connected? Run it after:
#   docker compose -f infra/compose/docker-compose.yml up --build
# It walks the path a person takes: page -> nginx -> API -> MongoDB, and an email to the test inbox.
set -euo pipefail

WEB=${WEB:-http://localhost:3000}
INBOX=${INBOX:-http://localhost:8025}
EMAIL="check-$(date +%s)@example.com"
JAR=$(mktemp)
trap 'rm -f "$JAR"' EXIT

ok() { printf '  ok  %s\n' "$1"; }
fail() { printf 'FAIL  %s\n' "$1" >&2; exit 1; }
has() { [[ "$1" == *"$2"* ]]; }
send() { curl -fsS -H 'Content-Type: application/json' -H "Origin: $WEB" -b "$JAR" -c "$JAR" "$@"; }

has "$(curl -fsS "$WEB/")" '<div id="root">' || fail "the web app does not open at $WEB"
ok "the web app opens at $WEB"

has "$(curl -fsS "$WEB/trips/any-page")" '<div id="root">' || fail "a deep link does not open"
ok "a deep link opens after a refresh"

has "$(curl -fsS "$WEB/api/trips/himalayan-2026")" '"homeCurrency":"INR"' || fail "the API or MongoDB does not answer"
ok "the web app reaches the API, and the API reaches MongoDB"

# With your own Brevo key, a made-up address would be a real email to nobody. So stop here.
if grep -qs '^BREVO_API_KEY=.' "$(dirname "$0")/../../.env"; then
  echo "Your .env sends real emails, so sign in at $WEB/signin yourself to check the rest."
  exit 0
fi

send -o /dev/null -d "{\"email\":\"$EMAIL\",\"name\":\"Check\"}" "$WEB/api/auth/links" || fail "asking for a link"
TOKEN=''
for _ in 1 2 3 4 5; do
  TOKEN=$(curl -fsS "$INBOX/view/latest.txt?query=to:$EMAIL" 2>/dev/null | sed -n 's/.*[?&]token=\([A-Za-z0-9_-]*\).*/\1/p' | head -1) || true
  [ -n "$TOKEN" ] && break
  sleep 1
done
[ -n "$TOKEN" ] || fail "no sign-in email arrived in $INBOX"
ok "the sign-in email arrived in $INBOX"

send -o /dev/null -d "{\"token\":\"$TOKEN\"}" "$WEB/api/auth/session" || fail "the emailed link does not sign in"
has "$(send "$WEB/api/auth/me")" "$EMAIL" || fail "the session cookie does not work"
ok "the emailed link signs you in"

send -o /dev/null -H "Idempotency-Key: check-$RANDOM-$RANDOM" \
  -d '{"name":"Check trip","startDate":"2027-06-01","endDate":"2027-06-08","kind":"group"}' "$WEB/api/trips" || fail "making a trip"
has "$(send "$WEB/api/trips")" '"Check trip"' || fail "the trip was not saved"
ok "a trip is saved and comes back"

echo "Everything is up and connected."
