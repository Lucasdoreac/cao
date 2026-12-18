// Fotografa as peças da marca no estúdio do CAO (as mesmas peças do site, com a luz do estúdio).
// Uso: node marca/fotografar.mjs [nome=consulta@lado ...]  → .shots/marca/<nome>.png
import { subirServidor, abrirNavegador, abrirApresentador } from '../estudio/navegador.mjs';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';

export const FOTOS = {
  icone: ['expr=neutro&t=0&piscar=0&fundo=transparente&enquadrar=icone&lente=ambar&giro=0.1,0.24,0&nariz=1.35', 1024],
  // Para 48, 32 e 16 px: A maior e câmera mais perto, para as três letras se lerem.
  'icone-pequeno': ['expr=neutro&t=0&piscar=0&fundo=transparente&enquadrar=icone&lente=ambar&giro=0.08,0.2,0&nariz=1.8&margem=0.99', 1024],
  avatar: ['expr=neutro&t=0&piscar=0&giro=0.02,0.05,0&margem=0.93', 1024],
  // Variações do bot: o mesmo rosto e o farol âmbar; muda só a expressão.
  'expressao-atento': ['expr=atento&t=0&piscar=0&lente=ambar&giro=-0.02,0.06,0.035&margem=0.93', 1024],
  'expressao-examinando': ['expr=examinando&t=0&piscar=0&lente=ambar&giro=0.03,-0.06,-0.03&margem=0.93', 1024],
  'expressao-firme': ['expr=firme&t=0&piscar=0&lente=ambar&giro=0.04,0,0&margem=0.93', 1024],
};
const pasta = resolve(import.meta.dirname, '../.shots/marca');
mkdirSync(pasta, { recursive: true });
const pedidas = process.argv.slice(2);
const servidor = await subirServidor();
const navegador = await abrirNavegador();
try {
  for (const [nome, [consulta, lado]] of Object.entries(FOTOS)) {
    if (pedidas.length && !pedidas.includes(nome)) continue;
    const { pagina, contexto, erros } = await abrirApresentador(navegador, servidor.url, consulta, { largura: lado, altura: lado });
    await pagina.screenshot({ path: `${pasta}/${nome}.png`, omitBackground: true });
    console.log(nome, erros.length ? erros : 'ok');
    await contexto.close();
  }
} finally { await navegador.close(); await servidor.fechar(); }
