#!/usr/bin/env bash
# Offline demo path for MCP Harbor (loopback only).
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

echo "==> MCP Harbor demo"
echo "    This stays on 127.0.0.1 — it does not publish Harbor to the internet."
echo

make init
make demo

echo
echo "Next terminals:"
echo "  make gateway   # prints demo client key once (HARBOR_DEMO_BOOTSTRAP=true)"
echo "  make web       # http://127.0.0.1:3000/dashboard"
echo
echo "Dashboard opens without a password on loopback (local open UI)."
echo "MCP endpoint:  http://127.0.0.1:8080/mcp"
echo "               Authorization: Bearer <printed-key>"
echo
echo "Suggested checks:"
echo "  1. Open dashboard → Overview (empty until calls exist)"
echo "  2. Playground → call echo_echo_text with the demo key identity"
echo "  3. Traffic → confirm success event"
echo "  4. Policies → deny a tool → call again → denied in Traffic"
echo "  5. pnpm test"
echo
echo "E2E (optional): pnpm exec playwright install chromium && pnpm test:e2e"
