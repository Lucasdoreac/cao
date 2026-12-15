# Aplica o add-on hako_npr (repositório de estudos) ao corpo do CAO no Goo:
# material em faixas + contorno por casca invertida. Saídas novas; fontes intactas.
# Uso: Goo --background --factory-startup --python scripts/goo-corpo-npr.py
import bpy, os, sys, importlib.util
from pathlib import Path

ROOT = '/Users/lucascardoso/.paseo/worktrees/3sq38sfp/cao-corpo-inteiro'
NPR_DIR = Path('/Users/lucascardoso/dev/estudos/experimentos/hako_npr')
ENTRADA = os.path.join(ROOT, 'arte/cao-corpo/cao-corpo-goo-estatico.blend')
SAIDA_BLEND = os.path.join(ROOT, '.tmp-goo-npr/cena-npr.blend')
SAIDA_PNG = os.path.join(ROOT, 'estudio/provas/cao-corpo-goo-npr-textura.png')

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

MODO = os.environ.get('CAO_NPR_MODO', 'faixas+contorno')
TEXTURA = os.environ.get('CAO_NPR_TEXTURA', '')
r1 = bpy.ops.hako_npr.build_toon(textura=TEXTURA) if MODO == 'faixas+contorno' else {'FINISHED'}
r2 = bpy.ops.hako_npr.make_outline()
print('NPR_OPS', r1, r2, [o.name for o in corpo])

bpy.context.scene.render.engine = 'BLENDER_EEVEE'
bpy.context.scene.render.filepath = SAIDA_PNG
os.makedirs(os.path.dirname(SAIDA_PNG), exist_ok=True)
bpy.ops.wm.save_as_mainfile(filepath=SAIDA_BLEND)
bpy.ops.render.render(write_still=True)
print('CAO_NPR_OK', SAIDA_PNG)
