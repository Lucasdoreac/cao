"""Smoke sem importar modelo: registra o Goo 4.1 e salva um cubo simples."""
import bpy
import json
import os

ROOT = '/Users/lucascardoso/.paseo/worktrees/3sq38sfp/cao-corpo-inteiro'
BLEND = os.path.join(ROOT, 'arte/cao-corpo/goo-smoke.blend')
REPORT = os.path.join(ROOT, 'direcao/goo-smoke.json')

scene = bpy.context.scene
version = bpy.app.version_string
engine = scene.render.engine
scene.render.engine = 'BLENDER_EEVEE'

bpy.ops.object.select_all(action='SELECT')
bpy.ops.object.delete(use_global=False)
bpy.ops.mesh.primitive_cube_add(size=1.0)
bpy.context.object.name = 'Goo smoke cube'

os.makedirs(os.path.dirname(BLEND), exist_ok=True)
os.makedirs(os.path.dirname(REPORT), exist_ok=True)
bpy.context.preferences.filepaths.save_version = 0
bpy.ops.wm.save_as_mainfile(filepath=BLEND)

report = {
    'version': version,
    'engine_before': engine,
    'engine_saved': scene.render.engine,
    'object_count': len(scene.objects),
    'saved_blend': os.path.relpath(BLEND, ROOT),
    'model_imported': False,
}
with open(REPORT, 'w', encoding='utf-8') as f:
    json.dump(report, f, ensure_ascii=False, indent=2)
    f.write('\n')
print('GOO_SMOKE_OK', json.dumps(report, ensure_ascii=False))
