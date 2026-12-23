# Exporta o layout UV do corpo (contorno das ilhas) para pintar uniformes por cima.
# Uso: blender -b --python scripts/fbx-uv-layout.py -- <saida.png>
import bpy, os, sys

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
saida = argv[0]

BASE = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
bpy.ops.wm.open_mainfile(filepath=os.path.join(BASE, 'arte', 'cao-corpo', 'cao-corpo-preparado.blend'))
bpy.ops.preferences.addon_enable(module='io_mesh_uv_layout')

obj = bpy.data.objects['material']
bpy.context.view_layer.objects.active = obj
bpy.ops.object.mode_set(mode='EDIT')
bpy.ops.mesh.select_all(action='SELECT')
ativou = bpy.ops.preferences.addon_enable(module='io_mesh_uv_layout')
print('addon uv_layout ativado:', ativou)
bpy.ops.uv.export_layout(filepath=saida, mode='SVG')
print('UV OK', saida)
