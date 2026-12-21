# Fecha a malha 'material' do corpo (aberta: arestas de borda, não-variedade,
# dobras finas que viram pontas no roupão). Não cria vértice novo: os pesos do
# rig ficam como estão. Não usa remalhe por voxel (deixa degraus visíveis).
#
# Etapas (cada uma é medida e impressa como MEDIDA):
#  1. arestas soltas, sem face, saem;
#  2. laços de borda de 2 arestas saem e laços de 3 a 110 arestas são
#     preenchidos (receita do agente 41aafc04, fbx-uniforme-v5);
#  3. dobras: faces em arestas com mais de 2 faces ou com ângulo de dobra acima
#     de 160 graus saem, e o buraco é preenchido de novo (4 voltas);
#  4. o que sobra: vértices em gravata são separados (cópias coincidentes, cada
#     lado vira variedade) e cada laço é fechado em leque seguindo o sentido da
#     face vizinha; as solas (laços grandes do corte do pedestal) são
#     trianguladas com BEAUTY;
#  5. UV e material das faces novas vêm da face vizinha.
#
# Uso: blender -b --factory-startup --python scripts/fbx-fecha-corpo.py [-- saida.blend]
#      Sem saída: salva no próprio cao-corpo-preparado-rig.blend e reexporta o GLB.
import bpy, bmesh, sys, os, math
from collections import Counter

BASE = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
ENTRADA = f"{BASE}/arte/cao-corpo/cao-corpo-preparado-rig.blend"
argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
SAIDA = argv[0] if argv else ENTRADA
LIM_DOBRA = math.radians(160)

bpy.ops.wm.open_mainfile(filepath=ENTRADA)
obj = bpy.data.objects['material']
bm = bmesh.new()
bm.from_mesh(obj.data)
for f in bm.faces:
    f.tag = True   # face original (as novas nascem com tag False)


def ilhas_faces():
    bm.faces.ensure_lookup_table()
    pai = list(range(len(bm.faces)))
    def r(i):
        while pai[i] != i:
            pai[i] = pai[pai[i]]
            i = pai[i]
        return i
    for e in bm.edges:
        fs = e.link_faces
        for f in fs[1:]:
            a, b = r(f.index), r(fs[0].index)
            if a != b:
                pai[a] = b
    return Counter(r(f.index) for f in bm.faces), r


def sentido_incoerente():
    n = 0
    for e in bm.edges:
        if len(e.link_faces) == 2:
            d = []
            for f in e.link_faces:
                for l in f.loops:
                    if l.edge == e:
                        d.append(l.vert)
            n += d[0] == d[1]
    return n


def dobras():
    n = 0
    for e in bm.edges:
        if len(e.link_faces) == 2:
            try:
                n += e.calc_face_angle() > LIM_DOBRA
            except ValueError:
                pass
    return n


def medir(etapa, completo=False):
    bm.edges.ensure_lookup_table()
    b = sum(1 for e in bm.edges if e.is_boundary)
    nm = sum(1 for e in bm.edges if not e.is_manifold)
    w = sum(1 for e in bm.edges if e.is_wire)
    m2 = sum(1 for e in bm.edges if len(e.link_faces) > 2)
    c, _ = ilhas_faces()
    extra = ''
    if completo:
        extra = (f' vertices_nao_variedade={sum(1 for v in bm.verts if not v.is_manifold)}'
                 f' dobras>160={dobras()} sentido_incoerente={sentido_incoerente()}')
    print(f'MEDIDA {etapa}: verts={len(bm.verts)} faces={len(bm.faces)} borda={b} '
          f'nao_variedade={nm} (soltas={w}, mais_de_2_faces={m2}) ilhas={len(c)}{extra}')


def lacos():
    bm.verts.ensure_lookup_table()
    bm.edges.ensure_lookup_table()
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


def limpa():
    bmesh.ops.delete(bm, geom=[e for e in bm.edges if e.is_wire], context='EDGES')
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
    c, r = ilhas_faces()
    grande = max(c, key=c.get)
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if r(f.index) != grande], context='FACES')
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
    d = [e for g in lacos() if len(g) == 2 for e in g]
    if d:
        bmesh.ops.delete(bm, geom=list(set(d)), context='EDGES')
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')


