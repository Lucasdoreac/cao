"""Ajustes da arte depois do relevo-glb (rodado por scripts/preparar-arte.sh).

1. Chapas furadas: as peças fixas (a placa do rosto e a copa do chapéu) perdem o recorte das
   peças móveis que ficam por cima delas. As chapas ficam no lugar; quando uma peça sai, o furo
   mostra o circuito lá atrás, com o contorno exato da peça.
O cartaz é gerado por atlas-marx1.mjs a partir dos contornos finais.
Lê a saída pura do relevo (arte/cao-marx1/cao-original.json) e escreve public/arte/cao.json.
Uso: uv run --with shapely --with pillow --with numpy python scripts/chapa-e-cartaz.py
"""
import json
import re

import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from shapely.geometry import Polygon, box
from shapely.ops import unary_union

ORIGEM, DESTINO = 'arte/cao-marx1/cao-original.json', 'public/arte/cao.json'
# Mesma lista de src/gl/cao.js (FIXAS): só os fundos, a chapa do rosto e a do chapéu.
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

# 0. (O recorte pela envoltória das peças do rosto saiu: ele tirava o topo da placa, que fica
#    embaixo da aba, e abria uma fresta entre o chapéu e o rosto. O fundo de estúdio já sai no 0a.)

# 0b. O chapéu inteiro, como está na foto, de cima para baixo:
#     fundo da copa (chapa escura com o emblema, fica), moldura da copa (barras rebitadas no topo
#     e nos lados), faixa (barras na base da copa), aba (superfície) e beira da aba (barras
#     rebitadas da frente, que descem até as pontas, logo acima do rosto). O relevo deixou as
#     pontas de baixo da aba e uma tira da moldura sem dono: elas voltam aqui.
#     As emendas entre as barras foram medidas na foto (grade de 10 px); cada barra vira uma peça.
from shapely.geometry import LineString, Point
from shapely.affinity import translate

_tudo = unary_union(list(formas.values()))
_falta = box(0, 0, 960, 600).difference(FUNDO_ESTUDIO).difference(_tudo).buffer(-1.5).buffer(1.5)
_falta = [p for p in getattr(_falta, 'geoms', [_falta]) if p.area > 100]
for p in _falta:  # lasca na beira do chifre direito
    if p.bounds[0] > 885 and p.bounds[2] < 900:
        formas['chifre-D'] = formas['chifre-D'].union(p)
_falta = [p for p in _falta if not (p.bounds[0] > 885 and p.bounds[2] < 900)]
_faixa = formas.pop('faixa')
_copa = unary_union([formas['copa'], *[p for p in _falta if p.bounds[3] < 420]]).difference(_faixa).buffer(1).buffer(-1)
_aba = unary_union([formas['aba'], *[p for p in _falta if p.bounds[3] >= 420]]).difference(_copa).difference(_faixa).buffer(1).buffer(-1)
LARGURA_MOLDURA = 30
_fundo = unary_union([_copa, _faixa, _aba]).buffer(8).buffer(-8 - LARGURA_MOLDURA, join_style='mitre').intersection(_copa)
_moldura = _copa.difference(_fundo)
# Curva de cima da beira da aba (medida na foto): abaixo dela, a beira; acima, a superfície.
TOPO_BEIRA = [(40, 418), (82, 428), (150, 455), (200, 475), (250, 488), (300, 497), (355, 505), (420, 510),
              (512, 514), (600, 512), (697, 503), (760, 492), (835, 470), (900, 448), (945, 428), (990, 418)]
_beira = _aba.intersection(Polygon(TOPO_BEIRA + [(990, 700), (40, 700)]))
_superficie = _aba.difference(_beira)


def _tangente(linha, ponto):
    d = linha.project(Point(ponto))
    a, b = linha.interpolate(max(0, d - 6)), linha.interpolate(min(linha.length, d + 6))
    v = np.array([b.x - a.x, b.y - a.y])
    return v / np.linalg.norm(v)


def _barras(faixa, guia, emendas, prefixo, z):
    """Corta a fita nas emendas, perpendicular à guia, e grava cada barra como peça."""
    cortes = []
    for e in emendas:
        t = _tangente(guia, e)
        n = np.array([-t[1], t[0]]) * 70
        cortes.append(LineString([(e[0] - n[0], e[1] - n[1]), (e[0] + n[0], e[1] + n[1])]).buffer(0.7, cap_style='flat'))
    partes = faixa.difference(unary_union(cortes))
    partes = [p for p in getattr(partes, 'geoms', [partes]) if p.area > 80]
    partes.sort(key=lambda p: guia.project(p.centroid))
    for i, p in enumerate(partes, 1):
        formas[f'{prefixo}-{i}'] = p
        dados['z'][f'{prefixo}-{i}'] = z
    print(f'{prefixo}: {len(partes)} barras')


