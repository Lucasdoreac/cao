#!/usr/bin/env node
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';
import { tmpdir } from 'node:os';
import { deflateSync, inflateSync } from 'node:zlib';
import { EventEmitter } from 'node:events';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const BASE = 'b744eeade047bc6fda08ed33476a70491e4b5d27';
const EXPECTED_BLOBS = Object.freeze({
  'arte/cao-corpo/cao-corpo-rig.glb': 'c118cc5fef6e41730cdf19aa9968e644e84f12ed',
  'arte/cao-corpo/cao-corpo-roupao-v4.glb': '75b4350e0000062713bf34c2280e63fa495ae06e',
});
const SOURCE_BLOBS = Object.freeze({
  'estudio/src/corpo.js': '89c1245e6c0f821b1152e0e9553a20ce6e30e70b',
  'estudio/corpo.html': '139a280f4dd044862d9e8e1517d06863d5ec37e0',
  'estudio/navegador.mjs': 'a95c57810f9672348955f6f16767de5919281dfb',
  'estudio/sonda-esticados.mjs': '3c861721e2c6acffb91de1aa7d9f2088960d0484',
  'estudio/README.md': '2e4c8c5a267ae5a15195dabd3e81526ec04d1ca2',
  'scripts/fbx-rig.py': '32479ca99c1922fc9625468383eec87f4a8b4757',
  'scripts/fbx-roupao-v4.py': '93cf992f8edfa0709e7d1bf51d76df6bf3c8510b',
  'direcao/auditoria-corpo-inteiro.md': '3dff2c942a367e345cbbdda48c4efdd052879242',
  'direcao/roupao-criadora.md': 'dae65377788d70f81a18b2aa797b774a01348b0a',
  '.github/workflows/ci.yml': '856aa6da673245207956f870939ce56ce7df47b8',
});
const BROWSER_HELPER_BLOB = Object.freeze({ path: 'provas/interacao-navegador.mjs', blob: '7ac2137b6fe5da67727d4f71e36f44899ae5a0e7' });

export const manifest = Object.freeze({
  gate: 'PLAN_READY_POSE', planner: 'Planner512441f1', base: { repository: 'Lucasdoreac/cao', commit: BASE },
  files: ['estudio/pose-sentado.test.mjs', 'estudio/provas/pose-sentado.html'],
  glb_blobs: EXPECTED_BLOBS, text_source_blobs: SOURCE_BLOBS, browser_helper_blob: BROWSER_HELPER_BLOB,
  pose_contract: {
    bind: 'bone.quaternion = capturedRestQuaternion * localDelta; pivots and names come from loaded GLB runtime',
    floor_datum: 'GLB world Y=0; rest lower bound must independently fall within +/-0.01 m or the pose gate remains HOLD',
    exploratory_pose: 'NOT_EXECUTED; no joint angles or pivots proposed without documented envelope',
    limits: { foot_contact_m: 0.01, penetration_m: 0.01, positive_skinned_edge_growth_m: 0.02, cycle_quaternion_degrees: 0.1, cycle_foot_or_root_m: 0.001 },
    required_contacts: ['pelvis/seat support', 'left foot', 'right foot'],
    visual_approval: 'NOT_CLAIMED',
  },
  envelope_gate: 'HOLD_NO_DOCUMENTED_JOINT_LIMITS',
  robe_gate: 'HOLD_ASSET_ROBE_DRAPE_UNTIL_CI_GEOMETRY_AND_VISUAL_REVIEW',
  sequence: ['vestido', 'sentar', 'retirar_robe', 'robe_no_piso', 'levantar_e_vestir', 'ajustar_com_delta_aceno_existente', 'repouso_pronto_ao_trabalho'],
  ci_artifact_directory: '.shots/interacao/pose-sentado',
  browser: { implementation: 'native CDP pipe modeled on pinned provas/interacao-navegador.mjs', dependency: 'project-locked Vite createServer + Node built-ins + native Chrome; no Playwright or navegador.mjs import', probe_flag: 'CAO_POSE_CI_PROBE=1' },
  probe_plan: { workflow: 'separate temporary Free CI workflow; not created in this two-file candidate', command: 'CAO_POSE_CI_PROBE=1 node --test estudio/pose-sentado.test.mjs', runner_requirement: 'checkout exact base, npm ci from its lock, and provide google-chrome or CHROME executable', artifact: '.shots/interacao/pose-sentado/metrics.json and PNG capture', normal_ci: 'explicit skip unless probe flag is set' },
  tests: ['exact Git blob and pinned text source checks', 'pure negative tests for NaN/empty/inconsistent skin edges', 'pure PNG pixel decode rejects black 1280x900 capture', 'structural finite body snapshot negative tests', 'Vite contract plus actual probe entry call-graph check', 'CDP transport/process exit separation, TERM/KILL escalation, delayed close, and profile retention', 'runtime GLTF skeleton identity and pivots', 'fail-closed datum/joint-envelope HOLD before pose mutation', 'robe node/skin inspection with body retained and drape HOLD'],
  next: 'DOT_TESTER',
});

function gitBlobSha(bytes) {
  return createHash('sha1').update(`blob ${bytes.length}\0`).update(bytes).digest('hex');
}

export function measureEdgeGrowth(rest, posed) {
  const validate = (s, label) => {
    assert.ok(s && typeof s.name === 'string' && s.name.length, `${label}: mesh sem nome`);
    assert.equal(s.skinValid, true, `${label}: skin/index inválido`);
    assert.ok(Number.isInteger(s.vertexCount) && s.vertexCount > 0, `${label}: vertexCount vazio`);
    assert.ok(Array.isArray(s.positions) && s.positions.length === s.vertexCount, `${label}: conjunto de vértices inconsistente`);
    assert.ok(Array.isArray(s.edges) && s.edges.length > 0, `${label}: arestas vazias`);
    for (const p of s.positions) assert.ok(Array.isArray(p) && p.length === 3 && p.every(Number.isFinite), `${label}: posição não finita`);
    const seen = new Set();
    for (const edge of s.edges) {
      assert.ok(Array.isArray(edge) && edge.length === 2 && edge.every(Number.isInteger), `${label}: aresta inválida`);
      const [a,b] = edge;
      assert.ok(a >= 0 && b >= 0 && a < s.vertexCount && b < s.vertexCount && a !== b, `${label}: índice de aresta fora da malha`);
      const key = `${Math.min(a,b)},${Math.max(a,b)}`;
      assert.equal(seen.has(key), false, `${label}: aresta duplicada`); seen.add(key);
    }
  };
  validate(rest, 'repouso'); validate(posed, 'pose');
  assert.equal(posed.name, rest.name, 'a identidade da malha mudou');
  assert.equal(posed.vertexCount, rest.vertexCount, 'vertexCount mudou entre repouso e pose');
  assert.deepEqual(posed.edges, rest.edges, 'topologia de arestas mudou entre repouso e pose');
  let max = 0, checked = 0, over = 0;
  for (const [a,b] of rest.edges) {
    const r=rest.positions[a], s=rest.positions[b], p=posed.positions[a], q=posed.positions[b];
    const growth=Math.hypot(p[0]-q[0],p[1]-q[1],p[2]-q[2])-Math.hypot(r[0]-s[0],r[1]-s[1],r[2]-s[2]);
    assert.ok(Number.isFinite(growth), `${rest.name}: crescimento de aresta não finito`);
    max=Math.max(max,growth); if(growth>0.02)over++; checked++;
  }
  assert.ok(checked > 0, `${rest.name}: nenhuma aresta foi medida`);
  return { mesh: rest.name, edges_checked: checked, max_positive_growth_m: max, edges_over_0_02m: over };
}

