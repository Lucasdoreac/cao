// Pós-exportação dos GLB do rig, uniforme e roupão v4. Rodar da raiz:
// node scripts/fbx-boca.mjs (requer ImageMagick). Mantém os buffers do Blender.
import { readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { BoxGeometry, ExtrudeGeometry, ShapePath, ShapeUtils } from 'three';
import { PECAS_DA_BOCA } from '../estudio/src/boca.js';

const dados = JSON.parse(readFileSync('public/arte/cao.json'));
const foto = execFileSync('magick', ['public/arte/cao-4096.webp', '-crop', '1200x400+1456+3204', '+repage', 'png:-'], {maxBuffer: 4000000});
const escala = 0.000325; // distância entre os centros do C e do O no FBX / na prancha
const plano = 0.110;
const boca = PECAS_DA_BOCA.map(nome => {
  // Mesma extrusão de geometrias() em src/gl/cao.js, sem o canvas do navegador.
  const caminho = new ShapePath();
  for (const a of dados.pieces[nome]) {
    caminho.moveTo(a[0], a[1]);
    for (let i = 2; i < a.length; i += 2) caminho.lineTo(a[i], a[i+1]);
  }
  const formas = caminho.toShapes(true).filter(s => Math.abs(ShapeUtils.area(s.getPoints())) >= 40);
  const geo = new ExtrudeGeometry(formas, {depth:6, bevelSegments:1, bevelThickness:0.65, bevelSize:0.45, curveSegments:4});
  geo.scale(escala, -escala, -escala);
  geo.translate(-514*escala, 0.747 + 851*escala, plano + 6*escala);
  return {nome, geo};
});
// Fundo do próprio recorte. A espessura entra na chapa da mandíbula.
const fundo = new BoxGeometry(300*escala, 100*escala, .016).toNonIndexed();
fundo.translate(0,.747,plano-.008);

function u32(n) {
  const buf = Buffer.alloc(4);
  buf.writeUInt32LE(n);
  return buf;
}
function aplicar(arquivo) {
  const glb = readFileSync(arquivo);
  const fim = 20 + glb.readUInt32LE(12);
  const doc = JSON.parse(glb.subarray(20,fim));
  if (doc.meshes.some(m => m.name === 'boca-oficial')) return;
  const bin = glb.subarray(fim+8);
  const corpo = doc.meshes.findIndex(m => m.name === 'material');
  const pai = doc.nodes.find(n => n.mesh === corpo);
  const osso = doc.skins[pai.skin].joints.findIndex(i => doc.nodes[i].name === 'head');
  const pos = doc.accessors[doc.meshes[corpo].primitives[0].attributes.POSITION];
  if (osso < 0 || pos.componentType !== 5126 || pos.type !== 'VEC3' || doc.bufferViews[pos.bufferView].byteStride)
    throw Error('Formato de rig inesperado');
  // Rebaixa só os relevos da boca antiga, sem cortar a malha nem alterar os pesos.
  const xyz = new Float32Array(bin.buffer, bin.byteOffset + (doc.bufferViews[pos.bufferView].byteOffset ?? 0) + (pos.byteOffset ?? 0), pos.count*3);
  let alterados = 0;
  for (let i=0; i<xyz.length; i+=3) {
    if (Math.abs(xyz[i]) < .048 && Math.abs(xyz[i+1]-.747) < .016 && xyz[i+2] > .105) {
      xyz[i+2] = .105 + (xyz[i+2]-.105)*.2;
      alterados++;
    }
  }
  if (!alterados) throw Error('Boca antiga ausente');
  const partes = [bin];
  let tamanho = bin.length;
  function anexar(bytes) {
    const indice = doc.bufferViews.push({buffer:0, byteOffset:tamanho, byteLength:bytes.length})-1;
    const pad = Buffer.alloc((4-bytes.length%4)%4);
    partes.push(bytes,pad);
    tamanho += bytes.length+pad.length;
    return indice;
  }
  function atributo(array, type, limites={}) {
    const componentes = Number(type.at(-1));
    return doc.accessors.push({bufferView:anexar(Buffer.from(array.buffer)), componentType:array instanceof Uint16Array ? 5123 : 5126,
      type, count:array.length/componentes, ...limites})-1;
  }
  const source = doc.images.push({bufferView:anexar(foto),mimeType:'image/png'})-1;
  const mapa = {index:doc.textures.push({source})-1};
  const face = doc.materials.push({name:'boca-prancha',pbrMetallicRoughness:{baseColorTexture:mapa, metallicFactor:.2,roughnessFactor:.58},
    emissiveTexture:mapa,emissiveFactor:[.16,.16,.16]})-1;
  const cobre = doc.materials.push({name:'boca-cobre',pbrMetallicRoughness:{baseColorFactor:[.423,.091,.0075,1],metallicFactor:.6,roughnessFactor:.38}})-1;
  const primitives = [];
  for (const {nome,geo} of [...boca,{nome:'fundo',geo:fundo}]) {
    geo.computeVertexNormals();
    for (const {start,count,materialIndex} of geo.groups) {
      const p = geo.attributes.position.array.slice(start*3,(start+count)*3);
      const n = geo.attributes.normal.array.slice(start*3,(start+count)*3);
      const uv = new Float32Array(count*2);
      const j = new Uint16Array(count*4), w = new Float32Array(count*4);
      const min = [Infinity,Infinity,Infinity], max = min.map(v=>-v);
      for (let i=0;i<count;i++) {
        for(let k=0;k<3;k++){
          min[k]=Math.min(min[k],p[3*i+k]);
          max[k]=Math.max(max[k],p[3*i+k]);
        }
        if (!Math.hypot(...n.subarray(i*3,i*3+3))) n[i*3+2]=1;
        uv[i*2]=.5+p[i*3]/(300*escala);
        uv[i*2+1]=.5-(p[i*3+1]-.747)/(100*escala);
        j[i*4]=osso;
        w[i*4]=1;
      }
      primitives.push({extras:{nome},material:geo!==fundo && materialIndex===1 ? cobre : face,
        attributes:{POSITION:atributo(p,'VEC3',{min,max}), NORMAL:atributo(n,'VEC3'), TEXCOORD_0:atributo(uv,'VEC2'),
          JOINTS_0:atributo(j,'VEC4'), WEIGHTS_0:atributo(w,'VEC4')}});
    }
  }
  const mesh = doc.meshes.push({name:'boca-oficial',primitives})-1;
  const node = doc.nodes.push({name:'boca-oficial',mesh,skin:pai.skin})-1;
  doc.scenes[doc.scene].nodes.push(node);
  doc.buffers[0].byteLength=tamanho;
  const json=Buffer.from(JSON.stringify(doc));
  const pad=Buffer.alloc((4-json.length%4)%4,32);
  const len=json.length+pad.length;
  writeFileSync(arquivo,Buffer.concat([glb.subarray(0,8),u32(28+len+tamanho),u32(len),Buffer.from('JSON'),json,pad,u32(tamanho),Buffer.from('BIN\0'),...partes]));
  console.log(arquivo,alterados,primitives.length);
}
for(const tipo of ['roupao-v4','rig','vestido']) aplicar('arte/cao-corpo/cao-corpo-'+tipo+'.glb');
