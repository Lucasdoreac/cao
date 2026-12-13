// Gravador do CAO apresentador: transforma um roteiro em MP4 quadro a quadro.
// Não grava a tela em tempo real: para cada quadro k, pede à página o desenho em t = k/30,
// tira a foto do canvas e manda ao ffmpeg. Roda sem GPU (Chrome com SwiftShader).
//
// Uso: node estudio/gravar.mjs --roteiro estudio/roteiros/demo.json --formato 16x9|9x16 --saida video.mp4
//      [--gpu] (usa a GPU do Mac, só para comparar)  [--ate <s>] (grava só o começo, para testar)
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { dirname, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { subirServidor, abrirNavegador, abrirApresentador, RAIZ } from './navegador.mjs';

const FORMATOS = { '16x9': [1920, 1080], '9x16': [1080, 1920] };

export async function gravar({ roteiro, formato = '16x9', saida, gpu = false, ate = null, aviso = console.log }) {
  const [largura, altura] = FORMATOS[formato] || (() => { throw new Error(`formato ${formato}: use 16x9 ou 9x16`); })();
  const caminho = resolve(roteiro);
  const bruto = JSON.parse(readFileSync(caminho, 'utf8'));
  const audio = bruto.audio ? resolve(dirname(caminho), bruto.audio) : null;
  if (audio && !existsSync(audio)) throw new Error(`áudio do roteiro não encontrado: ${audio}`);
  const urlRoteiro = '/' + relative(RAIZ, caminho).split('\\').join('/');
  mkdirSync(dirname(resolve(saida)), { recursive: true });

  const inicio = Date.now();
  const servidor = await subirServidor();
  const navegador = await abrirNavegador({ gpu });
  let ffmpeg;
  try {
    const { pagina, erros } = await abrirApresentador(navegador, servidor.url, `gravar=1&roteiro=${encodeURIComponent(urlRoteiro)}`, { largura, altura });
    if (erros.length) throw new Error(erros.join('\n'));
    const carga = Date.now() - inicio;
    const duracao = Math.min(ate ?? Infinity, await pagina.evaluate(() => window.__cao.duracao));
    const quadros = Math.round(duracao * 30);
    const args = ['-v', 'error', '-y', '-f', 'image2pipe', '-framerate', '30', '-c:v', 'mjpeg', '-i', 'pipe:0'];
    if (audio) args.push('-i', audio);
    args.push('-map', '0:v');
    if (audio) args.push('-map', '1:a', '-af', 'apad', '-c:a', 'aac', '-b:a', '160k');
    args.push('-c:v', 'libx264', '-preset', 'medium', '-crf', '17', '-pix_fmt', 'yuv420p', '-r', '30',
      '-frames:v', String(quadros), '-t', String(duracao), '-movflags', '+faststart', resolve(saida));
    ffmpeg = spawn('ffmpeg', args, { stdio: ['pipe', 'inherit', 'inherit'] });
    const terminou = new Promise((ok, falha) => ffmpeg.on('close', (c) => (c ? falha(new Error(`ffmpeg saiu com ${c}`)) : ok())));
    const t0 = Date.now();
    for (let k = 0; k < quadros; k++) {
      await pagina.evaluate((t) => { window.__cao.desenhar(t); }, k / 30);
      const jpeg = await pagina.screenshot({ type: 'jpeg', quality: 94 });
      if (!ffmpeg.stdin.write(jpeg)) await new Promise((r) => ffmpeg.stdin.once('drain', r));
      if (k % 30 === 29) aviso(`  ${k + 1}/${quadros} quadros, ${((Date.now() - t0) / (k + 1)).toFixed(0)} ms por quadro`);
    }
    ffmpeg.stdin.end();
    await terminou;
    if (erros.length) throw new Error(erros.join('\n'));
    const total = Date.now() - inicio;
    return { saida: resolve(saida), quadros, duracao, largura, altura, carga, total, porQuadro: (Date.now() - t0) / quadros, gpu };
  } finally {
    ffmpeg?.stdin.destroyed || ffmpeg?.stdin.end();
    await navegador.close();
    await servidor.fechar();
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const arg = (nome, padrao) => { const i = process.argv.indexOf(`--${nome}`); return i > 0 ? process.argv[i + 1] : padrao; };
  const r = await gravar({
    roteiro: arg('roteiro', 'estudio/roteiros/demo.json'), formato: arg('formato', '16x9'),
    saida: arg('saida', 'estudio/saida/demo-16x9.mp4'), gpu: process.argv.includes('--gpu'),
    ate: arg('ate') ? Number(arg('ate')) : null,
  });
  console.log(`ok: ${r.saida} ${r.largura}x${r.altura}, ${r.quadros} quadros em ${(r.total / 1000).toFixed(1)} s (carga ${(r.carga / 1000).toFixed(1)} s, ${r.porQuadro.toFixed(0)} ms por quadro, ${r.gpu ? 'GPU' : 'SwiftShader'})`);
}