export function convexHullAreaXZ(points) {
  assert.ok(Array.isArray(points) && points.length >= 3, 'menos de três pontos de contato');
  const unique = new Map();
  for (const p of points) {
    assert.ok(Array.isArray(p) && p.length === 3 && p.every(Number.isFinite), 'ponto de contato não finito');
    unique.set(`${p[0]},${p[2]}`, [p[0],p[2]]);
  }
  const sorted=[...unique.values()].sort((a,b)=>a[0]-b[0]||a[1]-b[1]);
  assert.ok(sorted.length>=3, 'pontos de contato coincidentes');
  const cross=(o,a,b)=>(a[0]-o[0])*(b[1]-o[1])-(a[1]-o[1])*(b[0]-o[0]);
  const lower=[];for(const p of sorted){while(lower.length>=2&&cross(lower.at(-2),lower.at(-1),p)<=0)lower.pop();lower.push(p);}
  const upper=[];for(const p of [...sorted].reverse()){while(upper.length>=2&&cross(upper.at(-2),upper.at(-1),p)<=0)upper.pop();upper.push(p);}
  lower.pop();upper.pop();const hull=[...lower,...upper];
  assert.ok(hull.length>=3, 'suporte colinear, sem área');
  let twice=0;for(let i=0;i<hull.length;i++){const a=hull[i],b=hull[(i+1)%hull.length];twice+=a[0]*b[1]-b[0]*a[1];}
  const area=Math.abs(twice)/2;assert.ok(Number.isFinite(area)&&area>0,'área convexa não positiva ou não finita');return area;
}

export function inspectPngPixels(bytes) {
  assert.ok(Buffer.isBuffer(bytes) || bytes instanceof Uint8Array, 'captura PNG ausente');
  const png=Buffer.from(bytes);
  assert.ok(png.length>=57&&png.length<=64*1024*1024&&png.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])), 'PNG inválido, truncado ou grande demais');
  const crc32=data=>{let crc=0xffffffff;for(const byte of data){crc^=byte;for(let k=0;k<8;k++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);}return(crc^0xffffffff)>>>0;};
  let offset=8,header=null,ended=false;const idat=[];
  while(offset+12<=png.length){
    const length=png.readUInt32BE(offset),end=offset+12+length;
    assert.ok(length<=64*1024*1024&&end<=png.length,'chunk PNG inválido/truncado');
    const type=png.toString('ascii',offset+4,offset+8),data=png.subarray(offset+8,offset+8+length),expected=png.readUInt32BE(offset+8+length);
    if(offset===8)assert.equal(type,'IHDR','IHDR deve ser o primeiro chunk');
    assert.equal(crc32(png.subarray(offset+4,offset+8+length)),expected,`CRC PNG inválido (${type})`);
    if(type==='IHDR'){assert.equal(header,null,'IHDR duplicado');assert.equal(length,13,'IHDR inválido');header={width:data.readUInt32BE(0),height:data.readUInt32BE(4),depth:data[8],color:data[9],compression:data[10],filter:data[11],interlace:data[12]};}
    else if(type==='IDAT')idat.push(data);
    else if(type==='IEND'){assert.equal(length,0,'IEND inválido');ended=true;offset=end;break;}
    offset=end;
  }
  assert.ok(header&&ended&&idat.length&&offset===png.length,'estrutura PNG incompleta ou dados após IEND');
  const channels=header.color===6?4:header.color===2?3:0;
  assert.ok(header.width>0&&header.height>0&&header.width<=8192&&header.height<=8192&&header.width*header.height<=16_000_000,'dimensões PNG fora do limite');
  assert.ok(channels&&header.depth===8&&header.compression===0&&header.filter===0&&header.interlace===0,'formato PNG não suportado pelo validador seguro');
  const rowBytes=header.width*channels,expectedSize=(rowBytes+1)*header.height;
  let raw;try{raw=inflateSync(Buffer.concat(idat),{maxOutputLength:expectedSize});}catch(error){throw new Error(`dados PNG não descomprimem: ${error.message}`);}
  assert.equal(raw.length,expectedSize,'tamanho de pixels PNG inconsistente');
  const pixels=Buffer.alloc(rowBytes*header.height),paeth=(a,b,c)=>{const p=a+b-c,pa=Math.abs(p-a),pb=Math.abs(p-b),pc=Math.abs(p-c);return pa<=pb&&pa<=pc?a:pb<=pc?b:c;};
  for(let y=0;y<header.height;y++){
    const src=y*(rowBytes+1),dst=y*rowBytes,filter=raw[src];assert.ok(filter<=4,'filtro PNG inválido');
    for(let x=0;x<rowBytes;x++){
      const a=x>=channels?pixels[dst+x-channels]:0,b=y?pixels[dst-rowBytes+x]:0,c=y&&x>=channels?pixels[dst-rowBytes+x-channels]:0;
      const predictor=filter===0?0:filter===1?a:filter===2?b:filter===3?Math.floor((a+b)/2):paeth(a,b,c);
      pixels[dst+x]=(raw[src+1+x]+predictor)&255;
    }
  }
  let opaque=0,nonuniform=0,min=255,max=0;const colors=new Set();
  const lumaAt=i=>Math.round((pixels[i]*54+pixels[i+1]*183+pixels[i+2]*19)/256);
  for(let y=0;y<header.height;y++)for(let x=0;x<header.width;x++){
    const i=(y*header.width+x)*channels,r=pixels[i],g=pixels[i+1],b=pixels[i+2],a=channels===4?pixels[i+3]:255,luma=Math.round((r*54+g*183+b*19)/256);
    if(a>0)opaque++;min=Math.min(min,luma);max=Math.max(max,luma);if(colors.size<256)colors.add(`${r},${g},${b},${a}`);
    if((x&&Math.abs(luma-lumaAt(i-channels))>=8)||(y&&Math.abs(luma-lumaAt(i-rowBytes))>=8))nonuniform++;
  }
  const total=header.width*header.height,stats={width:header.width,height:header.height,opaque_fraction:opaque/total,distinct_colors:colors.size,luminance_range:max-min,nonuniform_fraction:nonuniform/total};
  assert.ok(stats.opaque_fraction>=0.01&&stats.distinct_colors>=8&&stats.luminance_range>=8&&stats.nonuniform_fraction>=0.001,'PNG sem conteúdo visual suficiente');
  return stats;
}