_guia_moldura = _copa.buffer(-15, join_style='mitre').exterior
_guia_moldura = LineString(list(_guia_moldura.coords))
EMENDAS_MOLDURA = [(283, 314), (304, 235), (325, 160), (374, 101), (419, 83), (489, 112), (557, 112),
                   (631, 92), (673, 100), (704, 164), (736, 235), (755, 314)]
_guia_aba = LineString(TOPO_BEIRA)
_barras(_moldura, _guia_moldura, EMENDAS_MOLDURA, 'moldura', -0.05)
_barras(_faixa, translate(_guia_aba, 0, -70), [(330, 432), (442, 445), (590, 444), (700, 432)], 'faixa', -0.02)
_barras(_beira, _guia_aba, [(200, 490), (355, 522), (510, 530), (697, 520), (835, 488)], 'beira', -0.03)
formas['copa'], formas['aba'] = _fundo, _superficie
for k in [k for k in dados['pieces'] if k not in formas]:
    del dados['pieces'][k]
for k in formas:
    dados['pieces'].setdefault(k, [])
dados['z'].pop('faixa', None)


def aneis_de(forma):
    partes = list(forma.geoms) if hasattr(forma, 'geoms') else [forma]
    aneis = []
    for parte in partes:
        if parte.is_empty or parte.area < 40:
            continue
        for anel in [parte.exterior, *parte.interiors]:
            aneis.append([round(c, 1) for xy in list(anel.coords)[:-1] for c in xy])
    return aneis


# 0b. Borda de baixo da beira. O traçado fechou a beira num V reto, até 15 px acima do metal
#     nas laterais; a faixa que sobrava ficava pintada na testa, com o corte invertido. Na foto a
#     borda é um arco: y = 528 em x = 260 e 760, y = 541 em 340, y = 548 em 400 e y = 555 em 510
#     (descida mais forte do brilho, coluna a coluna). As quatro beiras sobre a testa descem
#     até esse arco e a testa perde a mesma faixa no recorte das chapas, logo abaixo.
def arco_da_beira(x):
    return 555 - 0.000432 * (x - 510) ** 2


_xs = np.arange(212, 817, 2)
_faixa = Polygon([(212, 512), (816, 512)] + [(float(x), arco_da_beira(x)) for x in _xs[::-1]])
for _nome, (_x0, _x1) in {'beira-2': (212, 356), 'beira-3': (356, 510), 'beira-4': (510, 697), 'beira-5': (697, 816)}.items():
    formas[_nome] = unary_union([formas[_nome], _faixa.intersection(box(_x0, 500, _x1, 600))]).buffer(0.4).buffer(-0.4)


# 0c. Cotovelos das bochechas. O traçado cortou a barra de cima do L numa diagonal abaixo da
#     borda real (a faixa que sobrava ficava pintada na placa), soltou uma lasca e furou os
#     rebites. O contorno passa a ser a mancha de cobre da própria foto, sem furos, menos a
#     haste de cima.
_cobre = (((_rgb[..., 0] > 95) & (_rgb[..., 0] - _rgb[..., 2] > 45) & (_rgb[..., 0] >= _rgb[..., 1]))
          | (_lum > 150))
for _nome, (_x0, _y0, _x1, _y1) in {'E-cotovelo': (228, 748, 348, 850), 'D-cotovelo': (682, 748, 800, 850)}.items():
    _m = np.zeros(_cobre.shape, np.uint8)
    _m[_y0:_y1, _x0:_x1] = _cobre[_y0:_y1, _x0:_x1] * 255
    _img = Image.fromarray(_m).filter(ImageFilter.MaxFilter(5)).filter(ImageFilter.MinFilter(5))
    _img = _img.filter(ImageFilter.MinFilter(3)).filter(ImageFilter.MaxFilter(3))
    _ys, _xs = np.nonzero(np.asarray(_img) > 127)
    _mancha = unary_union([box(x, y, x + 1, y + 1) for y, x in zip(_ys, _xs)])
    _partes = _mancha.geoms if hasattr(_mancha, 'geoms') else [_mancha]
    _maior = max(_partes, key=lambda g: g.area)
    _haste = formas[_nome[0] + '-haste-media'].buffer(1.5, join_style='mitre')
    formas[_nome] = Polygon(_maior.exterior).difference(_haste).buffer(0.6).buffer(-0.6).simplify(0.7)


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
originais = {k: poligono(v) for k, v in dados["pieces"].items() if v}
for k, f in formas.items():
    if k in FIXAS or k not in originais or abs(originais[k].area - f.area) > 50:
        dados['pieces'][k] = aneis_de(f)
        print(f'{k}: {len(dados["pieces"][k])} anéis gravados')
dados['fixas'] = FIXAS
json.dump(dados, open(DESTINO, 'w'), separators=(',', ':'))
