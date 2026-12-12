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
from shapely.geometry import Polygon, box
from shapely.ops import unary_union

ORIGEM, DESTINO = 'arte/cao-marx1/cao-original.json', 'public/arte/cao.json'
# Mesma lista de src/gl/cao.js (FIXAS): as duas chapas, a do rosto e a do fundo do chapéu.
FIXAS = ['placa', 'copa']
dados = json.load(open(ORIGEM))


def poligono(subcaminhos):
    """Regra par-ímpar, a mesma do canvas e do three."""
    forma = None
    for pts in subcaminhos:
        p = Polygon(list(zip(pts[0::2], pts[1::2]))).buffer(0)
        forma = p if forma is None else forma.symmetric_difference(p)
    return forma


formas = {k: poligono(v) for k, v in dados['pieces'].items()}

# 0a. Fundo de estúdio: o cinza ligado aos cantos da foto (preenchimento a partir das bordas).
#     O metal cinza do chapéu não entra, porque fica cercado pelo contorno escuro. Esse fundo
#     é recortado de todas as peças (a copa sobrava para fora no canto de cima à esquerda).
_rgb = np.asarray(Image.open('arte/cao-marx1/fonte-cao-marx1.png').convert('RGB')).astype(int)
_lum = _rgb.mean(2)
# Liso: desvio do brilho numa janela de 7 px baixo (o fundo é liso; o metal tem riscos).
_k = 7
_pad = np.pad(_lum, _k // 2, mode='edge')
_jan = np.lib.stride_tricks.sliding_window_view(_pad, (_k, _k))
_liso = _jan.std(axis=(2, 3)) < 3.2
_cinza = (_lum > 58) & (_lum < 140) & ((_rgb.max(2) - _rgb.min(2)) < 20) & _liso
_mapa = Image.fromarray((_cinza * 255).astype(np.uint8)).copy()
for canto in [(0, 0), (1023, 0), (0, 1023), (1023, 1023), (512, 0)]:
    if _mapa.getpixel(canto) == 255:
        ImageDraw.floodfill(_mapa, canto, 128)
_fundo = np.asarray(_mapa) == 128
_C = 2
_cel = _fundo.reshape(1024 // _C, _C, 1024 // _C, _C).mean((1, 3)) > 0.5
Image.fromarray(np.where(_fundo[..., None], [255, 0, 255], _rgb).astype(np.uint8)).save('/tmp/fundo-estudio.png')
FUNDO_ESTUDIO = unary_union([box(x * _C, y * _C, (x + 1) * _C, (y + 1) * _C) for y, x in zip(*np.nonzero(_cel))]).buffer(2).buffer(-2)
for k in list(formas):
    antes = formas[k].area
    f = formas[k].difference(FUNDO_ESTUDIO).buffer(-0.8).buffer(0.8)
    if hasattr(f, 'geoms'):
        f = unary_union([g for g in f.geoms if g.area > 30])
    formas[k] = f
    if antes - f.area > 50:
        print(f'{k}: {antes - f.area:.0f} px² de fundo de estúdio recortados')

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
def aneis_de(forma):
    partes = list(forma.geoms) if hasattr(forma, 'geoms') else [forma]
    aneis = []
    for parte in partes:
        if parte.is_empty or parte.area < 40:
            continue
        for anel in [parte.exterior, *parte.interiors]:
            aneis.append([round(c, 1) for xy in list(anel.coords)[:-1] for c in xy])
    return aneis


# Chapas: cada uma perde o recorte das peças móveis que ficam por cima dela.
# Poços: o circuito só existe onde há chapa por trás (sem poço solto no ar, que desenhava o
# contorno da peça de novo, como cópia).
def cheio(forma):
    """Só o contorno de fora: a placa original já tinha furos nos olhos."""
    partes = forma.geoms if hasattr(forma, 'geoms') else [forma]
    return unary_union([Polygon(p.exterior) for p in partes if not p.is_empty])


chapas = unary_union([cheio(formas[k]) for k in FIXAS])
moveis = {k: f for k, f in formas.items() if k not in FIXAS}
dados['pocos'] = {}
for k, f in moveis.items():
    poco = f.intersection(chapas)
    if poco.area > 40:
        dados['pocos'][k] = aneis_de(poco.simplify(0.6))
cima = unary_union(list(moveis.values())).buffer(1.5, join_style='mitre')
for chapa in FIXAS:
    formas[chapa] = formas[chapa].difference(cima).simplify(0.6)
print('poços:', len(dados['pocos']), 'de', len(moveis), 'peças móveis')
originais = {k: poligono(v) for k, v in dados['pieces'].items()}
for k, f in formas.items():
    if k in FIXAS or abs(originais[k].area - f.area) > 50:
        dados['pieces'][k] = aneis_de(f)
        print(f'{k}: {len(dados["pieces"][k])} anéis gravados')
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
