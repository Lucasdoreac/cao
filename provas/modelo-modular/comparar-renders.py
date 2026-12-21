"""Compara renders com a mesma câmera e relata pixels com delta RGB > 2."""
from pathlib import Path
import numpy as np
from PIL import Image

raiz=Path(__file__).parent/'render-blender'
for vista in ('frente','tres-quartos','perfil','aceno'):
    a=np.asarray(Image.open(raiz/f'origem-{vista}.png').convert('RGB'),dtype=np.int16)
    b=np.asarray(Image.open(raiz/f'modular-{vista}.png').convert('RGB'),dtype=np.int16)
    if a.shape!=b.shape: raise SystemExit(f'{vista}: dimensões diferentes')
    d=np.abs(a-b)
    mudou=(d.max(axis=2)>2).mean()*100
    print(f'{vista}: mudou >2 níveis em {mudou:.3f}% dos pixels; delta máximo {d.max()}')