export function validateCaptureHashes(items, requireDistinct = true) {
  assert.ok(Array.isArray(items) && items.length > 0, 'nenhuma captura');
  for (const item of items) {
    assert.ok(item&&Number.isInteger(item.bytes)&&item.bytes>1024&&/^[a-f0-9]{64}$/.test(item.sha256),'captura vazia/inválida');
    const p=item.pixels;assert.ok(p&&Number.isInteger(p.width)&&p.width>0&&Number.isInteger(p.height)&&p.height>0&&Number.isFinite(p.opaque_fraction)&&p.opaque_fraction>=0.01&&Number.isInteger(p.distinct_colors)&&p.distinct_colors>=8&&Number.isFinite(p.luminance_range)&&p.luminance_range>=8&&Number.isFinite(p.nonuniform_fraction)&&p.nonuniform_fraction>=0.001,'captura PNG preta/vazia ou prova de pixels ausente');
  }
  if (requireDistinct) assert.ok(new Set(items.map(x=>x.sha256)).size===items.length, 'capturas idênticas; render/câmera não mudou');
  return { count: items.length, distinct: new Set(items.map(x=>x.sha256)).size };
}

export async function renderCaptureSequence(views, render, capture) {
  const out=[];
  for(const view of views){await render(view);out.push(await capture(view));}
  return out;
}

export function assertBodyPreserved(before, after) {
  assert.ok(Array.isArray(before) && Array.isArray(after) && before.length>0 && before.length===after.length, 'malhas do corpo ausentes/inconsistentes');
  const validate=(s,label)=>{
    assert.ok(s&&typeof s.meshId==='string'&&s.meshId.length&&typeof s.name==='string'&&s.name.length,`${label}: identidade de malha ausente`);
    assert.ok(s.rootPose&&Array.isArray(s.rootPose.position)&&s.rootPose.position.length===3&&s.rootPose.position.every(Number.isFinite)&&Array.isArray(s.rootPose.quaternion)&&s.rootPose.quaternion.length===4&&s.rootPose.quaternion.every(Number.isFinite),`${label}: rootPose ausente/inválido`);
    assert.ok(Array.isArray(s.bonePose)&&s.bonePose.length>0&&s.bonePose.every(entry=>Array.isArray(entry)&&entry.length===2&&typeof entry[0]==='string'&&entry[0].length&&Array.isArray(entry[1])&&entry[1].length===4&&entry[1].every(Number.isFinite)),`${label}: bonePose ausente/inválido`);
    assert.equal(new Set(s.bonePose.map(([id])=>id)).size,s.bonePose.length,`${label}: bonePose duplicado`);
    assert.ok(typeof s.vertexHash==='string'&&/^[a-f0-9]{64}$/.test(s.vertexHash),`${label}: hash de vértices ausente/inválido`);
    assert.equal(s.visible,true,`${label}: corpo ocultado durante o robe no piso`);
  };
  for(const s of before)validate(s,'snapshot prévio');for(const s of after)validate(s,'snapshot posterior');
  const first=new Map(before.map(s=>[s.meshId,s]));assert.equal(first.size,before.length,'meshId duplicado no snapshot prévio');
  const last=new Map(after.map(s=>[s.meshId,s]));assert.equal(last.size,after.length,'meshId duplicado no snapshot posterior');
  assert.deepEqual([...last.keys()].sort(),[...first.keys()].sort(),'conjunto de malhas mudou');
  for(const[id,a]of first){const b=last.get(id);assert.equal(b.name,a.name,'identidade da malha corporal mudou');assert.deepEqual(b.rootPose,a.rootPose,'root do corpo saiu da pose sentada');assert.deepEqual(b.bonePose,a.bonePose,'ossos do corpo saíram da pose sentada');assert.equal(b.vertexHash,a.vertexHash,'vértices do corpo mudaram ao mover só o robe');}
  return true;
}

export function robeGate({ garmentCount, garmentSkinned, garmentBonesAreBodyBones, bodyVisible, bodyUnchanged, deterministicDrapeProven }) {
  if (garmentCount !== 1 || !garmentSkinned || !garmentBonesAreBodyBones || !bodyVisible || !bodyUnchanged || !deterministicDrapeProven) {
    return { gate: 'HOLD_ASSET_ROBE_DRAPE', reason: 'roupao separado e drape de chão sem alterar/ocultar corpo não demonstrados' };
  }
  return { gate: 'GEOMETRIC_CANDIDATE_VISUAL_REVIEW_REQUIRED', reason: 'geometria apenas; revisão visual independente pendente' };
}

export async function startViteServer(root, loadVite = () => import('vite')) {
  const vite=await loadVite();assert.equal(typeof vite.createServer,'function','Vite createServer indisponível');
  let server=null;
  try{
    server=await vite.createServer({root,server:{port:0,host:'127.0.0.1'},logLevel:'error'});
    assert.equal(typeof server.listen,'function','Vite server.listen indisponível');assert.equal(typeof server.close,'function','Vite server.close indisponível');
    await server.listen();
    const url=server.resolvedUrls?.local?.[0];assert.ok(typeof url==='string'&&new URL(url).hostname==='127.0.0.1','Vite não forneceu URL loopback resolvida');
    return{url,fechar:()=>server.close()};
  }catch(error){if(server&&typeof server.close==='function')await server.close().catch(()=>{});throw error;}
}

export function probePageUrl(serverUrl,params={}) {
  const base=new URL(serverUrl);assert.equal(base.protocol,'http:','Vite probe deve usar HTTP local');assert.equal(base.hostname,'127.0.0.1','Vite probe deve permanecer em loopback');
  const url=new URL('/estudio/corpo.html',base);url.searchParams.set('v',BASE);
  for(const[key,value]of Object.entries(params))url.searchParams.set(key,String(value));
  return url.href;
}

function bounded(promise,ms,message){let timer;return Promise.race([promise,new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error(message)),ms);})]).finally(()=>clearTimeout(timer));}

export async function terminateOwnedProcess(proc, actualExit, waitMs=2000) {
  const exited=()=>proc.exitCode!==null||proc.signalCode!==null;
  if(exited())return{confirmed:true,signals:[]};
  const signals=[];
  const signal=name=>{if(exited())return;signals.push(name);try{proc.kill(name);}catch(error){if(error.code!=='ESRCH')throw error;}};
  signal('SIGTERM');
  try{await bounded(actualExit,waitMs,'processo próprio não encerrou após SIGTERM');return{confirmed:true,signals};}
  catch(termTimeout){
    if(exited())return{confirmed:true,signals};
    signal('SIGKILL');
    try{await bounded(actualExit,waitMs,'processo próprio não encerrou após SIGKILL');return{confirmed:true,signals};}
    catch(killTimeout){if(exited())return{confirmed:true,signals};throw new AggregateError([termTimeout,killTimeout],'HOLD_CDP_PROCESS_EXIT_UNCONFIRMED');}
  }
}

