# Aplica o add-on hako_npr (repositório de estudos) ao corpo do CAO no Goo:
# material em faixas + contorno por casca invertida. Saídas novas; fontes intactas.
# Uso: Goo --background --factory-startup --python scripts/goo-corpo-npr.py
import bpy, os, sys, importlib.util
from pathlib import Path

ROOT = '/Users/lucascardoso/.paseo/worktrees/3sq38sfp/cao-corpo-inteiro'
NPR_DIR = Path('/Users/lucascardoso/dev/estudos/experimentos/hako_npr')
ENTRADA = os.path.join(ROOT, 'arte/cao-corpo/cao-corpo-goo-estatico.blend')
SAIDA_BLEND = os.path.join(ROOT, '.tmp-goo-npr/cena-npr.blend')
SAIDA_PNG = os.path.join(ROOT, 'estudio/provas/cao-corpo-goo-npr.png' if os.environ.get('CAO_NPR_MODO', 'faixas+contorno') == 'faixas+contorno' else 'estudio/provas/cao-corpo-goo-contorno.png')

spec = importlib.util.spec_from_file_location('hako_npr', NPR_DIR / '__init__.py',
                                              submodule_search_locations=[str(NPR_DIR)])
npr = importlib.util.module_from_spec(spec)
sys.modules['hako_npr'] = npr
spec.loader.exec_module(npr)
npr.register()

bpy.ops.wm.open_mainfile(filepath=ENTRADA)
corpo = [o for o in bpy.context.scene.objects if o.type == 'MESH' and o.name.startswith('material')]
bpy.ops.object.select_all(action='DESELECT')
for o in corpo:
    o.select_set(True)
bpy.context.view_layer.objects.active = corpo[0]

# O add-on lê a cor base do Principled só quando ela não vem de nó; no corpo ela vem de
# texturas encadeadas. Como cor de referência, uso a média da textura de albedo do material
# (TEX_IMAGE mais alta na cadeia), ignorando pixels quase pretos, e ponho em diffuse_color.
import numpy as np
def textura_albedo(material):
    tree = material.node_tree
    imgs = [n.image for n in tree.nodes if n.type == 'TEX_IMAGE' and n.image is not None]
    return max(imgs, key=lambda im: im.size[0] * im.size[1]) if imgs else None
MODO_COR = os.environ.get('CAO_NPR_MODO', 'faixas+contorno') == 'faixas+contorno'
ref_img = textura_albedo(bpy.data.materials['Material | CAO pintado Goo'])
px = np.empty(len(ref_img.pixels), dtype=np.float32)
ref_img.pixels.foreach_get(px)
rgb = px.reshape(-1, 4)[:, :3]
lum = rgb @ np.array([0.2126, 0.7152, 0.0722], dtype=np.float32)
cor_ref = rgb[lum > 0.05].mean(axis=0)
COR_REF = tuple(float(c) for c in cor_ref)
for o in corpo:
    for slot in o.material_slots:
        if slot.material is not None and MODO_COR:
            slot.material.diffuse_color = (*COR_REF, 1.0)
print('COR_REF', [round(c, 3) for c in COR_REF])
for o in corpo:
    for slot in o.material_slots:
        if slot.material is not None:
            slot.material.diffuse_color = (*COR_REF, 1.0)

MODO = os.environ.get('CAO_NPR_MODO', 'faixas+contorno')
r1 = bpy.ops.hako_npr.build_toon() if MODO == 'faixas+contorno' else {'FINISHED'}
r2 = bpy.ops.hako_npr.make_outline()
print('NPR_OPS', r1, r2, [o.name for o in corpo])

bpy.context.scene.render.engine = 'BLENDER_EEVEE'
bpy.context.scene.render.filepath = SAIDA_PNG
os.makedirs(os.path.dirname(SAIDA_PNG), exist_ok=True)
bpy.ops.wm.save_as_mainfile(filepath=SAIDA_BLEND)
bpy.ops.render.render(write_still=True)
print('CAO_NPR_OK', SAIDA_PNG)
