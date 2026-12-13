#!/bin/sh
# Monta public/marca/ a partir das fotos do estúdio (.shots/marca/, feitas por marca/fotografar.mjs).
# Tudo é foto das peças reais reduzida com Lanczos; nada é redesenhado.
set -eu
cd "$(dirname "$0")/.."
F=.shots/marca; M=public/marca; T=$(mktemp -d)
mkdir -p "$M"
reduzir() { magick "$1" -filter Lanczos -resize "$2x$2" -strip "$3"; }

# Ícone transparente (C·A·O de frente, com leve giro).
cp "$F/icone.png" "$M/cao-icone-1024.png"
reduzir "$F/icone.png" 512 "$M/cao-icone-512.png"

# Ladrilho escuro do site (#141917 no meio a #0B0D0C na borda), cantos arredondados.
# ladrilho <foto> <fração ocupada> <raio do canto 0..1> <opaco 0|1> <saída 1024>
ladrilho() {
  magick -size 1024x1024 radial-gradient:'#151a18-#0B0D0C' "$T/fundo.png"
  lado=$(printf '%.0f' "$(echo "1024 * $2" | bc -l)")
  magick "$T/fundo.png" \( "$1" -filter Lanczos -resize "${lado}x${lado}" \) -gravity center -compose over -composite "$T/cheio.png"
  if [ "$4" = 1 ]; then cp "$T/cheio.png" "$5"; return; fi
  r=$(printf '%.0f' "$(echo "1024 * $3" | bc -l)")
  magick -size 1024x1024 xc:black -fill white -draw "roundrectangle 0,0 1023,1023 $r,$r" "$T/mascara.png"
  magick "$T/cheio.png" "$T/mascara.png" -alpha off -compose CopyOpacity -composite "$5"
}
# Pequenos (16, 32, 48): enquadramento com o A maior, ocupando quase todo o ladrilho.
ladrilho "$F/icone-pequeno.png" 1.0 0.2 0 "$T/pequeno.png"
for n in 16 32 48; do reduzir "$T/pequeno.png" $n "$M/favicon-$n.png"; done
magick "$M/favicon-16.png" "$M/favicon-32.png" "$M/favicon-48.png" "$M/favicon.ico"
# Apple: 180 opaco (o iOS arredonda sozinho; canto transparente vira preto), margem de ~20 px.
ladrilho "$F/icone-pequeno.png" 0.8 0 1 "$T/apple.png"
reduzir "$T/apple.png" 180 "$M/apple-touch-icon.png"
# Avatar e variações de expressão: o rosto inteiro no fundo do estúdio, farol âmbar.
reduzir "$F/avatar.png" 512 "$M/cao-avatar-512.png"
for e in atento examinando firme; do reduzir "$F/expressao-$e.png" 512 "$M/expressao-$e.png"; done
rm -rf "$T"
ls -la "$M"
