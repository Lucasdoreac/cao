# hako-3d

Prova de conceito do site pessoal do Hako em 3D: uma cena por seção, troca de cena por um
shader próprio ("solda de chapas"), rolagem com encaixe dirigindo a cena e o CAO (aparência
Marx 1) se abrindo em 41 peças. Vite, three.js, postprocessing e Lenis. O conteúdo inteiro é
HTML; sem WebGL, com "reduzir movimento" ou com economia de dados, o 3D nem é baixado.

## Abrir no Mac

    npm ci
    npm run build && npm run preview    # http://127.0.0.1:4400/

## O que foi testado (12/12/2026)

- `sh provas/rodar.sh`: build e conferência do `dist/` (base relativa, 404 com `<base>`,
  conteúdo no HTML, peso). Sem rede e sem custo.
- `escudo-mcp auditar . --politica escudo-politica.json`: 0 achados.
- Chrome 159 no M1, em 390 e 1280 px, com e sem 3D: ver `MEDIDAS.md`.

Tudo o que não está nesta lista é hipótese. Direção visual em `DESIGN.md`; objetivo em `OBJETIVO.md`.

## Publicar

`.github/workflows/pages.yml` gera o `dist/` e publica no GitHub Pages quando o site muda.
O repositório ainda não existe no GitHub.