def preenche(maximo):
    novas = []
    for g in lacos():
        if 3 <= len(g) <= maximo:
            try:
                novas += bmesh.ops.holes_fill(bm, edges=g, sides=0)['faces']
            except RuntimeError:
                pass
    return novas


def tira_ruins(so_originais=False):
    # so_originais: a dobra só apaga faces da malha original; as de preenchimento
    # (que podem dobrar dentro de cavidades) ficam, senão o processo oscila.
    ruins = {f for e in bm.edges if len(e.link_faces) > 2 for f in e.link_faces}
    for e in bm.edges:
        if len(e.link_faces) == 2:
            try:
                if e.calc_face_angle() > LIM_DOBRA:
                    ruins.update(f for f in e.link_faces if f.tag or not so_originais)
            except ValueError:
                pass
    if ruins:
        bmesh.ops.delete(bm, geom=list(ruins), context='FACES')
        limpa()
    return len(ruins)


def fecha_em_leque(g):
    prox = {}
    for e in g:
        for l in e.link_faces[0].loops:
            if l.edge == e:
                a, b = l.vert, l.link_loop_next.vert
        prox.setdefault(b, []).append(a)
    ini = next(iter(prox))
    ordem, usados, v = [ini], set(), ini
    while True:
        cands = [w for w in prox.get(v, []) if (v, w) not in usados]
        if not cands:
            break
        w = cands[0]
        usados.add((v, w))
        if w == ini:
            break
        ordem.append(w)
        v = w
    if len(ordem) < 3 or len(set(ordem)) != len(ordem):
        return []
    novas = []
    for i in range(1, len(ordem) - 1):
        try:
            novas.append(bm.faces.new((ordem[0], ordem[i], ordem[i + 1])))
        except ValueError:
            pass
    return novas


medir('0-original', completo=True)

# 1. arestas soltas
bmesh.ops.delete(bm, geom=[e for e in bm.edges if e.is_wire], context='EDGES')
bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_edges], context='VERTS')
medir('1-sem-arestas-soltas')

# 2. receita do 41aafc04
for _ in range(2):
    d = [e for g in lacos() if len(g) == 2 for e in g]
    if d:
        bmesh.ops.delete(bm, geom=list(set(d)), context='EDGES')
bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_edges], context='VERTS')
preenche(110)
medir('2-lacos-de-3-a-110-preenchidos')

# 3. dobras
for volta in range(4):
    n = tira_ruins()
    preenche(110)
    print('dobras: volta', volta + 1, 'faces tiradas', n)
medir('3-sem-dobras')

# 4. laços que sobram
for rodada in range(6):
    tira_ruins(so_originais=True)
    for v in [v for v in bm.verts if not v.is_manifold and v.link_faces]:
        try:
            bmesh.utils.vert_separate(v, v.link_edges)
        except Exception:
            pass
    preenche(110)
    for g in lacos():
        if len(g) >= 3 and all(e.is_valid and e.is_boundary for e in g):
            novas = fecha_em_leque(g)
            if len(g) > 110 and novas:   # solas
                bmesh.ops.beautify_fill(bm, faces=novas, edges=list({e for f in novas for e in f.edges if not e.is_boundary and all(x in novas for x in e.link_faces)}))
    limpa()
medir('4-final', completo=True)

# 5. UV e material das faces novas: do loop vizinho do mesmo vértice
uv = bm.loops.layers.uv.active
for f in bm.faces:
    if f.tag:
        continue
    viz = [g for e in f.edges for g in e.link_faces if g.tag]
    if viz:
        f.material_index = viz[0].material_index
    if uv:
        for l in f.loops:
            fonte = next((x for x in l.vert.link_loops if x.face.tag), None)
            if fonte:
                l[uv].uv = fonte[uv].uv
    f.smooth = viz[0].smooth if viz else True

bm.to_mesh(obj.data)
obj.data.update()
bpy.ops.wm.save_as_mainfile(filepath=SAIDA)
if SAIDA == ENTRADA:
    bpy.ops.export_scene.gltf(filepath=f"{BASE}/arte/cao-corpo/cao-corpo-rig.glb", export_format='GLB',
                              export_image_format='AUTO', export_animations=False, export_skins=True)
print('FECHA CORPO OK', SAIDA)
