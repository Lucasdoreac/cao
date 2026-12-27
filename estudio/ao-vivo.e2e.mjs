// Controles ao vivo no estúdio, com fixture SINTÉTICA. Uso: node estudio/ao-vivo.e2e.mjs <URL do vite> <pasta das capturas>
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";
const AQUI = process.argv[3], BASE = process.argv[2];
const perfil = mkdtempSync(join(tmpdir(), "cao-rosto-"));
const p = spawn("/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", ["--headless=new", "--remote-debugging-pipe", `--user-data-dir=${perfil}`, "--no-first-run", "--window-size=800,800"], { stdio: ["ignore", "ignore", "ignore", "pipe", "pipe"] });
const espera = new Map(); let id = 0, resto = "";
p.stdio[4].on("data", (d) => { const x = (resto + d).split("\0"); resto = x.pop(); for (const t of x) { const m = JSON.parse(t); espera.get(m.id)?.(m); } });
const cdp = (method, params = {}, sessionId) => new Promise((ok, erro) => {
  const n = ++id, prazo = setTimeout(() => erro(new Error("sem resposta: " + method)), 90000);
  espera.set(n, (m) => { clearTimeout(prazo); m.error ? erro(new Error(m.error.message)) : ok(m.result); });
  p.stdio[3].write(JSON.stringify({ id: n, method, params, sessionId }) + "\0");
});
const dorme = (ms) => new Promise((ok) => setTimeout(ok, ms));
const saida = {};
try {
  const { targetId } = await cdp("Target.createTarget", { url: "about:blank" });
  const { sessionId: s } = await cdp("Target.attachToTarget", { targetId, flatten: true });
  await cdp("Emulation.setDeviceMetricsOverride", { width: 800, height: 800, deviceScaleFactor: 1, mobile: false }, s);
  const js = async (e) => { const r = await cdp("Runtime.evaluate", { expression: e, awaitPromise: true, returnByValue: true }, s); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description); return r.result.value; };
  const abrir = async (params) => {
    await cdp("Page.navigate", { url: `${BASE}estudio/apresentador.html?${new URLSearchParams({ gravar: "1", piscar: "0", ...params })}` }, s);
    await dorme(1500);
    for (let i = 0; i < 120; i++) { const e = await js("document.documentElement.dataset.pronto"); if (e === "1") return; if (e === "erro") throw new Error("o estúdio não iniciou"); await dorme(500); }
    throw new Error("estúdio não ficou pronto");
  };
  const foto = async (nome, t) => {
    const estado = await js(`(() => { const e = window.__cao.desenhar(${t}); return { boca: e.boca, fendaPx: e.fenda, abertura: e.abertura, piscada: e.piscada }; })()`);
    const { data } = await cdp("Page.captureScreenshot", { format: "png" }, s);
    const png = Buffer.from(data, "base64"); writeFileSync(join(AQUI, nome + ".png"), png);
    saida[nome] = { ...estado, sha: createHash("sha256").update(png).digest("hex").slice(0, 12) };
  };
  const roteiro = { duracao: 2, envelope: Array(60).fill(0), eventos: [] };
  await abrir({ roteiro: "data:application/json," + encodeURIComponent(JSON.stringify(roteiro)) });
  await foto("repouso", 1);
  for (const [nome, v] of Object.entries({ boca: { boca: 1 }, piscada: { piscada: 1 }, cabeca: { ry: 0.4, rx: 0.15 } })) {
    await js(`window.__cao.aoVivo.enviar(${JSON.stringify({ fonte: "sintetica", ...v })})`);
    await foto(nome, 1);
  }
  await dorme(700); // o envio expira
  await foto("expirado", 1);
  for (const n of ["boca", "piscada", "cabeca"]) assert.notEqual(saida[n].sha, saida.repouso.sha, n + " não mudou a imagem");
  assert.equal(saida.expirado.sha, saida.repouso.sha, "sem envio recente o rosto deve voltar ao repouso");
  writeFileSync(join(AQUI, "medidas.json"), JSON.stringify(saida, null, 1));
  console.log(JSON.stringify(saida));
} finally {
  p.kill(); await new Promise((ok) => (p.exitCode === null ? p.once("exit", ok) : ok()));
  rmSync(perfil, { recursive: true, force: true, maxRetries: 5 });
}
