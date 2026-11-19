#!/usr/bin/env bash
# QUEUE #65: build this repo's own Docker image, run it on a local port
# (127.0.0.1 only), run a command against it, and always stop and remove
# the container and the image afterwards.
#
#   tests/with-site.sh <command> [args...]
#
# The command gets BASE_URL (for example http://127.0.0.1:49153). Nothing
# here talks to the live site, sends anything or writes data.
set -euo pipefail

if [ "$#" -eq 0 ]; then
  echo "usage: tests/with-site.sh <command> [args...]" >&2
  exit 2
fi

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
TAG="ziggybook-landing-test:$$"
NAME="ziggybook-landing-test-$$"

cleanup() {
  docker rm -f "$NAME" >/dev/null 2>&1 || true
  docker rmi -f "$TAG" >/dev/null 2>&1 || true
}
trap cleanup EXIT

echo "== build $TAG"
docker build -q -t "$TAG" "$ROOT" >/dev/null

echo "== nginx -t"
docker run --rm "$TAG" nginx -t

echo "== run on 127.0.0.1"
docker run -d --name "$NAME" -p 127.0.0.1::80 "$TAG" >/dev/null
PORT="$(docker port "$NAME" 80/tcp | head -n 1 | sed 's/.*://')"
export BASE_URL="http://127.0.0.1:${PORT}"

for _ in $(seq 1 50); do
  if curl -s -o /dev/null "$BASE_URL/"; then break; fi
  sleep 0.2
done
curl -s -o /dev/null "$BASE_URL/" || { echo "the container never answered on $BASE_URL" >&2; docker logs "$NAME" >&2 || true; exit 1; }
echo "== up at $BASE_URL"

"$@"
