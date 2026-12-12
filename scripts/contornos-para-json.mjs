// Converte os contornos SVG do relevo-glb (só M, m, L, l, Z) em listas de pontos por peça.
// Saída: { size, origin, px, lens, rim, z: {peça: z}, pieces: {peça: [[x0,y0,x1,y1,...], ...]} }
import { readFileSync, writeFileSync } from 'node:fs';
const [specPath, contoursPath, outPath] = process.argv.slice(2);
const spec = JSON.parse(readFileSync(specPath, 'utf8'));
const contours = JSON.parse(readFileSync(contoursPath, 'utf8'));
const M = spec.mesh;
const zFor = (name) => {
  if (M.z && name in M.z) return M.z[name];
  for (const [k, v] of Object.entries(M.z_contains || {})) if (name.includes(k)) return v;
  return 0;
};
const pieces = {}, z = {};
for (const [name, svg] of Object.entries(contours)) {
  const subpaths = [];
  for (const [, d] of svg.matchAll(/ d="([^"]+)"/g)) {
    let x = 0, y = 0, x0 = 0, y0 = 0, cur = null, cmd = '';
    const tokens = d.match(/[MmLlZz]|-?\d+(?:\.\d+)?/g);
    for (let i = 0; i < tokens.length; ) {
      const t = tokens[i];
      if (/[MmLlZz]/.test(t)) { cmd = t; i++; if (/[Zz]/.test(t)) { if (cur && cur.length >= 6) subpaths.push(cur); cur = null; x = x0; y = y0; } continue; }
      const a = +tokens[i], b = +tokens[i + 1]; i += 2;
      if (cmd === 'M' || cmd === 'm') {
        if (cur && cur.length >= 6) subpaths.push(cur);
        x = cmd === 'M' ? a : x + a; y = cmd === 'M' ? b : y + b; x0 = x; y0 = y; cur = [x, y];
        cmd = cmd === 'M' ? 'L' : 'l';
      } else {
        x = cmd === 'L' ? a : x + a; y = cmd === 'L' ? b : y + b; cur.push(x, y);
      }
    }
    if (cur && cur.length >= 6) subpaths.push(cur);
  }
  if (subpaths.length) { pieces[name] = subpaths; z[name] = zFor(name); }
}
// Furos: a peça de fundo perde a área da peça que encaixa nela (o aro não repete a lente).
const original = Object.fromEntries(Object.entries(pieces).map(([k, v]) => [k, v.slice()]));
for (const [peca, encaixes] of Object.entries(M.furos || {})) for (const encaixe of [].concat(encaixes)) {
  if (!pieces[peca] || !original[encaixe]) continue;
  const maior = original[encaixe].reduce((a, b) => (b.length > a.length ? b : a));
  const reverso = [];
  for (let i = maior.length - 2; i >= 0; i -= 2) reverso.push(maior[i], maior[i + 1]);
  // encolhe 1 px para a borda do furo ficar sob a lente
  const cx = maior.filter((_, i) => i % 2 === 0).reduce((a, b) => a + b) / (maior.length / 2);
  const cy = maior.filter((_, i) => i % 2 === 1).reduce((a, b) => a + b) / (maior.length / 2);
  pieces[peca].push(reverso.map((v, i) => (i % 2 === 0 ? cx + (v - cx) * 0.97 : cy + (v - cy) * 0.97)));
}
const out = { size: [1024, 1024], origin: M.origin, px: M.px ?? 1 / 100, lens: M.lens, rim: M.rim, z, pieces };
writeFileSync(outPath, JSON.stringify(out));
console.log(`peças: ${Object.keys(pieces).length}, subcaminhos: ${Object.values(pieces).flat().length}, bytes: ${JSON.stringify(out).length}`);
