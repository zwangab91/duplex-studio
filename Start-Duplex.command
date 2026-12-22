#!/bin/zsh
cd "$(dirname "$0")" || exit 1
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
if ! command -v node >/dev/null || ! node -e 'process.exit(+process.versions.node.split(".")[0] >= 22 ? 0 : 1)'; then
  echo "Duplex Studio needs Node.js 22.13 or newer from https://nodejs.org/"
  read -r "?Press Enter to close."
  exit 1
fi
node server.mjs --open || read -r "?Press Enter to close."
