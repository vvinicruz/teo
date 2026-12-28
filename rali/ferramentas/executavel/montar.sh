#!/bin/bash
# monta o rali bravo.exe (windows 10 ou mais novo, 64 bits). precisa do go e de internet na primeira vez.
# uso: montar.sh <pasta de saída>
set -euo pipefail
aqui=$(cd "$(dirname "$0")" && pwd); rali=$(cd "$aqui/../.." && pwd); mkdir -p "$1"; saida=$(cd "$1" && pwd)
obra=$(mktemp -d); trap 'rm -rf "$obra"' EXIT
cp "$aqui"/*.go "$aqui"/go.mod "$obra/"; mkdir "$obra/jogo"
cp -r "$rali"/{index.html,css,js,img,fontes,vendor} "$obra/jogo/"; cp "$aqui/icone.png" "$obra/jogo/"
cd "$obra"
go run github.com/tc-hib/go-winres@v0.3.3 simply --arch amd64 --icon jogo/icone.png --manifest gui \
  --product-name "rali bravo" --file-description "rali bravo" --original-filename "rali bravo.exe" \
  --product-version 1.0.0.0 --file-version 1.0.0.0
CGO_ENABLED=0 GOOS=windows GOARCH=amd64 go build -trimpath -ldflags "-s -w -H windowsgui" -o "$saida/rali bravo.exe" .
[ -z "${LINUX:-}" ] || CGO_ENABLED=0 go build -trimpath -o "$saida/rali-bravo-linux" .   # LINUX=1: cópia para testar aqui
ls -la "$saida"
