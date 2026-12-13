// Desenho do circuito exposto no fundo de cada poço. Função pura de canvas 2D (sem three.js):
// roda num Web Worker com OffscreenCanvas e, sem ele, na linha principal.
// Fitas ópticas, cobre, vias e terminais acompanhando o contorno real de cada peça.
//
// Saídas: `base` (cor, sRGB, transparente fora das peças) e `luz` (dados lineares, não é cor):
//   R = luz parada (respira devagar), G = fase ao longo da trilha (0..1, cresce a partir do chip),
//   B = onde o pulso corre. O shader do molde colore a transmissão.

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
  lc.fillStyle = '#20272d'; lc.fillRect(0, 0, 6, 6);
  lc.strokeStyle = '#2a333a'; lc.lineWidth = 1; lc.beginPath(); lc.moveTo(-1, 7); lc.lineTo(7, -1); lc.stroke();
  const acetinado = b.createPattern(ladrilho, 'repeat');

  /** Trilha com pulso: cada trecho curto leva a fase da distância percorrida desde o chip. */
  const fase = (pts, larg, s0, parado) => {
    l.lineWidth = larg;
    let acc = s0;
    for (let i = 2; i < pts.length; i += 2) {
      const x0 = pts[i - 2], y0 = pts[i - 1], x1 = pts[i], y1 = pts[i + 1], len = Math.hypot(x1 - x0, y1 - y0);
      const n = Math.max(1, Math.ceil(len / (3 * t)));
      for (let j = 0; j < n; j++) {
        const g = (((acc + (len * (j + 0.5)) / n) / PERIODO) % 1) * 255;
        l.strokeStyle = `rgb(${parado},${g | 0},255)`;
        l.beginPath(); l.moveTo(x0 + ((x1 - x0) * j) / n, y0 + ((y1 - y0) * j) / n); l.lineTo(x0 + ((x1 - x0) * (j + 1)) / n, y0 + ((y1 - y0) * (j + 1)) / n); l.stroke();
      }
      acc += len;
    }
  };
  const parado = (v) => `rgb(${v},0,0)`;

  const chips = [];
  ordem.forEach(({ nome, aneis }, i) => {
    const pid = i + 1;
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
    // Guarda de cobre rebaixada. Só condutores ativos entram no mapa de emissão.
    l.fillStyle = '#000'; l.fillRect(x0 - 2, y0 - 2, x1 - x0 + 4, y1 - y0 + 4);
    b.lineWidth = t * 7; b.strokeStyle = '#825438'; b.stroke(p);
    b.lineWidth = t * 5; b.strokeStyle = '#11161b'; b.stroke(p);

    // A suavização entre duas peças sobrepostas pode gerar na borda o índice
    // de uma terceira peça distante. Não deixe essa mistura girar o eixo dela.
    const cel = celulas.get(pid)?.filter((k) => {
      const x = (k % mw + 0.5) * q, y = (Math.floor(k / mw) + 0.5) * q;
      return x >= x0 && x <= x1 && y >= y0 && y <= y1;
    });
    if (!cel || cel.length < 6) { for (const c of [b, l]) c.restore(); return; }
    // Ponto mais interno e eixo principal da peça.
    let kmax = cel[0], mx = 0, my = 0;
    for (const k of cel) { if (d[k] > d[kmax]) kmax = k; mx += k % mw; my += (k / mw) | 0; }
    mx /= cel.length; my /= cel.length;
    let sxx = 0, syy = 0, sxy = 0;
    for (const k of cel) { const dx = (k % mw) - mx, dy = ((k / mw) | 0) - my; sxx += dx * dx; syy += dy * dy; sxy += dx * dy; }
    const ang = 0.5 * Math.atan2(2 * sxy, sxx - syy), ax = Math.cos(ang), ay = Math.sin(ang);
    const cx = ((kmax % mw) + 0.5) * q, cy = (((kmax / mw) | 0) + 0.5) * q, folga = d[kmax] * q;

    // Via metalizada, com aro de cobre e o furo em sombra.
    const via = (x, y, raio) => {
      for (const [f, cor] of [[1.25, '#070b0f'], [1, '#ce9060'], [0.52, '#111417']]) {
        b.fillStyle = cor; b.beginPath(); b.arc(x, y, raio * f, 0, Math.PI * 2); b.fill();
      }
    };

    // As fibras seguem juntas sob uma presilha no fim da fita. Só o centro
    // transmite. As duas bordas de cobre e a capa sombreada ficam na cor base.
    const fita = (pts, largura, atraso) => {
      if (pts.length < 8) return;
      const h = largura / 2;
      linha(b, pts, largura + 2.4 * t, '#080a0c');
      linha(b, pts, largura, '#62696c');
      linha(b, pts, largura - t, '#231c1c');
      for (const sinal of [-1, 1]) {
        linha(b, deslocar(pts, sinal * (h - t)), t, '#c18051');
        if (h > 4 * t) linha(b, deslocar(pts, sinal * 2.4 * t), t * 0.8, '#855138');
      }
      linha(b, pts, t * 2.8, '#781717');
      linha(b, pts, t * 1.2, '#ff3931');
      linha(l, pts, t * 4.4, parado(25));
      fase(pts, t * 1.8, atraso, 104);
      marcar(pts, h);
      const fim = pts.length - 2;
      const x = pts[fim], y = pts[fim + 1], dx = x - pts[fim - 2], dy = y - pts[fim - 1];
      const tam = Math.hypot(dx, dy) || 1, nx = -dy / tam, ny = dx / tam;
      b.lineCap = 'butt';
      for (const [larg, cor] of [[6, '#0c1015'], [4, '#888988'], [2, '#252a2c']]) {
        linha(b, [x - nx * (h + t), y - ny * (h + t), x + nx * (h + t), y + ny * (h + t)], larg * t, cor);
      }
      b.lineCap = 'round';
      for (const a of [-1, 1]) via(x + nx * a * h, y + ny * a * h, t);
    };

    const fino = folga < t * 6;
    const meio = Math.max(t * 3, Math.min(folga * 0.3, t * 22));
    const largura = Math.min(t * 12, Math.max(t * 5, folga * 0.62));
    const atraso = r() * PERIODO;
    if (!fino) marcar([cx, cy], meio + t * 2);

    // Nas ilhas de circuito, os barramentos saem alinhados aos terminais
    // do encapsulamento. A dobra a 45° separa os pares em direção às vias.
    const barramento = (ux, uy, sinal) => {
      const ponto = (u, v) => [cx + ux * u - uy * v * sinal, cy + uy * u + ux * v * sinal];
      for (let j = 0; j < 4; j++) {
        const desvio = meio * (0.45 + j * 0.16), dobra = j * 4 * t;
        const fim = (57 - 2 * j) * s;
        const v = desvio + dobra;
        const [ex, ey] = ponto(fim, v);
        if (dist(ex, ey) < 3 * t) continue;
        const inicio = (37 - j * 2) * s;
        const pts = [...ponto(meio, desvio), ...ponto(inicio, desvio), ...ponto(inicio + dobra, v), ex, ey];
        linha(b, pts, t * 2.1, '#0b0f12');
        linha(b, pts, t * 1.2, '#bd8056');
        via(ex, ey, t * 1.6);
        // Reserve também o meio de cada trecho, para o capacitor não
        // encobrir a trilha longa entre uma dobra e a próxima.
        for (let k = 2; k < pts.length; k += 2) {
          const dx = pts[k] - pts[k - 2], dy = pts[k + 1] - pts[k - 1];
          const n = Math.ceil(Math.hypot(dx, dy) / q);
          for (let a = 0; a < n; a++) marcar([pts[k] - dx * a / n, pts[k + 1] - dy * a / n], t);
        }
      }
    };

    if (nome === 'O-lente') {
      // O sensor redondo tem quatro saídas ópticas ladeadas por bancos de contatos.
      for (const [ux, uy] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) {
        fita(bezier(cx, cy, cx + ux * 33 * s, cy + uy * 33 * s, cx + ux * 66 * s, cy + uy * 66 * s, 24), t * 13, atraso);
        for (const sinal of [-1, 1]) barramento(ux, uy, sinal);
      }
    } else if (nome.startsWith('C-inserto-') || nome === 'O-aro') {
      // Centros medidos na prancha, em coordenadas da foto. Cada fita
      // começa no chip e termina antes da junta do próprio segmento.
      const aro = nome === 'O-aro', ox = (aro ? 631 : 402) * s, oy = (aro ? 672 : 671) * s;
      const alfa = Math.atan2(cy - oy, cx - ox), raio = Math.hypot(cy - oy, cx - ox);
      for (const sinal of [-1, 1]) {
        const pts = [cx, cy];
        for (let a = 0.04; a < Math.PI - 0.04; a += 0.04) {
          const x = ox + raio * Math.cos(alfa + sinal * a), y = oy + raio * Math.sin(alfa + sinal * a);
          if (!aro && dist(x, y) < 4 * t) break;
          pts.push(x, y);
        }
        fita(pts, aro ? t * 6 : largura, atraso);
      }
    } else if (nome === 'foice-lamina') {
      // O cabo continua sob os rebites e sob a interseção das ferramentas.
      // O recorte do poço decide quais trechos ficam à vista.
      fita(bezier(cx, cy, 644 * s, 194 * s, 544 * s, 155 * s, 42), largura, atraso);
      fita(bezier(cx, cy, 602 * s, 421 * s, 450 * s, 337 * s, 46), largura, atraso);
    } else if (nome === 'nariz') {
      for (const x of [491, 536]) fita(bezier(cx, cy, cx, 738 * s, x * s, 775 * s, 14), largura, atraso);
    } else if (nome.endsWith('-cotovelo')) {
      // A junção tem três braços. Uma reta só cortaria a borda oblíqua.
      const esquerda = nome.startsWith('E-');
      for (const [x, y] of [[249, 765], [331, 795], [284, 827]]) {
        const ex = (esquerda ? x : tamanho[0] - x) * s;
        fita(bezier(cx, cy, (cx + ex) / 2, (cy + y * s) / 2, ex, y * s, 14), largura, atraso);
      }
    } else {
      // Projeção no eixo da barra. Um furo de rebite não interrompe o sinal.
      for (const sinal of [-1, 1]) {
        let alcance = 0;
        for (const k of cel) {
          const dx = (k % mw + 0.5) * q - cx, dy = (Math.floor(k / mw) + 0.5) * q - cy;
          if (Math.abs(dx * ay - dy * ax) < q * 1.5) alcance = Math.max(alcance, sinal * (dx * ax + dy * ay));
        }
        alcance -= t * 3;
        if (alcance < meio + t * 5) continue;
        const u = alcance * sinal;
        fita(bezier(cx, cy, cx + ax * u * 0.5, cy + ay * u * 0.5, cx + ax * u, cy + ay * u, Math.ceil(alcance / (t * 4))), largura, atraso);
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
        b.fillStyle = '#91999e'; b.beginPath(); b.arc(x, y, rc, 0, 7); b.fill();
        b.fillStyle = '#121518'; b.beginPath(); b.arc(x, y, rc, -0.6, 0.9); b.lineTo(x, y); b.fill();
        b.fillStyle = '#535b63'; b.beginPath(); b.arc(x, y, rc * 0.72, 0, 7); b.fill();
        b.strokeStyle = '#181b1f'; b.lineWidth = t * 0.3; b.beginPath();
        b.moveTo(x - rc * 0.5, y); b.lineTo(x + rc * 0.5, y); b.moveTo(x, y - rc * 0.5); b.lineTo(x, y + rc * 0.5); b.stroke();
      } else {
        const deitado = r() < 0.5, w = rc * 1.8, h = rc * 0.9, [cw, ch] = deitado ? [w, h] : [h, w];
        b.fillStyle = '#845d41'; b.fillRect(x - cw / 2, y - ch / 2, cw, ch);
        b.fillStyle = '#c1b8a4';
        if (deitado) { b.fillRect(x - cw / 2, y - ch / 2, cw * 0.22, ch); b.fillRect(x + cw / 2 - cw * 0.22, y - ch / 2, cw * 0.22, ch); }
        else { b.fillRect(x - cw / 2, y - ch / 2, cw, ch * 0.22); b.fillRect(x - cw / 2, y + ch / 2 - ch * 0.22, cw, ch * 0.22); }
      }
      marcar([x, y], rc + t);
      feitos++;
    }

    if (!fino) {
      // Chip com núcleo: encapsulamento acetinado, pernas, halo vermelho em volta do corpo em relevo
      // (o corpo e o núcleo aceso são a caixa 3D por cima, em molde.js).
      l.fillStyle = '#000'; l.fillRect(cx - meio, cy - meio, 2 * meio, 2 * meio);
      b.fillStyle = '#15191c'; b.fillRect(cx - meio - t, cy - meio - t, 2 * meio + 2 * t, 2 * meio + 2 * t);
      b.strokeStyle = '#2e353b'; b.lineWidth = t * 0.6; b.strokeRect(cx - meio - t, cy - meio - t, 2 * meio + 2 * t, 2 * meio + 2 * t);
      const pernas = Math.max(3, Math.round(meio / (t * 1.8)));
      for (let k = 0; k < pernas; k++) {
        const f = -meio + (k + 0.5) * ((2 * meio) / pernas);
        for (const [qx, qy, qw, qh] of [[cx + f - t * 0.4, cy - meio - t * 2.6, t * 0.8, t * 1.6], [cx + f - t * 0.4, cy + meio + t, t * 0.8, t * 1.6],
          [cx - meio - t * 2.6, cy + f - t * 0.4, t * 1.6, t * 0.8], [cx + meio + t, cy + f - t * 0.4, t * 1.6, t * 0.8]]) {
          b.fillStyle = '#c1ad8f'; b.fillRect(qx, qy, qw, qh);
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
