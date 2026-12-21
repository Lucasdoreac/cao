"""Farol em anéis concêntricos (lente de Fresnel), sem as listras horizontais.

A foto do Marx 1 (arte/cao-marx1/fonte-cao-marx1.png) tem 1024 px, mas veio de 640 px: os anéis
finos da lente viraram listras horizontais (moiré). A referência arte/cao-marx1/farol-referencia.jpg
é a mesma prancha refeita por um serviço web a pedido do Hako (12/12/2026), alinhada à original
(62 das 64 peças no mesmo pixel; o aro do farol também). Dela só se usa o desenho dos anéis: a
mediana de cada raio em volta do centro (descarta o reflexo branco pintado no alto e deixa
círculos exatos), como variação relativa de brilho. A luz de grande escala (o vidro mais claro no
meio, a cor âmbar, a média) continua a da foto original, desfocada a ponto de apagar as listras
(período de ~7 px; desfoque gaussiano de 6 px). Assim o brilho e o bloom da lâmpada não mudam.

Uso (na raiz do repositório):
  uv run --with pillow --with numpy python scripts/farol-aneis.py perfil
      → arte/cao-marx1/farol-perfil.json (lido também por scripts/atlas-marx1.mjs)
  uv run --with pillow --with numpy python scripts/farol-aneis.py entrada
      → public/arte/cao-1024.webp e cao-512.webp com a lente em anéis. Parte de
        arte/cao-marx1/saida/atlas-lente.png, como o scripts/preparar-arte.sh; se faltar, rode
        `uv run ~/.claude/skills/relevo-glb/scripts/relevo.py pieces arte/cao-marx1/relevo.json arte/cao-marx1/saida`
"""
import json
import sys

import numpy as np
from PIL import Image, ImageDraw

ARTE = 'arte/cao-marx1'
FONTE, REFERENCIA, PERFIL = f'{ARTE}/fonte-cao-marx1.png', f'{ARTE}/farol-referencia.jpg', f'{ARTE}/farol-perfil.json'
# Medidas da lente na prancha de 1024 px (as mesmas de scripts/atlas-marx1.mjs): centro e
# achatamento (diâmetro útil 155 × 149 px). O perfil vai até a borda do vidro; dali para fora
# fica a foto original (borda e brilho do aro).
CENTRO, ELIPSE, PASSO, RAIO_VIDRO, RAIO_FIM = (630.5, 671.5), 74.5 / 77.5, 0.25, 70.0, 73.0
ANGULOS = 1440
SIGMA_LUZ, PASSO_LUZ, CAIXA = 6.0, 4, (546, 588, 716, 756)  # caixa da lente na prancha


def amostrar(img, x, y):
    """Bilinear em img (h, w, 3)."""
    x0, y0 = np.floor(x).astype(int), np.floor(y).astype(int)
    fx, fy = (x - x0)[..., None], (y - y0)[..., None]
    a, b, c, d = img[y0, x0], img[y0, x0 + 1], img[y0 + 1, x0], img[y0 + 1, x0 + 1]
    return a * (1 - fx) * (1 - fy) + b * fx * (1 - fy) + c * (1 - fx) * fy + d * fx * fy


def perfil_de(img, centro, estat=np.median):
    raios = np.arange(0, RAIO_FIM + PASSO, PASSO)
    ang = np.linspace(0, 2 * np.pi, ANGULOS, endpoint=False)
    r, t = np.meshgrid(raios, ang, indexing='ij')
    x = centro[0] - 0.5 + r * np.cos(t) / ELIPSE  # raio medido como no atlas: hypot(u·ELIPSE, v)
    y = centro[1] - 0.5 + r * np.sin(t)
    return raios, estat(amostrar(img, x, y), axis=1)


def contraste(img, centro):
    raios, p = perfil_de(img, centro, np.mean)
    lum = p.mean(1)[(raios > 8) & (raios < RAIO_VIDRO)]
    return float(np.var(lum - np.convolve(lum, np.ones(41) / 41, 'same')))


