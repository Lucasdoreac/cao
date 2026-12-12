#!/bin/sh
# Prova única: sem rede, sem custo; código 0 só se tudo passar. O CI e o Paseo chamam este arquivo.
set -eu
cd "$(dirname "$0")/.."
npm run build --silent
node provas/conferir-dist.mjs
