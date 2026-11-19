#!/usr/bin/env bash
# QUEUE #65: how nginx answers the help paths, checked with curl against
# this repo's own image. Run it by itself (it starts the container through
# with-site.sh) or under with-site.sh with BASE_URL already set.
#
#   tests/help-nginx.sh
#
# It asserts the status line, the redirect target, the no-cache headers and
# a little of the body. Local requests only.
set -euo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
if [ -z "${BASE_URL:-}" ]; then
  exec "$HERE/with-site.sh" "$HERE/help-nginx.sh"
fi

fails=0
pass() { echo "  ok    $1"; }
fail() { echo "  FAIL  $1" >&2; fails=$((fails + 1)); }

# status <path> <expected code>
status() {
  local got
  got="$(curl -s -o /dev/null -w '%{http_code}' "$BASE_URL$1")"
  if [ "$got" = "$2" ]; then pass "$1 -> $2"; else fail "$1 -> $got (wanted $2)"; fi
}

# header <path> <header name> <expected value, exact, case-insensitive name>
header() {
  local got
  got="$(curl -s -D - -o /dev/null "$BASE_URL$1" | tr -d '\r' | grep -i "^$2:" | sed "s/^[^:]*: *//" | paste -sd '|' -)"
  case "|$got|" in
    *"|$3|"*) pass "$1 has $2: $3" ;;
    *) fail "$1 $2 is '$got' (wanted '$3')" ;;
  esac
}

# body_has <path> <fixed string>
body_has() {
  if curl -s "$BASE_URL$1" | grep -qF -- "$2"; then pass "$1 body has: $2"; else fail "$1 body lacks: $2"; fi
}

# body_lacks <path> <fixed string>
body_lacks() {
  if curl -s "$BASE_URL$1" | grep -qF -- "$2"; then fail "$1 body has: $2"; else pass "$1 body lacks: $2"; fi
}

# same_body <path a> <path b>
same_body() {
  if [ "$(curl -s "$BASE_URL$1" | md5sum)" = "$(curl -s "$BASE_URL$2" | md5sum)" ]; then
    pass "$1 and $2 serve the same body"
  else
    fail "$1 and $2 serve different bodies"
  fi
}

no_cache() {
  header "$1" "Cache-Control" "no-cache, no-store, must-revalidate"
  header "$1" "Pragma" "no-cache"
}

echo "== the help index still works"
status /help 301
header /help "Location" "/help/"          # relative: absolute_redirect off
status /help/ 200
status /help/index.html 200
status /help/index 200
same_body /help/ /help/index.html
body_has /help/ "<h1>ZiggyBook Help</h1>"
body_has /help/ "Guides are on the way. Need a hand now? We answer by email."
body_has /help/ '<a href="/contact">Contact us</a>'
body_has /help/ '<a class="open-app" href="https://app.ziggybook.ai/">Open ZiggyBook</a>'
body_lacks /help/ "noindex"               # the index stays indexable
no_cache /help/

echo "== an unknown slug is a real 404 with the Guide not found page"
for path in /help/does-not-exist /help/does-not-exist.html /help/anything/ /help/a/b/c /help/not-found.html /help/not-found /help/not-found/; do
  status "$path" 404
  body_has "$path" "<h1>Guide not found</h1>"
  body_has "$path" '<meta name="robots" content="noindex">'
  body_has "$path" '<a href="/help">See all help</a>'
  no_cache "$path"
done
same_body /help/does-not-exist /help/not-found.html
body_has /help/does-not-exist '<a class="open-app" href="https://app.ziggybook.ai/">Open ZiggyBook</a>'
header /help/does-not-exist "Content-Type" "text/html"

echo "== a HEAD request says 404 too (curl -I)"
got="$(curl -s -I -o /dev/null -w '%{http_code}' "$BASE_URL/help/does-not-exist")"
if [ "$got" = "404" ]; then pass "HEAD /help/does-not-exist -> 404"; else fail "HEAD /help/does-not-exist -> $got"; fi

echo "== nothing outside /help/ changed"
for path in / /privacy /terms /contact /sms-signup /sms-consent /policy-style.css; do
  status "$path" 200
done
no_cache /privacy
# Unknown non-help paths still fall through to the marketing page with 200.
status /no-such-page 200
same_body /no-such-page /
status /no-such-dir/deeper 200
same_body /no-such-dir/deeper /
body_lacks /no-such-page "Guide not found"
body_lacks /privacy "Open ZiggyBook"      # the header link is on help pages only
body_lacks /contact "Open ZiggyBook"

echo "== www still redirects to the apex"
got="$(curl -s -o /dev/null -w '%{http_code} %{redirect_url}' -H 'Host: www.ziggybook.ai' "$BASE_URL/help/x")"
if [ "$got" = "301 https://ziggybook.ai/help/x" ]; then pass "www -> apex 301"; else fail "www answered: $got"; fi

if [ "$fails" -gt 0 ]; then
  echo "help-nginx: $fails check(s) FAILED" >&2
  exit 1
fi
echo "help-nginx: all checks passed"