def perfil():
    ref = np.asarray(Image.open(REFERENCIA).convert('RGB'), float)
    fonte = np.asarray(Image.open(FONTE).convert('RGB'), float)
    if ref.shape != fonte.shape:
        sys.exit(f'referência {ref.shape} e fonte {fonte.shape} com tamanhos diferentes')
    # Centro dos anéis na referência: o que deixa o perfil médio mais contrastado (anéis mais nítidos).
    melhor = max(((contraste(ref, (CENTRO[0] + dx, CENTRO[1] + dy)), dx, dy)
                  for dx in np.arange(-6, 6.01, 0.5) for dy in np.arange(-6, 6.01, 0.5)))
    centro = (CENTRO[0] + melhor[1], CENTRO[1] + melhor[2])
    raios, rgb = perfil_de(ref, centro)
    # Anéis: brilho de cada raio dividido pelo brilho médio da vizinhança (gaussiana de 6 px no
    # raio). Só sobra a ondulação dos anéis, sem a luz da referência.
    lum = rgb.mean(1)
    k = SIGMA_LUZ / PASSO
    nucleo = np.exp(-0.5 * (np.arange(-4 * k, 4 * k + 1) / k) ** 2)
    pad = np.pad(lum, len(nucleo) // 2, mode='reflect')
    suave = np.convolve(pad, nucleo / nucleo.sum(), 'valid')
    aneis = lum / suave - 1
    # Luz: a foto original desfocada só dentro do vidro (convolução normalizada pela máscara, para
    # o aro escuro não vazar para dentro), amostrada numa grade de 4 px.
    x0, y0, x1, y1 = CAIXA
    recorte = fonte[y0:y1, x0:x1]
    yy, xx = np.mgrid[y0:y1, x0:x1]
    vidro = (np.hypot((xx + .5 - CENTRO[0]) * ELIPSE, yy + .5 - CENTRO[1]) < RAIO_FIM).astype(float)
    def borrar(a):
        n = int(4 * SIGMA_LUZ)
        g = np.exp(-0.5 * (np.arange(-n, n + 1) / SIGMA_LUZ) ** 2); g /= g.sum()
        a = np.apply_along_axis(lambda c: np.convolve(c, g, 'same'), 0, a)
        return np.apply_along_axis(lambda c: np.convolve(c, g, 'same'), 1, a)
    luz = np.stack([borrar(recorte[..., c] * vidro) for c in range(3)], -1) / np.maximum(borrar(vidro), 1e-6)[..., None]
    grade = luz[::PASSO_LUZ, ::PASSO_LUZ]
    dados = {
        'origem': REFERENCIA, 'centro_na_referencia': [round(float(c), 2) for c in centro], 'elipse': ELIPSE, 'passo': PASSO,
        'raio_vidro': RAIO_VIDRO, 'raio_fim': RAIO_FIM, 'aneis': [round(float(v), 4) for v in aneis],
        'luz': {'x0': x0, 'y0': y0, 'passo': PASSO_LUZ, 'nx': grade.shape[1], 'ny': grade.shape[0],
                'rgb': [round(float(v), 1) for v in grade.reshape(-1)]},
    }
    with open(PERFIL, 'w') as f:
        json.dump(dados, f, separators=(',', ':'))
    print(f'centro dos anéis na referência: {tuple(float(c) for c in centro)} (deslocamento {melhor[1]:+.1f}, {melhor[2]:+.1f} px)')
    print(f'{len(aneis)} raios, amplitude dos anéis ±{np.percentile(np.abs(aneis[(raios > 8) & (raios < RAIO_VIDRO)]), 95):.3f} (p95); luz {grade.shape[1]}×{grade.shape[0]}; contraste {melhor[0]:.2f}')


def pintar(img, escala, dados, mascara):
    """Troca a lente de img (h, w, 3, float) pelo perfil, só onde a máscara da peça O-lente é 1."""
    h, w = img.shape[:2]
    yy, xx = np.mgrid[0:h, 0:w]
    u, v = (xx + 0.5) / escala - CENTRO[0], (yy + 0.5) / escala - CENTRO[1]
    # Os anéis são medidos em volta do centro deles na referência e pintados em volta do centro
    # da lente da foto original (na referência a lente saiu 3 a 4 px à esquerda).
    raio = np.hypot(u * dados['elipse'], v)
    aneis = np.array(dados['aneis'])
    k = np.clip(raio / dados['passo'], 0, len(aneis) - 1.001)
    j, f = np.floor(k).astype(int), k - np.floor(k)
    onda = aneis[j] * (1 - f) + aneis[j + 1] * f
    L = dados['luz']
    grade = np.array(L['rgb']).reshape(L['ny'], L['nx'], 3)
    gx = np.clip(((xx + 0.5) / escala - L['x0'] - 0.5) / L['passo'], 0, L['nx'] - 1.001)
    gy = np.clip(((yy + 0.5) / escala - L['y0'] - 0.5) / L['passo'], 0, L['ny'] - 1.001)
    ix, iy = np.floor(gx).astype(int), np.floor(gy).astype(int)
    fx, fy = (gx - ix)[..., None], (gy - iy)[..., None]
    luz = (grade[iy, ix] * (1 - fx) * (1 - fy) + grade[iy, ix + 1] * fx * (1 - fy)
           + grade[iy + 1, ix] * (1 - fx) * fy + grade[iy + 1, ix + 1] * fx * fy)
    base = np.clip(luz * (1 + onda[..., None]), 0, 255)
    # Mistura: 1 dentro do vidro, cai até 0 na borda (a borda e o brilho do aro ficam da foto).
    borda = np.hypot(u * dados['elipse'], v)
    peso = np.clip((dados['raio_fim'] - borda) / (dados['raio_fim'] - dados['raio_vidro']), 0, 1)[..., None] * mascara[..., None]
    return img * (1 - peso) + base * peso


def mascara_lente(lado):
    """Máscara antisserrilhada (4×) da peça O-lente, de public/arte/cao.json."""
    cao = json.load(open('public/arte/cao.json'))
    s = 4 * lado / cao['size'][0]
    m = Image.new('L', (4 * lado, 4 * lado), 0)
    d = ImageDraw.Draw(m)
    for anel in cao['pieces'][cao['lens']]:
        d.polygon([(anel[i] * s, anel[i + 1] * s) for i in range(0, len(anel), 2)], fill=255)
    return np.asarray(m.resize((lado, lado), Image.BOX), float) / 255


def entrada():
    dados = json.load(open(PERFIL))
    atlas = Image.open(f'{ARTE}/saida/atlas-lente.png').convert('RGB')
    if atlas.size != (1024, 1024):
        sys.exit(f'atlas-lente com {atlas.size}, esperado 1024')
    img = pintar(np.asarray(atlas, float), 1, dados, mascara_lente(1024))
    nova = Image.fromarray(np.clip(np.round(img), 0, 255).astype(np.uint8))
    # Mesma codificação do scripts/preparar-arte.sh.
    nova.save('public/arte/cao-1024.webp', 'WEBP', quality=82, method=6)
    nova.resize((512, 512), Image.LANCZOS).save('public/arte/cao-512.webp', 'WEBP', quality=80, method=6)
    print('cao-1024.webp e cao-512.webp com a lente em anéis')


if __name__ == '__main__':
    {'perfil': perfil, 'entrada': entrada}.get(sys.argv[1] if len(sys.argv) > 1 else '', lambda: sys.exit(__doc__))()
