#!/bin/sh
# Prova única sem rede. DIST permite testar uma prévia sem tocar na outra.
set -eu
cd "$(dirname "$0")/.."
npm run build --silent -- --outDir "${DIST:-dist}"
node provas/conferir-dist.mjs
node provas/marx1.mjs
node provas/foto.mjs
