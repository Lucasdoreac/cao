// Grava o próprio canvas da prévia para quem não dispõe de WebGL 2.
import { createRequire } from 'node:module';
import { writeFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
const require = createRequire((process.env.AGENTS_NODE_MODULES || process.env.HOME + '/.agents/node_modules') + '/');
const { chromium } = require('playwright-core');
const navegador = await chromium.launch({
  executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  headless: false, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'],
});
try {
  const pagina = await navegador.newPage({ viewport: { width: 1440, height: 800 }, deviceScaleFactor: 1, reducedMotion: 'no-preference' });
  await pagina.goto('http://localhost:4410/');
  await pagina.waitForSelector('html.gl-pronto');
  await pagina.waitForTimeout(1800);
  const arquivo = '.shots/marx.webm';
  const dados = await pagina.evaluate(async () => {
    const { lenis, encaixe } = window.__hako;
    encaixe.stop();
    const fluxo = document.querySelector('#cena').captureStream(30);
    const gravador = new MediaRecorder(fluxo, { mimeType: 'video/webm;codecs=vp8', videoBitsPerSecond: 6000000 });
    const partes = [];
    gravador.ondataavailable = e => partes.push(e.data);
    const fim = new Promise(resolve => { gravador.onstop = resolve; });
    gravador.start();
    for (const [tela, duracao] of [[0,900],[1,2100],[1,1500],[2,1250],[2,4200],[3,1850],[3,1700],[4,1850],[4,2400]]) {
      const inicio = performance.now(), y = scrollY;
      await new Promise(resolve => {
        function mover(agora) {
          const p = Math.min(1, Math.max(0, (agora - inicio) / duracao));
          lenis.scrollTo(y + (tela * innerHeight - y) * p*p*(3 - 2*p), { immediate: true, force: true });
          if (p < 1) requestAnimationFrame(mover); else resolve();
        }
        requestAnimationFrame(mover);
      });
    }
    gravador.stop();
    await fim;
    fluxo.getTracks().forEach(p => p.stop());
    return new Promise(resolve => {
      const leitor = new FileReader();
      leitor.onload = () => resolve(leitor.result.split(',')[1]);
      leitor.readAsDataURL(new Blob(partes));
    });
  });
  await writeFile(arquivo, Buffer.from(dados, 'base64'));
  execFileSync('ffmpeg', ['-v','error','-y','-i',arquivo,'-vf','crop=864:800:576:0,fps=30','-pix_fmt','yuv420p','-c:v','libx264','-threads','2','-crf','24','-preset','veryfast','-movflags','+faststart','public/arte/marx-em-movimento.mp4']);
} finally {
  await navegador.close();
}
