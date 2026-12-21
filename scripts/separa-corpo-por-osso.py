"""Separa a malha-base do CAO em objetos rígidos a partir dos pesos já aprovados.

Uso:
  blender -b --factory-startup --python scripts/separa-corpo-por-osso.py -- \
    entrada.glb saida.blend saida.glb

A entrada é preservada. Cada face da malha principal precisa ter seus vértices
vinculados integralmente ao mesmo osso. A script usa o material original em
cópias idênticas para separar as faces por grupo sem alterar UV ou aparência.
"""
import bpy
import os
import sys


def argumentos():
    args = sys.argv[sys.argv.index('--') + 1:]
    if len(args) != 3:
        raise SystemExit('esperava: entrada.glb saida.blend saida.glb')
    return tuple(os.path.abspath(x) for x in args)


def osso_da_face(obj, face):
    rotulos = []
    for vi in face.vertices:
        grupos = obj.data.vertices[vi].groups
        if not grupos:
            raise RuntimeError(f'vertice {vi} sem grupo de osso')
        rotulos.append(max(grupos, key=lambda g: g.weight).group)
    if len(set(rotulos)) != 1:
        raise RuntimeError(f'face {face.index} mistura ossos: {rotulos}')
    return rotulos[0]


def separar(obj):
    grupos_usados = sorted({osso_da_face(obj, f) for f in obj.data.polygons})
    if len(obj.data.materials) != 1:
        raise RuntimeError(f'{obj.name}: esperava um material original, recebi {len(obj.data.materials)}')
    original = obj.data.materials[0]
    slots = {}
    nomes = {}
    for gi in grupos_usados:
        nome_osso = obj.vertex_groups[gi].name
        m = original.copy()
        m.name = f'segment-material-{nome_osso}'
        slots[gi] = len(obj.data.materials)
        nomes[gi] = nome_osso
        obj.data.materials.append(m)
    for face in obj.data.polygons:
        face.material_index = slots[osso_da_face(obj, face)]

    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.select_all(action='DESELECT')
    obj.select_set(True)
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.mesh.separate(type='MATERIAL')
    bpy.ops.object.mode_set(mode='OBJECT')

    resultado = []
    for parte in bpy.context.scene.objects:
        if parte.type != 'MESH':
            continue
        materiais = [m.name for m in parte.data.materials if m and m.name.startswith('segment-material-')]
        if len(materiais) == 1:
            osso = materiais[0].removeprefix('segment-material-')
            parte.name = f'segment-{osso}'
            parte.data.name = parte.name
            if not any(mod.type == 'ARMATURE' for mod in parte.modifiers):
                raise RuntimeError(f'{parte.name}: separação perdeu o modificador Armature')
            resultado.append(parte.name)
    if len(resultado) != len(grupos_usados):
        raise RuntimeError(f'separou {len(resultado)} segmentos para {len(grupos_usados)} ossos usados')
    return sorted(resultado)


def main():
    entrada, saida_blend, saida_glb = argumentos()
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=entrada)
    obj = bpy.data.objects.get('material')
    if not obj or obj.type != 'MESH':
        raise RuntimeError('malha principal "material" ausente')
    armatures = [m.object for m in obj.modifiers if m.type == 'ARMATURE' and m.object]
    if len(armatures) != 1:
        raise RuntimeError(f'esperava uma Armature na malha-base; recebi {len(armatures)}')
    partes = separar(obj)
    print('SEGMENTOS', len(partes), json_repr(partes))
    bpy.ops.wm.save_as_mainfile(filepath=saida_blend)
    bpy.ops.export_scene.gltf(filepath=saida_glb, export_format='GLB', export_image_format='AUTO', export_skins=True,
                              export_animations=False, export_extras=True)
    print('EXPORTADOS', saida_blend, saida_glb)


def json_repr(valor):
    import json
    return json.dumps(valor, ensure_ascii=False)


if __name__ == '__main__':
    main()
