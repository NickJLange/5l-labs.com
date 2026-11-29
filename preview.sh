#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")"
# Local preview only. This never calls a deployment hook or requires credentials.
exec npm start -- --host 0.0.0.0 --port "${PORT:-3000}" --no-open "$@"