export async function closeCdpAndRemoveOwnedProfile(cdp,profile,removeProfile=rmSync) {
  try{const result=await cdp.close();assert.equal(result?.confirmed,true,'saída real do Chrome não foi confirmada');}
  catch(error){throw new Error(`HOLD_CDP_PROCESS_EXIT_UNCONFIRMED; perfil preservado em ${profile}`,{cause:error});}
  removeProfile(profile,{recursive:true,force:true,maxRetries:5});
}

export class NativeCdp {
  constructor(proc) {
    this.proc=proc;this.pending=new Map();this.sessions=new Map();this.serial=0;this.buffer='';this.transportError=null;this.processClosed=false;
    this.processExit=new Promise(resolveExit=>{
      this.markTransportFailure=message=>{if(this.transportError)return;this.transportError=message;for(const done of this.pending.values())done({error:{message}});};
      proc.once('exit',(code,signal)=>this.markTransportFailure(`Chrome saiu: ${code}/${signal}`));
      proc.once('error',error=>this.markTransportFailure(`Chrome spawn/process falhou: ${error.message}`));
      proc.once('close',(code,signal)=>{this.processClosed=true;this.markTransportFailure(`Chrome fechado: ${code}/${signal}`);resolveExit({code,signal});});
      proc.stdio[3].once('error',error=>this.markTransportFailure(`CDP pipe de envio falhou: ${error.message}`));
      proc.stdio[4].once('error',error=>this.markTransportFailure(`CDP pipe de resposta falhou: ${error.message}`));
    });
    proc.stdio[4].on('data',chunk=>{const pieces=(this.buffer+chunk).split('\0');this.buffer=pieces.pop();for(const raw of pieces){let message;try{message=JSON.parse(raw);}catch(error){this.markTransportFailure(`CDP JSON inválido: ${error.message}`);return;}if(message.id){this.pending.get(message.id)?.(message);continue;}const session=this.sessions.get(message.sessionId);if(session)session.dispatch(message);}});
  }
  command(method,params={},sessionId){
    return new Promise((resolveCommand,reject)=>{
      if(this.transportError||this.processClosed)return reject(new Error(`${method}: ${this.transportError??'Chrome process closed'}`));
      const id=++this.serial,timer=setTimeout(()=>{this.pending.delete(id);reject(new Error(`CDP timeout: ${method}`));},180000);
      this.pending.set(id,message=>{clearTimeout(timer);this.pending.delete(id);message.error?reject(new Error(`${method}: ${message.error.message}`)):resolveCommand(message.result);});
      this.proc.stdio[3].write(`${JSON.stringify({id,method,params,sessionId})}\0`,error=>{if(error)this.markTransportFailure(`CDP pipe write: ${error.message}`);});
    });
  }
  async page(viewport={width:1280,height:900}){
    const {targetId}=await this.command('Target.createTarget',{url:'about:blank'});
    const {sessionId}=await this.command('Target.attachToTarget',{targetId,flatten:true});
    const page=new NativeCdpPage(this,sessionId,targetId);this.sessions.set(sessionId,page);
    await this.command('Page.enable',{},sessionId);await this.command('Runtime.enable',{},sessionId);
    await this.command('Emulation.setDeviceMetricsOverride',{...viewport,deviceScaleFactor:1,mobile:false},sessionId);
    return page;
  }
  async close(){
    return terminateOwnedProcess(this.proc,this.processExit,2000);
  }
}

class NativeCdpPage {
  constructor(cdp,sessionId,targetId){this.cdp=cdp;this.sessionId=sessionId;this.targetId=targetId;this.listeners=new Map();this.consoleEvents=[];this.errors=[];}
  dispatch(message){
    if(message.method==='Runtime.exceptionThrown'){const detail=message.params.exceptionDetails;const text=detail.exception?.description??detail.text;this.errors.push(text);for(const f of this.listeners.get('pageerror')??[])f(new Error(text));}
    if(message.method==='Runtime.consoleAPICalled'){
      const args=message.params.args.map(a=>a.value??a.description??'').join(' '),event={type:()=>message.params.type,text:()=>args};
      if(message.params.type==='error')this.errors.push(args);this.consoleEvents.push(event);for(const f of this.listeners.get('console')??[])f(event);
    }
  }
  on(name,fn){const group=this.listeners.get(name)??[];group.push(fn);this.listeners.set(name,group);}
  async addInitScript(fn){await this.cdp.command('Page.addScriptToEvaluateOnNewDocument',{source:`(${fn.toString()})();`},this.sessionId);}
  async goto(url){
    const requested=new URL(url),result=await this.cdp.command('Page.navigate',{url},this.sessionId);
    if(result.errorText||result.isDownload)throw new Error(`Page.navigate falhou para ${requested.href}: ${result.errorText??'download inesperado'}`);
    const end=Date.now()+120000;let current='(indisponível)',ready='(indisponível)';
    while(Date.now()<end){try{const state=await this.evaluate(()=>({href:location.href,ready:document.readyState}));current=state.href;this.currentUrl=current;ready=state.ready;if(current===requested.href&&(ready==='interactive'||ready==='complete'))return;}catch(error){current=String(error.message??error);}await new Promise(r=>setTimeout(r,100));}
    throw new Error(`navegação não ficou pronta: pediu ${requested.href}; URL atual ${current}; readyState ${ready}`);
  }
  async waitForFunction(fn,timeout=180000){const end=Date.now()+timeout;while(Date.now()<end){try{if(await this.evaluate(fn))return;}catch{}await new Promise(r=>setTimeout(r,200));}throw new Error('browser condition timeout');}
  async waitForEvent(name,{predicate=()=>true,timeout=180000}={}){
    const existing=this.consoleEvents.find(predicate);if(existing)return existing;
    return new Promise((resolveEvent,reject)=>{const clean=()=>{clearTimeout(timer);this.listeners.set(name,(this.listeners.get(name)??[]).filter(f=>f!==listener));};const timer=setTimeout(()=>{clean();reject(new Error(`CDP event timeout: ${name}; current URL ${this.currentUrl??'(não lida)'}`));},timeout);const listener=event=>{if(predicate(event)){clean();resolveEvent(event);}};this.on(name,listener);});
  }
  async evaluate(fn,arg){
    const call=`(${fn.toString()})(${arg===undefined?'':JSON.stringify(arg)})`;
    const response=await this.cdp.command('Runtime.evaluate',{expression:call,awaitPromise:true,returnByValue:true},this.sessionId);
    if(response.exceptionDetails)throw new Error(response.exceptionDetails.exception?.description??response.exceptionDetails.text);
    return response.result?.value;
  }
  locator(selector){return{ screenshot:async({path})=>{
    const {root}=await this.cdp.command('DOM.getDocument',{depth:-1},this.sessionId);
    const {nodeId}=await this.cdp.command('DOM.querySelector',{nodeId:root.nodeId,selector},this.sessionId);
    assert.ok(nodeId,`screenshot node not found: ${selector}`);
    const {model}=await this.cdp.command('DOM.getBoxModel',{nodeId},this.sessionId),x=model.content[0],y=model.content[1],right=model.content[2],bottom=model.content[5];
    const {data}=await this.cdp.command('Page.captureScreenshot',{format:'png',captureBeyondViewport:true,clip:{x,y,width:right-x,height:bottom-y,scale:1}},this.sessionId);
    const bytes=Buffer.from(data,'base64');await writeFile(path,bytes);return bytes;
  }};}
  async close(){try{await Promise.race([this.cdp.command('Target.closeTarget',{targetId:this.targetId}),new Promise((_,reject)=>setTimeout(()=>reject(new Error('Target.closeTarget excedeu 2 s')),2000))]);}finally{this.cdp.sessions.delete(this.sessionId);}}
}

