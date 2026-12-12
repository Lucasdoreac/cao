"""Ajustes da arte depois do relevo-glb (rodado por scripts/preparar-arte.sh).

1. Chapas furadas: as peças fixas (a placa do rosto e a copa do chapéu) perdem o recorte das
   peças móveis que ficam por cima delas. As chapas ficam no lugar; quando uma peça sai, o furo
   mostra o circuito lá atrás, com o contorno exato da peça.
2. Cartaz da versão sem 3D: a foto só onde há peça, com transparência no resto (sem o fundo
   cinza de estúdio).
Lê a saída pura do relevo (arte/cao-marx1/cao-original.json) e escreve public/arte/cao.json.
Uso: uv run --with shapely --with pillow --with numpy python scripts/chapa-e-cartaz.py
"""
import json
import re

import numpy as np
from PIL import Image, ImageDraw
from shapely.geometry import Polygon
from shapely.ops import unary_union

ORIGEM, DESTINO = 'arte/cao-marx1/cao-original.json', 'public/arte/cao.json'
# Mesma lista de src/gl/cao.js (FIXAS). O chapéu inteiro é uma peça só, fixa.
FIXAS = ['placa', 'copa', 'aba', 'faixa', 'chifre-D', 'chifre-E']
CHAPAS = ['placa', 'copa']  # as fixas que recebem furos
dados = json.load(open(ORIGEM))


def poligono(subcaminhos):
    """Regra par-ímpar, a mesma do canvas e do three."""
    forma = None
    for pts in subcaminhos:
        p = Polygon(list(zip(pts[0::2], pts[1::2]))).buffer(0)
        forma = p if forma is None else forma.symmetric_difference(p)
    return forma


formas = {k: poligono(v) for k, v in dados['pieces'].items()}

# 0. A placa passava da moldura de cobre do rosto: sobrava uma faixa do fundo cinza de estúdio
#    da foto nas laterais e embaixo. A placa agora termina no contorno externo das peças do
#    rosto (envoltória convexa), com borda reta.
rosto = unary_union([f for k, f in formas.items() if re.match(r'^(C-|O-|D-|E-|dente|ponte|nariz)', k)])
placa = formas['placa'].intersection(rosto.convex_hull.buffer(-2, join_style='mitre'))
if hasattr(placa, 'geoms'):
    placa = max(placa.geoms, key=lambda g: g.area)
foto_rgb = np.asarray(Image.open('arte/cao-marx1/fonte-cao-marx1.png').convert('RGB')).astype(int)
ref = foto_rgb[:40, :40].reshape(-1, 3).mean(0)
cinza = (np.abs(foto_rgb.mean(2) - ref.mean()) < 16) & ((foto_rgb.max(2) - foto_rgb.min(2)) < 16)
def pixels(forma):
    m = Image.new('L', (1024, 1024), 0)
    ImageDraw.Draw(m).polygon(list(forma.exterior.coords), fill=255)
    return np.asarray(m) > 0
print(f"placa: {formas['placa'].area - placa.area:.0f} px² aparados; cinza de estúdio dentro: antes {(pixels(formas['placa']) & cinza).sum()} px, depois {(pixels(placa) & cinza).sum()} px")
formas['placa'] = placa
moveis = unary_union([f for k, f in formas.items() if k not in FIXAS]).buffer(1.5, join_style='mitre')
for chapa in CHAPAS:
    furada = formas[chapa].difference(moveis).simplify(0.6)
    partes = list(furada.geoms) if hasattr(furada, 'geoms') else [furada]
    aneis = []
    for parte in partes:
        if parte.area < 40:
            continue
        for anel in [parte.exterior, *parte.interiors]:
            aneis.append([round(c, 1) for xy in list(anel.coords)[:-1] for c in xy])
    dados['pieces'][chapa] = aneis
    print(f'{chapa}: {len(aneis)} anéis depois dos furos')
dados['fixas'] = FIXAS
json.dump(dados, open(DESTINO, 'w'), separators=(',', ':'))

# Cartaz com alfa: a união das peças (a placa já sem o cinza de estúdio).
mascara = Image.new('L', tuple(dados['size']), 0)
desenho = ImageDraw.Draw(mascara)
for forma in formas.values():
    for parte in (forma.geoms if hasattr(forma, 'geoms') else [forma]):
        if parte.is_empty:
            continue
        desenho.polygon(list(parte.exterior.coords), fill=255)
        for buraco in parte.interiors:
            desenho.polygon(list(buraco.coords), fill=0)
foto = Image.open('arte/cao-marx1/fonte-cao-marx1.png').convert('RGBA')
foto.putalpha(mascara)
cartaz = foto.crop(mascara.getbbox())
cartaz.thumbnail((640, 640), Image.LANCZOS)
cartaz.save('public/arte/cao-marx1-cartaz.webp', 'WEBP', quality=80, method=6)
print('cartaz', cartaz.size)
