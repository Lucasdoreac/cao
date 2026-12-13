// Desenho do circuito exposto no fundo de cada poço. Função pura de canvas 2D (sem three.js):
// roda num Web Worker com OffscreenCanvas e, sem ele, na linha principal.
// Componentes internos de um agente, biomecânicos e futuristas (nada de engrenagem): feixes de
// fibra em fuso como músculos, terminando em conectores tipo sinapse com dendritos; chip com
// núcleo e halo; cabo chato flexível com conectores; capacitores. Grafite acetinado; a luz âmbar
// fica só nas trilhas, nos núcleos e nas sinapses.
//
// Saídas: `base` (cor, sRGB, transparente fora das peças) e `luz` (dados lineares, não é cor):
//   R = luz parada (respira devagar), G = fase ao longo da trilha (0..1, cresce a partir do chip),
//   B = onde o pulso corre. O shader do molde transforma isso em âmbar.

function caminho(aneis, s, criarCaminho) {
  const p = criarCaminho();
  for (const pts of aneis) {
    p.moveTo(pts[0] * s, pts[1] * s);
    for (let i = 2; i < pts.length; i += 2) p.lineTo(pts[i] * s, pts[i + 1] * s);
    p.closePath();
  }
  return p;
}

/** Gerador determinístico (mesma placa a cada visita). */
function sorteio(semente) {
  let h = 2166136261;
  for (let i = 0; i < semente.length; i++) { h ^= semente.charCodeAt(i); h = Math.imul(h, 16777619); }
  return () => { h ^= h << 13; h ^= h >>> 17; h ^= h << 5; return ((h >>> 0) % 100000) / 100000; };
}

function linha(c, pts, larg, cor) {
  if (pts.length < 4) return;
  c.beginPath(); c.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]);
  c.lineWidth = larg; c.strokeStyle = cor; c.stroke();
}

/** Desloca uma polilinha pela normal (cabo chato: trilhas paralelas). */
function deslocar(pts, d) {
  const n = pts.length / 2, out = new Array(pts.length);
  for (let i = 0; i < n; i++) {
    const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1);
    let tx = pts[b * 2] - pts[a * 2], ty = pts[b * 2 + 1] - pts[a * 2 + 1];
    const l = Math.hypot(tx, ty) || 1; tx /= l; ty /= l;
    out[i * 2] = pts[i * 2] - ty * d; out[i * 2 + 1] = pts[i * 2 + 1] + tx * d;
  }
  return out;
}

function bezier(x0, y0, x1, y1, x2, y2, n) {
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const u = i / n, a = (1 - u) * (1 - u), b = 2 * u * (1 - u), c = u * u;
    pts.push(a * x0 + b * x1 + c * x2, a * y0 + b * y1 + c * y2);
  }
  return pts;
}

