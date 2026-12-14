# Veste o corpo: recorta a casca dos vertices vestidos (mascara em 3D por
# altura + distancia do eixo), infla sobre a armadura e pinta a cor da peca
# por vertice. Exporta um GLB com corpo + cascas de uniforme.
# Uso: blender -b --factory-startup --python scripts/fbx-uniforme.py -- <saida.glb>
import bpy, bmesh, sys
import numpy as np

argv = sys.argv[sys.argv.index('--') + 1:]
glb = argv[0]
BASE = "/Users/lucascardoso/.paseo/worktrees/3sq38sfp/icone-cao"

bpy.ops.wm.open_mainfile(filepath=f"{BASE}/arte/cao-corpo/cao-corpo-preparado-rig.blend")
obj = bpy.data.objects['material']
me = obj.data

# Mascara em 3D: altura normalizada + distancia radial do eixo de altura.
cos = np.empty(len(me.vertices) * 3)
me.vertices.foreach_get('co', cos)
cos = cos.reshape(-1, 3)
ext = cos.max(axis=0) - cos.min(axis=0)
eixo = int(np.argmax(ext))
norm_h = (cos[:, eixo] - cos[:, eixo].min()) / ext[eixo]
radial = np.sqrt(np.sum((cos - cos.mean(axis=0))[:, [i for i in range(3) if i != eixo]] ** 2, axis=1))

# Cada uniforme: pecas (altura_min, altura_max, cor RGB). A ultima peca que
# alcancar o vertice vence, entao a faixa pinta por cima do tecido base.
UNIFORMES = {
    'criadora': [
        (0.26, 0.62, (0.45, 0.08, 0.16)),    # roupao de seda vinho
        (0.26, 0.29, (0.05, 0.05, 0.06)),    # barra de renda preta
        (0.50, 0.545, (0.0, 0.686, 0.941)),  # faixa azul da plataforma
    ],
    'bombeiro': [
        (0.26, 0.62, (0.55, 0.10, 0.08)),    # casaco vermelho
        (0.42, 0.50, (0.90, 0.75, 0.15)),    # faixa refletiva
        (0.26, 0.29, (0.90, 0.75, 0.15)),    # barra refletiva
    ],
    'medico': [
        (0.26, 0.62, (0.92, 0.93, 0.94)),    # jaleco branco
        (0.44, 0.545, (0.06, 0.55, 0.45)),   # camisa verde-cirurgica
    ],
    'chef': [
        (0.26, 0.62, (0.90, 0.89, 0.86)),    # túnica branca
        (0.26, 0.29, (0.70, 0.08, 0.08)),    # barra do avental vermelha
        (0.50, 0.545, (0.70, 0.08, 0.08)),   # cinto do avental
    ],
    'astronauta': [
        (0.26, 0.62, (0.88, 0.90, 0.92)),    # traje pressurizado
        (0.42, 0.50, (0.95, 0.45, 0.05)),    # faixa laranja de missão
        (0.26, 0.29, (0.95, 0.45, 0.05)),
    ],
    'policial': [
        (0.26, 0.62, (0.10, 0.14, 0.28)),    # farda azul-marinho
        (0.42, 0.50, (0.75, 0.76, 0.78)),    # faixa prateada
        (0.50, 0.545, (0.75, 0.60, 0.20)),   # cinto dourado
    ],
    'mecanico': [
        (0.26, 0.62, (0.20, 0.32, 0.48)),    # macacão azul-jeans
        (0.42, 0.50, (0.95, 0.45, 0.05)),    # faixa laranja do oficina
    ],
}
INFLACAO = 0.010

def linear(c):
    # As cores sao pensadas em sRGB; o atributo de cor do glTF espera linear.
    return tuple(v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4 for v in c)

for nome, pecas in UNIFORMES.items():
    cor_vert = np.zeros((len(cos), 4), dtype=np.float32)
    cor_vert[:, 3] = 1.0
    for h0, h1, cor in pecas:
        dentro = (norm_h >= h0) & (norm_h <= h1) & (radial <= 0.30)
        cor_vert[dentro, :3] = linear(cor)
    vestido = cor_vert[:, :3].sum(axis=1) > 0
    print(nome, 'vertices vestidos:', int(vestido.sum()), 'de', len(cos))
    if vestido.sum() < 100:
        sys.exit(f'uniforme {nome}: mascara quase vazia, eixo de altura errado?')

    casca = obj.copy()
    casca.data = me.copy()
    casca.name = f'uniforme-{nome}'
    bpy.context.collection.objects.link(casca)

    bm = bmesh.new()
    bm.from_mesh(casca.data)
    bm.verts.ensure_lookup_table()
    bm.faces.ensure_lookup_table()

    # Cor por vertice, antes de cortar (indices batem com o mesh original).
    camada = bm.verts.layers.float_color.new('cor')
    for v in bm.verts:
        v[camada] = cor_vert[v.index]

    # Corta os nus: apagar o vertice leva junto as faces dele. Coleta antes,
    # porque as referencias do bmesh ficam obsoletas a cada remocao.
    nus = [v for v in bm.verts if not vestido[v.index]]
    bmesh.ops.delete(bm, geom=nus, context='VERTS')

    # Infla ao longo da normal para a casca assentar sobre a armadura.
    bm.verts.ensure_lookup_table()
    bm.normal_update()
    for v in bm.verts:
        v.co += v.normal * INFLACAO

    bm.to_mesh(casca.data)
    bm.free()
    casca.data.update()
    casca.data.name = f'uniforme-{nome}'

    # A cor precisa ser a camada ativa para o exportador glTF levar como COLOR_0.
    cor_malha = casca.data.color_attributes.get('cor')
    casca.data.color_attributes.active_color = cor_malha
    # A cor de render (que o exportador glTF leva como COLOR_0) precisa apontar
    # para a mesma camada, senao sai branca.
    nomes = [a.name for a in casca.data.color_attributes]
    casca.data.color_attributes.render_color_index = nomes.index('cor')

    # Material fosco branco: a cor vem do atributo de vertice (COLOR_0).
    mat = bpy.data.materials.new(f'mat-{nome}')
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes['Principled BSDF']
    bsdf.inputs['Base Color'].default_value = (1, 1, 1, 1)
    bsdf.inputs['Roughness'].default_value = 0.45
    bsdf.inputs['Metallic'].default_value = 0.0
    casca.data.materials.clear()
    casca.data.materials.append(mat)

    # Segue o rig igual ao corpo.
    for m in obj.modifiers:
        if m.type == 'ARMATURE':
            novo = casca.modifiers.new(m.name, 'ARMATURE')
            novo.object = m.object
    print('CASCA OK', nome, len(casca.data.vertices), 'verts')
    for attr in casca.data.color_attributes:
        print('  cor attr:', attr.name, attr.domain, attr.data_type, 'ativo:', casca.data.color_attributes.active_color.name if casca.data.color_attributes.active_color else None)
    amostra = casca.data.attributes.get('cor')
    if amostra:
        vals = np.empty(len(casca.data.vertices) * 4, dtype=np.float32)
        amostra.data.foreach_get('color', vals)
        print('  primeiras cores:', vals[:8].round(3))

bpy.ops.export_scene.gltf(filepath=glb, export_format='GLB', export_image_format='AUTO', export_animations=False, export_skins=True)
print('GLB OK', glb)
