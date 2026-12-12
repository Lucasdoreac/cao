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

# Cartaz com alfa: a união das peças originais (a placa inteira entra).
mascara = Image.new('L', tuple(dados['size']), 0)
for nome, subcaminhos in json.load(open(ORIGEM))['pieces'].items():
    camada = np.zeros(mascara.size[::-1], bool)
    for pts in subcaminhos:
        anel = Image.new('L', mascara.size, 0)
        ImageDraw.Draw(anel).polygon(list(zip(pts[0::2], pts[1::2])), fill=255, outline=255, width=2)
        camada ^= np.asarray(anel) > 0
    mascara.paste(255, mask=Image.fromarray(camada.astype(np.uint8) * 255))
foto = Image.open('arte/cao-marx1/fonte-cao-marx1.png').convert('RGBA')
foto.putalpha(mascara)
cartaz = foto.crop(mascara.getbbox())
cartaz.thumbnail((640, 640), Image.LANCZOS)
cartaz.save('public/arte/cao-marx1-cartaz.webp', 'WEBP', quality=80, method=6)
print('cartaz', cartaz.size)
