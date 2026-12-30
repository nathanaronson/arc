#!/usr/bin/env bash
# Builds the web playground into web/pkg. Cloudflare Pages runs this on every push.
set -euo pipefail
cd "$(dirname "$0")"

# Cloudflare's build machines don't come with Rust
if ! command -v cargo >/dev/null; then
    curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh -s -- -y --profile minimal
    . "$HOME/.cargo/env"
fi

rustup target add wasm32-unknown-unknown
npx --yes wasm-pack@0.15.2 build --release --target web --out-dir web/pkg
# wasm-pack marks its output as ignored; the site needs it published
rm -f web/pkg/.gitignore
