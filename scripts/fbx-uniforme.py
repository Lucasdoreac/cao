# Veste o corpo: recorta a casca dos vertices vestidos (mascara em 3D por
# altura + distancia do eixo), infla sobre a armadura e pinta a cor da peca
# por vertice. Exporta um GLB com corpo + cascas de uniforme.
# Uso: blender -b --factory-startup --python scripts/fbx-uniforme.py -- <saida.glb>
import bpy, bmesh, sys, os
import numpy as np

argv = sys.argv[sys.argv.index('--') + 1:]
glb = argv[0]
BASE = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))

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
    # Roupao de veludo vinho (direcao/roupao-criadora.md): o tecido base vem
    # daqui; gola em V, debrum, faixa e punhos vem de ROUPAO, mais abaixo.
    'criadora': [
        (0.26, 0.62, (0.42, 0.06, 0.12)),    # veludo vinho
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

# Detalhes do roupao em coordenadas do corpo (Blender: z para cima, frente em
# y negativo). Medidas do rig: anel da cintura em z 0,42-0,47 (y -0,09 na
# frente), cintura mais fina em 0,48-0,50, peito de 0,52 a 0,64.
VINHO_ESCURO = (0.13, 0.015, 0.035)
DOURADO = (0.62, 0.44, 0.17)  # latao velho, nao amarelo
def roupao(cos, cor_vert, vestido):
    x, y, z = cos[:, 0], cos[:, 1], cos[:, 2]
    frente = y < -0.02
    # Gola xale em V: fecha na faixa (z 0,47) e abre ate |x| 0,075 no pescoco.
    meia = np.clip((z - 0.47) / 0.17, 0, 1) * 0.075
    alto = (z > 0.47) & (z < 0.65)
    decote = frente & alto & (np.abs(x) < meia - 0.016)
    vestido &= ~decote                                  # peito de metal aparece
    # Debrum so na borda externa do V e acima do no, para nao borrar a faixa.
    debrum = frente & alto & (z > 0.49) & (np.abs(x) >= meia - 0.016) & (np.abs(x) <= meia + 0.004)
    cor_vert[debrum & vestido, :3] = linear(DOURADO)
    # Faixa amarrada: cinta escura, no um pouco a esquerda e duas pontas caidas.
    cinta = (z >= 0.425) & (z <= 0.475) & (np.abs(x) < 0.15)
    no = frente & (x > -0.060) & (x < -0.010) & (z >= 0.41) & (z <= 0.49)
    pontas = frente & (z >= 0.33) & (z < 0.425) & (((x > -0.058) & (x < -0.040)) | ((x > -0.030) & (x < -0.012)))
    for m in (cinta, no, pontas):
        cor_vert[m & vestido, :3] = linear(VINHO_ESCURO)
    cor_vert[no & vestido, :3] = linear((0.20, 0.025, 0.05))  # no com luz propria
    # Punhos dourados na boca da manga.
    punho = (np.abs(x) > 0.15) & (z >= 0.309) & (z <= 0.33)
    cor_vert[punho & vestido, :3] = linear(DOURADO)
    return vestido

def _laços_de_borda(bm):
    # Agrupa as arestas de borda em laços (componentes conectados).
    bordas = [e for e in bm.edges if e.is_boundary]
    par = {}
    def raiz(v):
        par.setdefault(v, v)
        while par[v] != v:
            v = par[v]
        return v
    for e in bordas:
        par[raiz(e.verts[0].index)] = raiz(e.verts[1].index)
    gr = {}
    for e in bordas:
        gr.setdefault(raiz(e.verts[0].index), []).append(e)
    return list(gr.values())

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
    if nome == 'criadora':
        vestido = roupao(cos, cor_vert, vestido)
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
    if nome == 'criadora':
        # Fecha os furos da casca (vindos dos furos do proprio corpo e do corte):
        # apaga as arestas duplicadas (laços de 2 arestas, sem area) e preenche
        # os laços de 3 a 110 arestas. A borda da mascara (laços maiores) fica.
        bm.edges.ensure_lookup_table()
        for _ in range(2):
            gr = _laços_de_borda(bm)
            dup = [e for g in gr if len(g) == 2 for e in g]
            if dup:
                bmesh.ops.delete(bm, geom=list(set(dup)), context='EDGES')
        for g in _laços_de_borda(bm):
            if 3 <= len(g) <= 110:
                try:
                    bmesh.ops.holes_fill(bm, edges=g, sides=0)
                except RuntimeError:
                    pass

    if nome == 'criadora':
        # Tira os fragmentos soltos do corte (pontas no peito, perto do decote):
        # ilhas de faces ligadas entre si com menos de 300 faces.
        bm.faces.ensure_lookup_table()
        pai = {}
        def _raiz(f):
            pai.setdefault(f, f)
            while pai[f] != f:
                f = pai[f]
            return f
        for aresta in bm.edges:
            fs = aresta.link_faces
            for a in fs[1:]:
                pai[_raiz(a)] = _raiz(fs[0])
        ilhas = {}
        for f in bm.faces:
            ilhas.setdefault(_raiz(f), []).append(f)
        soltas = [f for ilha in ilhas.values() if len(ilha) < 300 for f in ilha]
        bmesh.ops.delete(bm, geom=soltas, context='FACES')
        # Pontas: faces alongadas (aresta com mais de 2 cm) so no peito e no pescoco.
        bm.edges.ensure_lookup_table()
        # So no peito e no pescoco (V do decote), onde o corte deixa as pontas.
        longas = [f for f in bm.faces if max(e.calc_length() for e in f.edges) > 0.02
                  and f.calc_center_median().z > 0.50 and abs(f.calc_center_median().x) < 0.14
                  and f.calc_center_median().y < 0.0]
        bmesh.ops.delete(bm, geom=longas, context='FACES')
        print('criadora: faces alongadas removidas', len(longas))
        print('criadora: ilhas removidas', sum(1 for i in ilhas.values() if len(i) < 300), 'faces', len(soltas))
    # Veludo: alisa a casca para os rebites da armadura nao virarem bolhas.
    bm.verts.ensure_lookup_table()
    if nome == 'criadora':
        for _ in range(40):
            bmesh.ops.smooth_vert(bm, verts=bm.verts, factor=0.5, use_axis_x=True, use_axis_y=True, use_axis_z=True)
    # Infla ao longo da normal para a casca assentar sobre a armadura.
    bm.normal_update()
    inflacao = INFLACAO * 1.8 if nome == 'criadora' else INFLACAO  # o alisado encolhe
    for v in bm.verts:
        v.co += v.normal * inflacao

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
    cor_no = mat.node_tree.nodes.new('ShaderNodeVertexColor')
    cor_no.layer_name = 'cor'
    mat.node_tree.links.new(cor_no.outputs['Color'], bsdf.inputs['Base Color'])
    bsdf.inputs['Base Color'].default_value = (1, 1, 1, 1)
    bsdf.inputs['Roughness'].default_value = 0.45
    bsdf.inputs['Metallic'].default_value = 0.0
    if nome == 'criadora':
        # Veludo: fosco, com brilho de fibra nas bordas (vai como KHR_materials_sheen).
        bsdf.inputs['Roughness'].default_value = 0.85
        bsdf.inputs['Sheen Weight'].default_value = 0.6
        bsdf.inputs['Sheen Roughness'].default_value = 0.35
        bsdf.inputs['Sheen Tint'].default_value = (0.95, 0.55, 0.60, 1)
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
