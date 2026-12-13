// Desenha o circuito do molde fora da linha principal (OffscreenCanvas num Web Worker) e devolve
// duas ImageBitmap já viradas para o WebGL (flipY), mais a posição dos chips.
import { desenharFundos } from './molde-desenho.js';

onmessage = async ({ data: { ordem, tamanho, lado } }) => {
  const r = desenharFundos(ordem, tamanho, lado, (w, h) => new OffscreenCanvas(w, h));
  const [base, luz] = await Promise.all([
    createImageBitmap(r.base, { imageOrientation: 'flipY' }),
    createImageBitmap(r.luz, { imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' }),
  ]);
  postMessage({ base, luz, chips: r.chips, ms: r.ms }, [base, luz]);
};