async function launchNativeCdp(){
  const profile=mkdtempSync(resolve(tmpdir(),'cao-a2a-cdp-'));
  const binary=process.env.CHROME??(process.platform==='darwin'?'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome':'google-chrome');
  let proc;
  try{proc=spawn(binary,['--headless=new','--remote-debugging-pipe',`--user-data-dir=${profile}`,'--no-first-run',...(process.platform==='linux'?['--use-angle=swiftshader','--enable-unsafe-swiftshader']:[])],{stdio:['ignore','ignore','ignore','pipe','pipe']});}
  catch(error){rmSync(profile,{recursive:true,force:true});throw error;}
  const cdp=new NativeCdp(proc);
  try{await bounded(cdp.command('Browser.getVersion'),15000,'Chrome CDP não respondeu em 15 s');}
  catch(error){try{await closeCdpAndRemoveOwnedProfile(cdp,profile);}catch(closeError){throw new AggregateError([error,closeError],closeError.message);}throw error;}
  return{cdp,profile,close:()=>closeCdpAndRemoveOwnedProfile(cdp,profile)};
}

function captureDigest(bytes){return{bytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex'),pixels:inspectPngPixels(bytes)};}
function testPng(width,height,pixel){
  const raw=Buffer.alloc((width*4+1)*height);
  for(let y=0;y<height;y++){const row=y*(width*4+1);raw[row]=0;for(let x=0;x<width;x++){const rgba=pixel(x,y),i=row+1+x*4;for(let c=0;c<4;c++)raw[i+c]=rgba[c];}}
  const chunk=(type,data)=>{const t=Buffer.from(type),length=Buffer.alloc(4),crc=Buffer.alloc(4);length.writeUInt32BE(data.length);let c=0xffffffff;for(const b of Buffer.concat([t,data])){c^=b;for(let k=0;k<8;k++)c=(c>>>1)^((c&1)?0xedb88320:0);}crc.writeUInt32BE((c^0xffffffff)>>>0);return Buffer.concat([length,t,data,crc]);};
  const ihdr=Buffer.alloc(13);ihdr.writeUInt32BE(width,0);ihdr.writeUInt32BE(height,4);ihdr[8]=8;ihdr[9]=6;
  return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',ihdr),chunk('IDAT',deflateSync(raw)),chunk('IEND',Buffer.alloc(0))]);
}
async function captureCanvas(page,path){
  await page.evaluate(()=>{const C=window.__caoCorpo;C.renderer.render(C.cena,C.camera);C.renderer.getContext().finish();return new Promise(ok=>setTimeout(ok,50));});
  const bytes=await page.locator('#cena').screenshot({path});return captureDigest(bytes);
}

test('fixture declara somente base, blobs e gates pinados', () => {
  assert.equal(manifest.base.commit, BASE);
  assert.equal(Object.keys(EXPECTED_BLOBS).length, 2);
  assert.equal(Object.keys(SOURCE_BLOBS).length, 10);
  assert.equal(BROWSER_HELPER_BLOB.blob,'7ac2137b6fe5da67727d4f71e36f44899ae5a0e7');
  assert.equal(Object.keys(EXPECTED_BLOBS).length+Object.keys(SOURCE_BLOBS).length+1,13);
  assert.equal(manifest.pose_contract.limits.foot_contact_m, 0.01);
  assert.equal(manifest.pose_contract.limits.positive_skinned_edge_growth_m, 0.02);
  assert.equal(manifest.envelope_gate, 'HOLD_NO_DOCUMENTED_JOINT_LIMITS');
});

test('edge gate rejeita NaN e infinidade em vértices',()=>{
  const rest={name:'skin',skinValid:true,vertexCount:2,positions:[[0,0,0],[1,0,0]],edges:[[0,1]]};
  assert.throws(()=>measureEdgeGrowth(rest,{...rest,positions:[[0,0,0],[NaN,0,0]]}),/não finita/);
  assert.throws(()=>measureEdgeGrowth(rest,{...rest,positions:[[0,0,0],[Infinity,0,0]]}),/não finita/);
});
test('edge gate rejeita aresta vazia, vértices inconsistentes e substrate sem skin',()=>{
  const base={name:'skin',skinValid:true,vertexCount:2,positions:[[0,0,0],[1,0,0]],edges:[[0,1]]};
  assert.throws(()=>measureEdgeGrowth(base,{...base,edges:[]}),/arestas vazias/);
  assert.throws(()=>measureEdgeGrowth(base,{...base,vertexCount:3}),/inconsistente/);
  assert.throws(()=>measureEdgeGrowth(base,{...base,skinValid:false}),/skin\/index inválido/);
  assert.throws(()=>measureEdgeGrowth(base,{...base,edges:[[0,3]]}),/fora da malha/);
  assert.throws(()=>measureEdgeGrowth(base,{...base,edges:[[0,1],[1,0]]}),/aresta duplicada/);
});
test('edge gate rejeita topologia divergente entre repouso e pose',()=>{
  const rest={name:'skin',skinValid:true,vertexCount:3,positions:[[0,0,0],[1,0,0],[0,1,0]],edges:[[0,1],[1,2],[0,2]]};
  assert.throws(()=>measureEdgeGrowth(rest,{...rest,edges:[[0,1],[1,2]]}),/topologia/);
});
test('convex hull mede triângulo real e rejeita contato colinear ou não finito',()=>{
  assert.equal(convexHullAreaXZ([[0,0,0],[1,0,0],[0,0,1]]),0.5);
  assert.throws(()=>convexHullAreaXZ([[0,0,0],[1,0,1],[2,0,2]]),/colinear/);
  assert.throws(()=>convexHullAreaXZ([[0,0,0],[1,0,0],[NaN,0,1]]),/não finito/);
  assert.throws(()=>convexHullAreaXZ([[0,0,0],[0,0,0],[0,0,0]]),/coincidentes/);
});
test('PNG preto 1280x900 falha por pixels e capturas válidas precisam variar',()=>{
  const black=testPng(1280,900,()=>[0,0,0,255]);assert.ok(black.length>1024);
  assert.throws(()=>captureDigest(black),/conteúdo visual/);
  const picture=testPng(64,64,(x,y)=>[(Math.floor(x/8)*37)&255,(Math.floor(y/8)*41)&255,(Math.floor((x+y)/8)*29)&255,255]),capture=captureDigest(picture);
  assert.equal(validateCaptureHashes([capture]).count,1);
  assert.throws(()=>validateCaptureHashes([{...capture,pixels:undefined}]),/prova de pixels/);
  assert.throws(()=>validateCaptureHashes([capture,{...capture}]),/idênticas/);
});
test('render/capture acontece em sequência por vista',async()=>{
  const events=[];const out=await renderCaptureSequence(['frente','lado'],async v=>events.push(`render:${v}`),async v=>{events.push(`capture:${v}`);return v;});
  assert.deepEqual(events,['render:frente','capture:frente','render:lado','capture:lado']);assert.deepEqual(out,['frente','lado']);
});
test('robe mover preserva corpo sentado visível e suas poses vértice-a-vértice',()=>{
  const before=[{meshId:'mesh-1',name:'material',rootPose:{position:[0,0,0],quaternion:[0,0,0,1]},bonePose:[['bone-1',[0,0,0,1]]],vertexHash:'a'.repeat(64),visible:true}];
  assert.equal(assertBodyPreserved(before,structuredClone(before)),true);
  assert.throws(()=>assertBodyPreserved(before,[{...before[0],visible:false}]),/ocultado/);
  assert.throws(()=>assertBodyPreserved([{name:'body',visible:true}],[{name:'body',visible:true}]),/identidade|rootPose/);
  assert.throws(()=>assertBodyPreserved(before,[{...before[0],rootPose:{position:[NaN,0,0],quaternion:[0,0,0,1]}}]),/rootPose/);
  assert.throws(()=>assertBodyPreserved(before,[{...before[0],vertexHash:'changed'}]),/hash de vértices/);
  assert.throws(()=>assertBodyPreserved(before,[{...before[0],bonePose:[['bone-1',[1,0,0,0]]]}]),/ossos/);
  assert.throws(()=>assertBodyPreserved(before,[{...before[0],bonePose:[['bone-1',[Infinity,0,0,1]]]}]),/bonePose/);
  assert.throws(()=>assertBodyPreserved(before,[]),/ausentes/);
});
test('Vite usa o contrato createServer/listen/close do helper pinado',async()=>{
  let options=null,events=[];
  const server=await startViteServer('/repo',async()=>({createServer:async o=>{options=o;return{listen:async()=>events.push('listen'),resolvedUrls:{local:['http://127.0.0.1:43210/']},close:async()=>events.push('close')};}}));
  assert.deepEqual(options,{root:'/repo',server:{port:0,host:'127.0.0.1'},logLevel:'error'});assert.equal(server.url,'http://127.0.0.1:43210/');
  await server.fechar();assert.deepEqual(events,['listen','close']);
  for(const base of ['http://127.0.0.1:43210','http://127.0.0.1:43210/']){
    const body=new URL(probePageUrl(base,{rapido:'1'})),robe=new URL(probePageUrl(base,{rapido:'1',uniforme:'roupao'}));
    assert.equal(body.pathname,'/estudio/corpo.html');assert.equal(body.searchParams.get('v'),BASE);assert.equal(body.searchParams.get('rapido'),'1');
    assert.equal(robe.pathname,'/estudio/corpo.html');assert.equal(robe.searchParams.get('uniforme'),'roupao');assert.equal(robe.searchParams.get('rapido'),'1');
  }
  await assert.rejects(startViteServer('/repo',async()=>({})),/createServer/);
  let failedClose=false;await assert.rejects(startViteServer('/repo',async()=>({createServer:async()=>({listen:async()=>{throw new Error('listen failure');},close:async()=>{failedClose=true;}})})),/listen failure/);assert.equal(failedClose,true);
  const source=await readFile(fileURLToPath(import.meta.url),'utf8'),start=source.indexOf("test('pose composta e robe v4 contra GLBs reais do CI'");
  assert.ok(start>=0,'entrada real do probe ausente');const entry=source.slice(start);
  assert.match(entry,/server\s*=\s*await\s+startViteServer\(ROOT\)/,'entrada real do probe não chama startViteServer');
  assert.doesNotMatch(entry,/server\s*=\s*await\s+startStaticServer/,'servidor cru voltou ao caminho do probe');
  assert.match(entry,/page\.goto\(probePageUrl\(server\.url,\s*\{\s*rapido:\s*'1'\s*\}\)\s*,/,'página do corpo não usa URL canônica testada');
  assert.match(entry,/robePage\.goto\(probePageUrl\(server\.url,\s*\{\s*rapido:\s*'1',\s*uniforme:\s*'roupao'\s*\}\)\)/,'página do robe não usa URL canônica testada');
});
test('fechamento CDP envia TERM, escala para KILL e espera saída real',async()=>{
  const makeProcess=()=>({exitCode:null,signalCode:null,signals:[],kill(signal){this.signals.push(signal);return true;}});
  const delayed=makeProcess();let resolveDelayed;const actualExit=new Promise(ok=>{resolveDelayed=()=>{delayed.signalCode='SIGTERM';ok({signal:'SIGTERM'});};});
  setTimeout(resolveDelayed,10);const completed=await terminateOwnedProcess(delayed,actualExit,100);
  assert.deepEqual(completed.signals,['SIGTERM']);assert.equal(completed.confirmed,true);
  const escalated=makeProcess();let resolveKilled;const killedExit=new Promise(ok=>{resolveKilled=()=>{escalated.signalCode='SIGKILL';ok({signal:'SIGKILL'});};});
  escalated.kill=signal=>{escalated.signals.push(signal);if(signal==='SIGKILL')setTimeout(resolveKilled,10);return true;};
  const killed=await terminateOwnedProcess(escalated,killedExit,50);assert.deepEqual(killed.signals,['SIGTERM','SIGKILL']);assert.equal(killed.confirmed,true);
  const unconfirmed=makeProcess();await assert.rejects(terminateOwnedProcess(unconfirmed,new Promise(()=>{}),5),/HOLD_CDP_PROCESS_EXIT_UNCONFIRMED/);assert.deepEqual(unconfirmed.signals,['SIGTERM','SIGKILL']);
});
test('falha de pipe não finge saída; perfil só remove após close real',async()=>{
  const proc=new EventEmitter(),input=new EventEmitter(),output=new EventEmitter(),signals=[];
  input.write=()=>true;proc.stdio=[null,null,null,input,output];proc.exitCode=null;proc.signalCode=null;
  proc.kill=signal=>{signals.push(signal);setTimeout(()=>{proc.exitCode=0;proc.emit('exit',0,null);proc.emit('close',0,null);},10);return true;};
  const cdp=new NativeCdp(proc);output.emit('error',new Error('pipe caiu'));assert.equal(cdp.processClosed,false);
  const closed=await cdp.close();assert.equal(closed.confirmed,true);assert.equal(cdp.processClosed,true);assert.deepEqual(signals,['SIGTERM']);
  let removed=false;
  await assert.rejects(closeCdpAndRemoveOwnedProfile({close:async()=>{throw new Error('exit não confirmado');}},'/tmp/profile',()=>{removed=true;}),/HOLD_CDP_PROCESS_EXIT_UNCONFIRMED/);assert.equal(removed,false);
  await closeCdpAndRemoveOwnedProfile({close:async()=>({confirmed:true})},'/tmp/profile',()=>{removed=true;});assert.equal(removed,true);
});
test('robe gate fica HOLD se qualquer prova de separação, preservação ou drape faltar',()=>{
  assert.equal(robeGate({garmentCount:1,garmentSkinned:true,garmentBonesAreBodyBones:true,bodyVisible:true,bodyUnchanged:true,deterministicDrapeProven:false}).gate,'HOLD_ASSET_ROBE_DRAPE');
  assert.equal(robeGate({garmentCount:1,garmentSkinned:true,garmentBonesAreBodyBones:true,bodyVisible:false,bodyUnchanged:true,deterministicDrapeProven:true}).gate,'HOLD_ASSET_ROBE_DRAPE');
  assert.equal(robeGate({garmentCount:2,garmentSkinned:true,garmentBonesAreBodyBones:true,bodyVisible:true,bodyUnchanged:true,deterministicDrapeProven:true}).gate,'HOLD_ASSET_ROBE_DRAPE');
  assert.equal(robeGate({garmentCount:1,garmentSkinned:false,garmentBonesAreBodyBones:true,bodyVisible:true,bodyUnchanged:true,deterministicDrapeProven:true}).gate,'HOLD_ASSET_ROBE_DRAPE');
  assert.equal(robeGate({garmentCount:1,garmentSkinned:true,garmentBonesAreBodyBones:false,bodyVisible:true,bodyUnchanged:true,deterministicDrapeProven:true}).gate,'HOLD_ASSET_ROBE_DRAPE');
  assert.equal(robeGate({garmentCount:1,garmentSkinned:true,garmentBonesAreBodyBones:true,bodyVisible:true,bodyUnchanged:false,deterministicDrapeProven:true}).gate,'HOLD_ASSET_ROBE_DRAPE');
});

const requiredAssets = [...Object.keys(EXPECTED_BLOBS), ...Object.keys(SOURCE_BLOBS), BROWSER_HELPER_BLOB.path];
const assetsPresent = requiredAssets.every((p) => existsSync(resolve(ROOT, p)));
const probeEnabled=process.env.CAO_POSE_CI_PROBE==='1';
test('pose composta e robe v4 contra GLBs reais do CI', { skip: probeEnabled ? false : 'set CAO_POSE_CI_PROBE=1 to run the isolated exploratory probe' }, async () => {
  assert.ok(assetsPresent, 'CI não recebeu os assets/fontes pinados; gate fail-closed');
  const artifactDir = resolve(ROOT, '.shots/interacao/pose-sentado');
  await mkdir(artifactDir, { recursive: true });
  const proof = { base: BASE, blobs: { ...EXPECTED_BLOBS }, sources: { ...SOURCE_BLOBS }, verdict: 'HOLD', pose: {}, robe_gate: 'HOLD_ASSET_ROBE_DRAPE', risks: [] };
  const observedHashes = {}, hashMismatches = [];
  for (const [path, expected] of Object.entries({ ...EXPECTED_BLOBS, ...SOURCE_BLOBS, [BROWSER_HELPER_BLOB.path]: BROWSER_HELPER_BLOB.blob })) {
    const actual = gitBlobSha(await readFile(resolve(ROOT, path)));
    observedHashes[path] = actual;
    if (actual !== expected) hashMismatches.push({ path, expected, actual });
  }
  proof.hash_check = { passed: hashMismatches.length === 0, observed: observedHashes, mismatches: hashMismatches };
  await writeFile(resolve(artifactDir, 'metrics.json'), `${JSON.stringify(proof, null, 2)}\n`);
  assert.deepEqual(hashMismatches, [], 'blob SHA divergente; ver .shots/interacao/pose-sentado/metrics.json');
  let server=null,native=null,page=null,robePage=null;
  try {
    server=await startViteServer(ROOT);
    native=await launchNativeCdp();
    page=await native.cdp.page({width:1280,height:900});
    // corpo.js starts its render loop after loading; pause it so the fixture can
    // set exact local quaternions and render deterministic stills itself.
    await page.addInitScript(() => { window.requestAnimationFrame = () => 0; });
    const pageErrors = [];
    page.on('pageerror', (e) => pageErrors.push(e.message));
    page.on('console', (m) => { if (m.type() === 'error') pageErrors.push(m.text()); });
    await page.goto(probePageUrl(server.url,{rapido:'1'}), { waitUntil: 'domcontentloaded', timeout: 120000 });
    await page.waitForEvent('console', { predicate: (m) => m.text() === 'cao-corpo pronto', timeout: 180000 });
    const restInfo = await page.evaluate(() => {
      const C = window.__caoCorpo;
      return { names: [...C.ossos.keys()], meshCount: (() => { let n=0; C.cena.traverse(o=>{if(o.isSkinnedMesh)n++}); return n; })() };
    });
    const rest = await page.evaluate(() => {
      const C = window.__caoCorpo, quaternions = [...C.ossos.values()].map((b) => [b.name, b.quaternion.toArray()]);
      const base = [...C.ossos.values()].find((b) => b.name.toLowerCase().replace(/[._\-\s]/g,'') === 'base');
      if (!base) throw new Error('osso base ausente no runtime');
      let root = base; while (root.parent && root.parent !== C.cena) root = root.parent;
      C.cena.updateMatrixWorld(true);
      const meshes=[];C.cena.traverse(o=>{if(o.isSkinnedMesh)meshes.push(o)});
      const roots=new Set(),top=(o)=>{let n=o;while(n.parent&&n.parent!==C.cena)n=n.parent;if(n.parent===C.cena)roots.add(n);};
      for(const mesh of meshes){top(mesh);for(const bone of mesh.skeleton.bones)top(bone);}
      const rootStates=[...roots].map(r=>[r.uuid,r.name,r.position.toArray(),r.quaternion.toArray()]);
      const rootPos = root.position.toArray(), rootQ = root.quaternion.toArray();
      const names = [...C.ossos.values()].map((b) => [b.name, b.position.toArray(), b.getWorldPosition(new C.camera.position.constructor()).toArray(), b.parent?.name ?? null]);
      return { quaternions, rootPos, rootQ, rootStates, names, rootName: root.name };
    });
    assert.ok(restInfo.meshCount >= 1, 'nenhuma malha skinnada no GLB runtime');
    const runtime = await page.evaluate(() => {
      const C = window.__caoCorpo, meshes=[]; C.cena.traverse(o=>{if(o.isSkinnedMesh) meshes.push(o)});
      const map = new Map();
      for(const[n,b]of C.ossos){const key=n.toLowerCase().replace(/[._\-\s]/g,'');if(map.has(key)&&map.get(key)!==b)throw new Error(`C.ossos colapsou objetos distintos com nome ${key}`);map.set(key,b);}
      const required=['base','pelvis','spine','thighl','thighr','shinl','shinr','footl','footr'];
      for (const name of required) if (!map.has(name)) throw new Error(`osso requerido ausente no runtime: ${name}`);
      const expectedParents={spine:'pelvis',thighl:'pelvis',thighr:'pelvis',shinl:'thighl',shinr:'thighr',footl:'shinl',footr:'shinr'};
      for(const[name,parent]of Object.entries(expectedParents)){const actual=map.get(name).parent?.name.toLowerCase().replace(/[._\-\s]/g,'');if(actual!==parent)throw new Error(`hierarquia runtime divergente em ${name}: esperado ${parent}, recebeu ${actual??'sem pai'}`);}
      for (const mesh of meshes) {
        const key=mesh.skeleton.bones.map(b=>b.name.toLowerCase().replace(/[._\-\s]/g,'' )).sort().join('|');
        if (!mesh.skeleton.bones.length || mesh.skeleton.bones.some(b=>!Number.isFinite(b.position.x+b.position.y+b.position.z))) throw new Error('skin/hierarquia incoerente');
        if(mesh.skeleton.bones.some(b=>map.get(b.name.toLowerCase().replace(/[._\-\s]/g,''))!==b))throw new Error('Skeleton bones não são os mesmos objetos retidos em C.ossos');
        mesh.__proofSkeletonKey=key;
      }
      if (new Set(meshes.map(m=>m.__proofSkeletonKey)).size !== 1) throw new Error('malhas SkinnedMesh usam hierarquias divergentes');
      const first=meshes[0].skeleton.bones;
      if(meshes.some(m=>m.skeleton.bones.length!==first.length||m.skeleton.bones.some((b,i)=>b!==first[i])))throw new Error('malhas usam skeletons com nomes iguais mas objetos bone distintos');
      return { names:[...C.ossos.keys()], skeletonKey:meshes[0].__proofSkeletonKey };
    });
    proof.runtime = { names: runtime.names, skeleton_key: runtime.skeletonKey, bones: rest.names.map(([name,local,world,parent])=>({name,local_pivot_m:local,world_pivot_m:world,parent})), root: rest.rootName };

    const restMinimumY = await page.evaluate(() => {
      const C=window.__caoCorpo, meshes=[]; C.cena.traverse(o=>{if(o.isSkinnedMesh)meshes.push(o)});
      let min=Infinity; const v=new C.camera.position.constructor();
      for (const m of meshes) { m.updateMatrixWorld(true); for(let i=0;i<m.geometry.attributes.position.count;i++){m.getVertexPosition(i,v);v.applyMatrix4(m.matrixWorld);min=Math.min(min,v.y);} }
      return min;
    });
    const groundY = 0;
    const datumOkay = Number.isFinite(restMinimumY) && restMinimumY >= -0.01 && restMinimumY <= 0.01;
    proof.pose.datum = { world_y_m: groundY, rest_mesh_min_y_m: restMinimumY, tolerance_m: 0.01, gate: datumOkay ? 'PASS' : 'HOLD_UNDOCUMENTED_OR_MISALIGNED_DATUM' };
    if (!datumOkay) proof.risks.push('Datum Y=0 não coincide com o limite inferior medido do corpo em repouso dentro de 1 cm.');
    proof.pose.envelope = { documented: false, gate: 'HOLD_NO_DOCUMENTED_JOINT_LIMITS', source: 'scripts/fbx-rig.py não documenta limites articulares' };
    robePage=await native.cdp.page({width:1280,height:900});
    const robePageErrors=[];
    robePage.on('pageerror',e=>robePageErrors.push(e.message));
    robePage.on('console',m=>{if(m.type()==='error')robePageErrors.push(m.text());});
    await robePage.addInitScript(()=>{window.requestAnimationFrame=()=>0;});
    await robePage.goto(probePageUrl(server.url,{rapido:'1',uniforme:'roupao'}));
    await robePage.waitForEvent('console',{predicate:m=>m.text()==='cao-corpo pronto'});
    const robeRuntime=await robePage.evaluate(()=>{
      const C=window.__caoCorpo,all=[];C.cena.traverse(o=>{if(o.isSkinnedMesh)all.push(o)});
      const garments=all.filter(o=>o.name==='uniforme-roupao'),g=garments[0]??null,body=all.filter(o=>o!==g);
      const bodyBones=new Set(body.flatMap(m=>m.skeleton?.bones??[]));
      const state=()=>JSON.stringify({bones:[...C.ossos.values()].map(b=>[b.uuid,b.quaternion.toArray()]),roots:C.cena.children.map(r=>[r.uuid,r.position.toArray(),r.quaternion.toArray()]),visible:all.map(m=>[m.uuid,m.visible])});
      const before=state();C.cena.updateMatrixWorld(true);const after=state();
      return{node_count:garments.length,skinned:!!g?.isSkinnedMesh,has_geometry:!!g?.geometry?.attributes?.position?.count,has_skin:!!g?.skeleton?.bones?.length,garment_bones_are_body_bones:!!g?.skeleton?.bones?.length&&g.skeleton.bones.every(b=>bodyBones.has(b)),body_mesh_count:body.length,body_visible:body.length>0&&body.every(m=>m.visible),garment_visible:!!g?.visible,body_state_unchanged:before===after};
    });
    const robeCapture=await captureCanvas(robePage,resolve(artifactDir,'sequence-01-roupao-vestido.png'));
    validateCaptureHashes([robeCapture],false);
    proof.robe={...robeRuntime,capture:robeCapture,gate:'HOLD_ASSET_ROBE_DRAPE',drape_geometry_proven:false,body_transform_applied:false,body_hidden:false,visual_approval:'NOT_CLAIMED',reason:'drape determinístico independente não demonstrado'};
    proof.pose.gate='HOLD_POSE';
    proof.robe_gate='HOLD_ASSET_ROBE_DRAPE';
    proof.sequence={gate:'HOLD_POSE',steps_completed:['vestido'],steps_pending:['sentar_com_robe','retirar_robe','robe_no_piso','levantar_e_vestir','ajustar','trabalho'],captures:['sequence-01-roupao-vestido.png']};
    proof.risks.push('Pose interrompida antes de qualquer rotação: envelope articular não documentado.');
    await writeFile(resolve(artifactDir,'metrics.json'),`${JSON.stringify(proof,null,2)}\n`);
    assert.deepEqual(pageErrors,[],`erros na página corpo: ${pageErrors.join('; ')}`);
    assert.deepEqual(robePageErrors,[],`erros na página robe: ${robePageErrors.join('; ')}`);
    assert.equal(robeRuntime.body_visible,true,'corpo ocultado no runtime do robe');
    assert.equal(robeRuntime.body_state_unchanged,true,'inspeção do robe alterou o corpo');
  } finally {
    try{if(robePage)await robePage.close();}finally{
      try{if(page)await page.close();}finally{
        try{if(native)await native.close();}finally{if(server)await server.fechar();}
      }
    }
  }
});
