import { BoxGeometry, Color, DynamicDrawUsage, InstancedMesh, MeshBasicMaterial, Object3D } from 'three';

const TOTAL = 35;

/** Representação visual de voz, suspensa entre o circuito e os dentes erguidos. */
export function criarVoz(cao) {
  const boca = cao.pecas.find((peca) => peca.nome === 'ponte-2').casa;
  const barras = new InstancedMesh(new BoxGeometry(1, 1, 1), new MeshBasicMaterial({ toneMapped: false }), TOTAL);
  barras.name = 'voz-da-trilha';
  barras.visible = false;
  barras.frustumCulled = false;
  barras.instanceMatrix.setUsage(DynamicDrawUsage);
  cao.raiz.add(barras);

  const barra = new Object3D();
  const cor = new Color();

  return function atualizar(tempo, forca) {
    barras.visible = forca > 0;
    if (!barras.visible) return;

    const fala = 0.60 + 0.23 * Math.sin(tempo * 4.7) + 0.16 * Math.sin(tempo * 7.9 + 1.2);
    const abertura = Math.min(1, forca);
    for (let i = 0; i < TOTAL; i++) {
      const x = i / (TOTAL - 1) * 2 - 1;
      const contorno = Math.cos(x * 1.49);
      const onda = 0.48 + 0.30 * Math.sin(x * 9.0 - tempo * 5.7) + 0.22 * Math.sin(x * 17.2 + tempo * 3.1);
      const altura = (0.06 + contorno * onda * fala * 1.17) * abertura;
      const luz = Math.min(1, altura / 0.72);
      barra.position.set(boca.x + x * 1.35, boca.y - 0.03, 0.065 + altura / 2);
      barra.scale.set(0.034, 0.063, altura);
      barra.updateMatrix();
      barras.setMatrixAt(i, barra.matrix);
      cor.setRGB(0.22 + 4.35 * luz, 0.011 + 0.09 * luz, 0.007 + 0.043 * luz);
      barras.setColorAt(i, cor);
    }
    barras.instanceMatrix.needsUpdate = true;
    barras.instanceColor.needsUpdate = true;
  };
}
