// Reaproveita a prévia apenas se ela estiver servindo esta compilação.
import { readFile } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { preview } from 'vite';

const pasta = '.shots/integrada';
const url = 'http://localhost:4410/';
const pagina = await readFile(pasta + '/index.html', 'utf8');
const resposta = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(2500) })
  .catch(e => { if (e.cause?.code !== 'ECONNREFUSED') throw e; });
if (resposta) {
  if (await resposta.text() !== pagina) throw Error('A porta 4410 está servindo outra versão. A prévia foi preservada.');
  console.log('Prévia atualizada em ' + url);
  if (process.platform === 'darwin') spawn('open', [url], { stdio: 'ignore' });
} else {
  const servidor = await preview({
    build: { outDir: pasta },
    preview: { host: 'localhost', port: 4410, strictPort: true, open: true },
  });
  servidor.printUrls();
}
