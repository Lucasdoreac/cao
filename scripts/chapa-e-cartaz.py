"""Ajustes da arte depois do relevo-glb (rodado por scripts/preparar-arte.sh).

1. Chapa do chapéu furada: a peça `copa` perde o recorte do emblema (martelo-*, foice-*).
   A copa fica fixa; quando o emblema levanta, os furos mostram o circuito lá atrás.
2. Cartaz da primeira tela igual ao 3D fechado: a foto só onde há peça (sem a `placa`),
   com transparência no resto. Assim não há troca de imagem quando o 3D assume.
Uso: uv run --with shapely --with pillow python scripts/chapa-e-cartaz.py
"""
import json
from PIL import Image, ImageDraw
from shapely.geometry import Polygon
from shapely.ops import unary_union

CAMINHO = 'public/arte/cao.json'
dados = json.load(open(CAMINHO))


def poligono(subcaminhos):
    """Regra par-ímpar, a mesma do canvas e do three."""
    forma = None
    for pts in subcaminhos:
        p = Polygon(list(zip(pts[0::2], pts[1::2]))).buffer(0)
        forma = p if forma is None else forma.symmetric_difference(p)
    return forma


if not dados.get('copa_furada'):
    emblema = unary_union([poligono(v) for k, v in dados['pieces'].items() if k.startswith(('martelo-', 'foice-'))]).buffer(1.5, join_style='mitre')
    copa = poligono(dados['pieces']['copa']).difference(emblema).simplify(0.6)
    partes = list(copa.geoms) if hasattr(copa, 'geoms') else [copa]
    aneis = []
    for parte in partes:
        if parte.area < 40:
            continue
        for anel in [parte.exterior, *parte.interiors]:
            aneis.append([round(c, 1) for xy in list(anel.coords)[:-1] for c in xy])
    dados['pieces']['copa'] = aneis
    dados['copa_furada'] = True
    json.dump(dados, open(CAMINHO, 'w'), separators=(',', ':'))
    print('copa: furos do emblema aplicados,', len(aneis), 'anéis')

# Cartaz com alfa: todas as peças menos a placa, com 2 px de folga na borda.
mascara = Image.new('L', tuple(dados['size']), 0)
d = ImageDraw.Draw(mascara)
for nome, subcaminhos in dados['pieces'].items():
    if nome == 'placa':
        continue
    camada = Image.new('L', mascara.size, 0)
    for pts in subcaminhos:  # par-ímpar por camada
        anel = Image.new('L', mascara.size, 0)
        ImageDraw.Draw(anel).polygon(list(zip(pts[0::2], pts[1::2])), fill=255, outline=255, width=2)
        camada = Image.fromarray(__import__('numpy').bitwise_xor(__import__('numpy').asarray(camada), __import__('numpy').asarray(anel)))
    mascara.paste(255, mask=camada)
foto = Image.open('arte/cao-marx1/fonte-cao-marx1.png').convert('RGBA')
foto.putalpha(mascara)
caixa = mascara.getbbox()
cartaz = foto.crop(caixa)
cartaz.thumbnail((640, 640), Image.LANCZOS)
cartaz.save('public/arte/cao-marx1-cartaz.webp', 'WEBP', quality=80, method=6)
print('cartaz', cartaz.size)