export function desenharFundos(ordem, tamanho, lado, criarCanvas, criarCaminho = () => new Path2D()) {
  const inicio = performance.now();
  const s = lado / Math.max(...tamanho);
  const W = Math.round(tamanho[0] * s), H = Math.round(tamanho[1] * s);
  const base = criarCanvas(W, H), luz = criarCanvas(W, H);
  const b = base.getContext('2d'), l = luz.getContext('2d');
  l.fillStyle = '#000'; l.fillRect(0, 0, W, H);
  for (const c of [b, l]) { c.lineCap = 'round'; c.lineJoin = 'round'; }
  const t = Math.max(1, s * 0.75); // largura de uma trilha
  const PERIODO = t * 70; // distância entre dois pulsos na mesma trilha

  // Máscara em baixa resolução com o índice de cada peça e a distância até a borda da própria
  // peça (chanfro 1/√2). Substitui milhares de isPointInPath por consultas a uma tabela.
  const q = 4, mw = Math.ceil(W / q), mh = Math.ceil(H / q);
  const mc = criarCanvas(mw, mh), m = mc.getContext('2d', { willReadFrequently: true });
  ordem.forEach(({ aneis }, i) => { m.fillStyle = `rgb(${i + 1},0,0)`; m.fill(caminho(aneis, s / q, criarCaminho), 'evenodd'); });
  const px = m.getImageData(0, 0, mw, mh).data;
  const id = new Uint8Array(mw * mh), d = new Float32Array(mw * mh), ocupado = new Uint8Array(mw * mh);
  for (let k = 0; k < id.length; k++) id[k] = px[k * 4 + 3] > 250 ? px[k * 4] : 0;
  for (let y = 0; y < mh; y++) for (let x = 0; x < mw; x++) {
    const k = y * mw + x, v = id[k];
    const borda = !v || x === 0 || y === 0 || x === mw - 1 || y === mh - 1 || id[k - 1] !== v || id[k + 1] !== v || id[k - mw] !== v || id[k + mw] !== v;
    d[k] = !v ? 0 : borda ? 1 : 1e9;
  }
  const relaxar = (k, j, custo) => { if (id[j] === id[k] && d[j] + custo < d[k]) d[k] = d[j] + custo; };
  for (let y = 1; y < mh - 1; y++) for (let x = 1; x < mw - 1; x++) {
    const k = y * mw + x; if (d[k] <= 1) continue;
    relaxar(k, k - 1, 1); relaxar(k, k - mw, 1); relaxar(k, k - mw - 1, 1.414); relaxar(k, k - mw + 1, 1.414);
  }
  for (let y = mh - 2; y > 0; y--) for (let x = mw - 2; x > 0; x--) {
    const k = y * mw + x; if (d[k] <= 1) continue;
    relaxar(k, k + 1, 1); relaxar(k, k + mw, 1); relaxar(k, k + mw + 1, 1.414); relaxar(k, k + mw - 1, 1.414);
  }
  const celulas = new Map();
  for (let k = 0; k < id.length; k++) if (id[k]) { if (!celulas.has(id[k])) celulas.set(id[k], []); celulas.get(id[k]).push(k); }
  const indice = (x, y) => { const cx = (x / q) | 0, cy = (y / q) | 0; return cx < 0 || cy < 0 || cx >= mw || cy >= mh ? -1 : cy * mw + cx; };
  const marcar = (pts, r) => {
    const rc = Math.ceil(r / q);
    for (let i = 0; i < pts.length; i += 2) {
      const cx = (pts[i] / q) | 0, cy = (pts[i + 1] / q) | 0;
      for (let y = cy - rc; y <= cy + rc; y++) for (let x = cx - rc; x <= cx + rc; x++) if (x >= 0 && y >= 0 && x < mw && y < mh) ocupado[y * mw + x] = 1;
    }
  };

  // Grafite acetinado: escovado fino na diagonal.
  const ladrilho = criarCanvas(6, 6), lc = ladrilho.getContext('2d');
  lc.fillStyle = '#101316'; lc.fillRect(0, 0, 6, 6);
  lc.strokeStyle = '#161a1e'; lc.lineWidth = 1; lc.beginPath(); lc.moveTo(-1, 7); lc.lineTo(7, -1); lc.stroke();
  const acetinado = b.createPattern(ladrilho, 'repeat');

  /** Trilha com pulso: cada trecho curto leva a fase da distância percorrida desde o chip. */
  const fase = (pts, larg, s0, parado = 18) => {
    l.lineWidth = larg;
    let acc = s0;
    for (let i = 2; i < pts.length; i += 2) {
      const x0 = pts[i - 2], y0 = pts[i - 1], x1 = pts[i], y1 = pts[i + 1], len = Math.hypot(x1 - x0, y1 - y0);
      const n = Math.max(1, Math.ceil(len / 5));
      for (let j = 0; j < n; j++) {
        const g = (((acc + (len * (j + 0.5)) / n) / PERIODO) % 1) * 255;
        l.strokeStyle = `rgb(${parado},${g | 0},255)`;
        l.beginPath(); l.moveTo(x0 + ((x1 - x0) * j) / n, y0 + ((y1 - y0) * j) / n); l.lineTo(x0 + ((x1 - x0) * (j + 1)) / n, y0 + ((y1 - y0) * (j + 1)) / n); l.stroke();
      }
      acc += len;
    }
    return acc;
  };
  const parado = (v) => `rgb(${v},0,0)`;

  const chips = [];
  ordem.forEach(({ nome, aneis }, i) => {
    const pid = i + 1, cel = celulas.get(pid);
    const r = sorteio(nome);
    const dist = (x, y) => { const k = indice(x, y); return k >= 0 && id[k] === pid ? d[k] * q : 0; };
    const livre = (x, y) => { const k = indice(x, y); return k >= 0 && !ocupado[k]; };
    const p = caminho(aneis, s, criarCaminho);
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const a of aneis) for (let j = 0; j < a.length; j += 2) {
      x0 = Math.min(x0, a[j] * s); x1 = Math.max(x1, a[j] * s); y0 = Math.min(y0, a[j + 1] * s); y1 = Math.max(y1, a[j + 1] * s);
    }
    for (const c of [b, l]) { c.save(); c.clip(p, 'evenodd'); }
    b.fillStyle = acetinado; b.fillRect(x0 - 2, y0 - 2, x1 - x0 + 4, y1 - y0 + 4);
    // Trilha de guarda paralela à borda: a boca do poço continua num fio âmbar baixo.
    const recuo = t * 3.5;
    b.lineWidth = 2 * recuo + t; b.strokeStyle = '#3a3128'; b.stroke(p);
    b.lineWidth = 2 * recuo - t; b.strokeStyle = '#101316'; b.stroke(p);
    l.lineWidth = 2 * recuo + t * 0.5; l.strokeStyle = parado(70); l.stroke(p);
    l.lineWidth = 2 * recuo - t * 0.5; l.strokeStyle = '#000'; l.stroke(p);

    if (!cel || cel.length < 6) { for (const c of [b, l]) c.restore(); return; }
    // Ponto mais interno e eixo principal da peça.
    let kmax = cel[0], mx = 0, my = 0;
    for (const k of cel) { if (d[k] > d[kmax]) kmax = k; mx += k % mw; my += (k / mw) | 0; }
    mx /= cel.length; my /= cel.length;
    let sxx = 0, syy = 0, sxy = 0;
    for (const k of cel) { const dx = (k % mw) - mx, dy = ((k / mw) | 0) - my; sxx += dx * dx; syy += dy * dy; sxy += dx * dy; }
    const ang = 0.5 * Math.atan2(2 * sxy, sxx - syy), ax = Math.cos(ang), ay = Math.sin(ang);
    const cx = ((kmax % mw) + 0.5) * q, cy = (((kmax / mw) | 0) + 0.5) * q, folga = d[kmax] * q;

    /** Segue a crista do mapa de distâncias (o meio da peça), a partir de (x, y) na direção u. */
    const crista = (x, y, ux, uy, margem) => {
      const pts = [], st = Math.max(2, t * 2);
      for (let n = 0; n < 400; n++) {
        let nx = x + ux * st, ny = y + uy * st;
        const lx = -uy, ly = ux, o = st * 0.8;
        const d0 = dist(nx, ny), d1 = dist(nx + lx * o, ny + ly * o), d2 = dist(nx - lx * o, ny - ly * o);
        if (d1 > d0 && d1 >= d2) { nx += lx * o * 0.4; ny += ly * o * 0.4; } else if (d2 > d0) { nx -= lx * o * 0.4; ny -= ly * o * 0.4; }
        if (dist(nx, ny) < margem) break;
        const dx = nx - x, dy = ny - y, len = Math.hypot(dx, dy) || 1;
        ux = ux * 0.7 + (dx / len) * 0.3; uy = uy * 0.7 + (dy / len) * 0.3;
        const lu = Math.hypot(ux, uy); ux /= lu; uy /= lu;
        x = nx; y = ny; pts.push(x, y);
      }
      return pts;
    };

    /** Cabo chato flexível: película escura, trilhas finas com pulso e um conector em cada ponta. */
    const fita = (pts, largura) => {
      if (pts.length < 8) return;
      const n = Math.max(2, Math.min(7, Math.floor(largura / (t * 1.5))));
      linha(b, pts, largura + t * 1.2, '#2a2f35');
      linha(b, pts, largura, '#0c0f12');
      const s0 = r() * PERIODO;
      for (let k = 0; k < n; k++) {
        const o = (k - (n - 1) / 2) * (largura / n);
        const po = deslocar(pts, o);
        linha(b, po, t * 0.5, '#5a4535');
        fase(po, t * 0.5, s0 + k * PERIODO * 0.13, 14);
      }
      for (const j of [0, pts.length - 2]) {
        const a = j ? pts.length - 4 : 2, tx = pts[a] - pts[j], ty = pts[a + 1] - pts[j + 1], tl = Math.hypot(tx, ty) || 1;
        const nx = -ty / tl, ny = tx / tl, mxp = pts[j], myp = pts[j + 1], h = largura / 2 + t;
        b.lineCap = 'butt';
        linha(b, [mxp - nx * h, myp - ny * h, mxp + nx * h, myp + ny * h], t * 3, '#474d53');
        linha(b, [mxp - nx * h, myp - ny * h, mxp + nx * h, myp + ny * h], t * 1.2, '#22272b');
        b.lineCap = 'round';
      }
      marcar(pts, largura / 2 + t);
    };

    /** Sinapse: bulbo com anel aceso, nó central e dendritos curtos que bifurcam. */
    const sinapse = (x, y, ux, uy, rb, s0) => {
      b.fillStyle = '#30363c'; b.beginPath(); b.arc(x, y, rb, 0, 7); b.fill();
      b.fillStyle = '#0c0f11'; b.beginPath(); b.arc(x, y, rb * 0.64, 0, 7); b.fill();
      b.fillStyle = '#4a5158'; b.beginPath(); b.arc(x, y, rb * 0.24, 0, 7); b.fill();
      l.lineWidth = t * 0.55; l.strokeStyle = parado(140); l.beginPath(); l.arc(x, y, rb * 0.8, 0, 7); l.stroke();
      l.fillStyle = parado(210); l.beginPath(); l.arc(x, y, rb * 0.24, 0, 7); l.fill();
      const nd = 3 + (r() < 0.5 ? 1 : 0), a0 = Math.atan2(uy, ux);
      for (let j = 0; j < nd; j++) {
        const a = a0 + (j - (nd - 1) / 2) * 0.6 + (r() - 0.5) * 0.3, comp = rb * (2 + r() * 2.5);
        const sx = x + Math.cos(a) * rb, sy = y + Math.sin(a) * rb;
        const dobra = a + (r() - 0.5) * 0.7;
        const mxp = sx + Math.cos(a) * comp * 0.55, myp = sy + Math.sin(a) * comp * 0.55;
        const ex = mxp + Math.cos(dobra) * comp * 0.45, ey = myp + Math.sin(dobra) * comp * 0.45;
        if (dist(ex, ey) < t * 2.5 || dist(mxp, myp) < t * 2.5) continue;
        const ramo = [sx, sy, mxp, myp, ex, ey];
        linha(b, ramo, t * 0.5, '#2a3035');
        const fim = fase(ramo, t * 0.45, s0, 10);
        const fa = dobra + (r() < 0.5 ? 0.9 : -0.9), fx = mxp + Math.cos(fa) * comp * 0.35, fy = myp + Math.sin(fa) * comp * 0.35;
        if (dist(fx, fy) > t * 2.5) { linha(b, [mxp, myp, fx, fy], t * 0.4, '#2a3035'); fase([mxp, myp, fx, fy], t * 0.35, fim - comp * 0.45, 10); }
        for (const [bx, by] of [[ex, ey], [fx, fy]]) {
          if (dist(bx, by) < t * 2.5) continue;
          b.fillStyle = '#3f464d'; b.beginPath(); b.arc(bx, by, t * 0.75, 0, 7); b.fill();
          l.fillStyle = parado(120); l.beginPath(); l.arc(bx, by, t * 0.45, 0, 7); l.fill();
        }
        marcar(ramo, t);
      }
    };

    /** Feixe de fibras em fuso (músculo): fios que se abrem no meio e se juntam nas pontas. */
    const feixe = (pts, largura, s0) => {
      const n = pts.length / 2;
      const nf = Math.max(4, Math.min(16, Math.round(largura / (t * 1.05))));
      const meia = (u) => (largura / 2) * (0.3 + 0.7 * Math.sin(Math.PI * u));
      const esquerda = [], direita = [];
      const normais = deslocar(pts, 1);
      for (let k = 0; k < n; k++) {
        const u = k / (n - 1), nx = normais[k * 2] - pts[k * 2], ny = normais[k * 2 + 1] - pts[k * 2 + 1], w = meia(u) + t * 0.6;
        esquerda.push(pts[k * 2] + nx * w, pts[k * 2 + 1] + ny * w);
        direita.push(pts[k * 2] - nx * w, pts[k * 2 + 1] - ny * w);
      }
      b.fillStyle = '#0a0d0f'; b.beginPath(); b.moveTo(esquerda[0], esquerda[1]);
      for (let k = 2; k < esquerda.length; k += 2) b.lineTo(esquerda[k], esquerda[k + 1]);
      for (let k = direita.length - 2; k >= 0; k -= 2) b.lineTo(direita[k], direita[k + 1]);
      b.closePath(); b.fill();
      const cores = ['#1f2429', '#272d32', '#2d3439'];
      const nucleo = nf > 6 ? [Math.floor(nf / 2) - 1, Math.floor(nf / 2) + 1] : [Math.floor(nf / 2)];
      for (let f = 0; f < nf; f++) {
        const fr = nf > 1 ? f / (nf - 1) - 0.5 : 0, fio = [];
        for (let k = 0; k < n; k++) {
          const u = k / (n - 1), nx = normais[k * 2] - pts[k * 2], ny = normais[k * 2 + 1] - pts[k * 2 + 1], o = fr * 2 * meia(u);
          fio.push(pts[k * 2] + nx * o, pts[k * 2 + 1] + ny * o);
        }
        const ehNucleo = nucleo.includes(f);
        linha(b, fio, t * 0.75, ehNucleo ? '#3a2d22' : cores[f % 3]);
        if (!ehNucleo && f % 2 === 0) linha(b, fio, t * 0.22, '#3c444b'); // brilho acetinado
        if (ehNucleo) fase(fio, t * 0.6, s0 + f * 7, 16);
      }
      marcar(pts, largura / 2);
    };

    const fino = folga < t * 6;
    const meio = Math.max(t * 3, Math.min(folga * 0.3, t * 22));
    if (fino) {
      // Barras estreitas: um cabo chato correndo pelo meio, de ponta a ponta.
      const ida = crista(cx, cy, ax, ay, t * 2.5), volta = crista(cx, cy, -ax, -ay, t * 2.5);
      const pts = [];
      for (let k = volta.length - 2; k >= 0; k -= 2) pts.push(volta[k], volta[k + 1]);
      pts.push(cx, cy, ...ida);
      fita(pts, Math.max(t * 2.5, Math.min(folga * 1.1, t * 8)));
    } else {
      marcar([cx, cy], meio * 1.15);
      // Cabo chato saindo do chip ao longo do eixo da peça.
      const sentido = r() < 0.5 ? 1 : -1;
      const ini = [cx + ax * sentido * (meio + t * 3), cy + ay * sentido * (meio + t * 3)];
      const larguraFita = Math.max(t * 3, Math.min(folga * 0.45, t * 9));
      const fpc = crista(ini[0], ini[1], ax * sentido, ay * sentido, larguraFita / 2 + t * 3);
      fita([...ini, ...fpc], larguraFita);
      // Feixes em leque, longe do eixo do cabo.
      const tentativas = 10;
      let feitos = 0;
      const usadas = [];
      for (let j = 0; j < tentativas && feitos < 6; j++) {
        const a = ang + Math.PI / 2 + (j / tentativas) * Math.PI * 2 + (r() - 0.5) * 0.5;
        const ux = Math.cos(a), uy = Math.sin(a);
        if (Math.abs(ux * ax + uy * ay) > 0.82 && j) continue;
        const sx = cx + ux * (meio * 1.15 + t * 6), sy = cy + uy * (meio * 1.15 + t * 6);
        let ex = sx, ey = sy, comp = 0;
        const st = t * 2;
        while (comp < folga * 3 && dist(ex + ux * st, ey + uy * st) > t * 6 && livre(ex + ux * st * 3, ey + uy * st * 3)) { ex += ux * st; ey += uy * st; comp += st; }
        if (comp < t * 12) continue;
        const curva = (r() - 0.5) * 0.45 * comp;
        const c1x = (sx + ex) / 2 - uy * curva, c1y = (sy + ey) / 2 + ux * curva;
        let pts = bezier(sx, sy, c1x, c1y, ex, ey, 22);
        let menor = Infinity;
        for (let k = 0; k < pts.length; k += 2) menor = Math.min(menor, dist(pts[k], pts[k + 1]));
        if (menor < t * 3) { pts = bezier(sx, sy, (sx + ex) / 2, (sy + ey) / 2, ex, ey, 22); menor = t * 3; }
        const largura = Math.max(t * 3, Math.min(menor * 1.3, folga * 0.3, comp * 0.4));
        usadas.push(a);
        const s0 = r() * PERIODO;
        // Encaixe do feixe no chip.
        b.lineCap = 'butt'; linha(b, [sx - uy * largura * 0.3, sy + ux * largura * 0.3, sx + uy * largura * 0.3, sy - ux * largura * 0.3], t * 2, '#3a4046'); b.lineCap = 'round';
        feixe(pts, largura, s0);
        const fimX = pts[pts.length - 2], fimY = pts[pts.length - 1], tx = fimX - pts[pts.length - 4], ty = fimY - pts[pts.length - 3], tl = Math.hypot(tx, ty) || 1;
        sinapse(fimX, fimY, tx / tl, ty / tl, Math.max(t * 2, Math.min(largura * 0.45, t * 4.5)), s0 + comp);
        feitos++;
      }
    }

    if (!fino) {
      // Barramentos curtos: três trilhas saindo das pernas do chip, retas e depois a 45°, até uma via.
      const direcoes = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]];
      const n = meio > t * 6 ? 3 : 1;
      for (const [dx, dy] of direcoes) {
        if (r() < 0.3) continue;
        const comp = Math.hypot(dx, dy), ux = dx / comp, uy = dy / comp, nx = -uy, ny = ux;
        const gira = r() < 0.5 ? 1 : -1, vx = (ux - gira * nx) / Math.SQRT2, vy = (uy - gira * ny) / Math.SQRT2;
        const s0 = r() * PERIODO;
        for (let k = 0; k < n; k++) {
          const o = (k - (n - 1) / 2) * t * 2.6;
          let x = cx + ux * (meio * 1.15 + t * 5) + nx * o, y = cy + uy * (meio * 1.15 + t * 5) + ny * o;
          if (!dist(x, y) || !livre(x + ux * t * 3, y + uy * t * 3)) continue;
          const pts = [x, y], reto = meio * (0.5 + r() * 0.8) + k * t * 2, st = t * 2;
          let andou = 0, dobrou = false;
          for (let i = 0; i < 400; i++) {
            const ax2 = dobrou ? vx : ux, ay2 = dobrou ? vy : uy, qx = x + ax2 * st, qy = y + ay2 * st;
            if (dist(qx + ax2 * t * 5, qy + ay2 * t * 5) < t * 4 || !livre(qx + ax2 * t * 2, qy + ay2 * t * 2)) break;
            x = qx; y = qy; andou += st;
            if (!dobrou && andou > reto) { dobrou = true; pts.push(x, y); }
          }
          pts.push(x, y);
          if (Math.hypot(x - pts[0], y - pts[1]) < t * 5) continue;
          linha(b, pts, t * 0.9, '#4a3a2c');
          fase(pts, t * 0.45, s0 + k * 9, 14);
          b.fillStyle = '#5a5047'; b.beginPath(); b.arc(x, y, t * 1.5, 0, 7); b.fill();
          b.fillStyle = '#101316'; b.beginPath(); b.arc(x, y, t * 0.6, 0, 7); b.fill();
          l.strokeStyle = parado(130); l.lineWidth = t * 0.5; l.beginPath(); l.arc(x, y, t * 1.05, 0, 7); l.stroke();
          marcar(pts, t * 1.2);
        }
      }
    }

    // Capacitores em pontos livres: eletrolíticos vistos de cima (lata acetinada com a cruz de
    // alívio e a faixa de polaridade) e cerâmicos pequenos. Sem luz.
    const quantos = Math.min(12, Math.floor(cel.length / 60));
    const escala = Math.max(1, Math.min(2.4, folga / (t * 22)));
    for (let j = 0, feitos = 0; j < 60 && feitos < quantos; j++) {
      const k = cel[(r() * cel.length) | 0], x = ((k % mw) + 0.5) * q, y = (((k / mw) | 0) + 0.5) * q;
      const rc = t * (1.6 + r() * 1.6) * escala;
      if (dist(x, y) < rc + t * 3 || !livre(x, y) || !livre(x + rc, y) || !livre(x - rc, y) || !livre(x, y + rc) || !livre(x, y - rc)) continue;
      if (r() < 0.6) {
        b.fillStyle = '#3a3f45'; b.beginPath(); b.arc(x, y, rc, 0, 7); b.fill();
        b.fillStyle = '#121518'; b.beginPath(); b.arc(x, y, rc, -0.6, 0.9); b.lineTo(x, y); b.fill();
        b.fillStyle = '#2b3035'; b.beginPath(); b.arc(x, y, rc * 0.72, 0, 7); b.fill();
        b.strokeStyle = '#181b1f'; b.lineWidth = t * 0.3; b.beginPath();
        b.moveTo(x - rc * 0.5, y); b.lineTo(x + rc * 0.5, y); b.moveTo(x, y - rc * 0.5); b.lineTo(x, y + rc * 0.5); b.stroke();
      } else {
        const deitado = r() < 0.5, w = rc * 1.8, h = rc * 0.9, [cw, ch] = deitado ? [w, h] : [h, w];
        b.fillStyle = '#2b2622'; b.fillRect(x - cw / 2, y - ch / 2, cw, ch);
        b.fillStyle = '#6b7075';
        if (deitado) { b.fillRect(x - cw / 2, y - ch / 2, cw * 0.22, ch); b.fillRect(x + cw / 2 - cw * 0.22, y - ch / 2, cw * 0.22, ch); }
        else { b.fillRect(x - cw / 2, y - ch / 2, cw, ch * 0.22); b.fillRect(x - cw / 2, y + ch / 2 - ch * 0.22, cw, ch * 0.22); }
      }
      marcar([x, y], rc + t);
      feitos++;
    }

    if (!fino) {
      // Chip com núcleo: encapsulamento acetinado, pernas, halo âmbar em volta do corpo em relevo
      // (o corpo e o núcleo aceso são a caixa 3D por cima, em molde.js).
      b.fillStyle = '#15191c'; b.fillRect(cx - meio - t, cy - meio - t, 2 * meio + 2 * t, 2 * meio + 2 * t);
      b.strokeStyle = '#2e353b'; b.lineWidth = t * 0.6; b.strokeRect(cx - meio - t, cy - meio - t, 2 * meio + 2 * t, 2 * meio + 2 * t);
      const pernas = Math.max(3, Math.round(meio / (t * 1.8)));
      for (let k = 0; k < pernas; k++) {
        const f = -meio + (k + 0.5) * ((2 * meio) / pernas);
        for (const [qx, qy, qw, qh] of [[cx + f - t * 0.4, cy - meio - t * 2.6, t * 0.8, t * 1.6], [cx + f - t * 0.4, cy + meio + t, t * 0.8, t * 1.6],
          [cx - meio - t * 2.6, cy + f - t * 0.4, t * 1.6, t * 0.8], [cx + meio + t, cy + f - t * 0.4, t * 1.6, t * 0.8]]) {
          b.fillStyle = '#626970'; b.fillRect(qx, qy, qw, qh);
          l.fillStyle = parado(55); l.fillRect(qx, qy, qw, qh);
        }
      }
      b.fillStyle = '#0b0d0f'; b.fillRect(cx - meio * 0.8, cy - meio * 0.8, meio * 1.6, meio * 1.6);
      b.strokeStyle = '#262c31'; b.lineWidth = t * 0.5; b.beginPath(); b.arc(cx, cy, meio * 0.55, 0, 7); b.stroke();
      l.strokeStyle = parado(150); l.lineWidth = t * 0.6; l.strokeRect(cx - meio * 0.74, cy - meio * 0.74, meio * 1.48, meio * 1.48);
      l.fillStyle = parado(230); l.beginPath(); l.arc(cx, cy, meio * 0.3, 0, 7); l.fill();
      chips.push({ nome, x: cx / s, y: cy / s, lado: (meio * 2) / s });
    }
    for (const c of [b, l]) c.restore();
  });
  return { base, luz, chips, ms: performance.now() - inicio };
}
