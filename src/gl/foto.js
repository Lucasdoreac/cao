import { Texture, TextureLoader, SRGBColorSpace } from 'three';
import { materiais } from './cao.js';

// Todas as cenas usam uma única foto, inclusive nos materiais apagados dos projetos.
// Só a entrada é obrigatória. Uma falha de rede mantém a última versão válida.
export async function criarFoto(renderer, base, toque) {
  const carregador = new TextureLoader();
  const carregar = async (lado) => {
    const url = `${base}arte/cao-${lado}.webp`;
    let foto;
    // Descompacte a foto de detalhe já na orientação do WebGL, como no molde.
    if (lado >= 2048 && typeof createImageBitmap === 'function') {
      const resposta = await fetch(url);
      if (!resposta.ok) throw Error('Textura indisponível');
      const imagem = await createImageBitmap(await resposta.blob(), {
        imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none',
      });
      foto = new Texture(imagem);
      foto.flipY = false;
      foto.needsUpdate = true;
    } else {
      foto = await carregador.loadAsync(url);
    }
    foto.colorSpace = SRGBColorSpace;
    foto.anisotropy = 4;
    return foto;
  };
  const entrada = innerWidth < 760 ? 512 : 1024;
  let atual = await carregar(entrada);
  const estado = { lado: entrada, carregando: 0, falhas: [] };
  const faces = [];
  const conexao = navigator.connection;
  const economizar = conexao?.saveData || /^(slow-)?2g$/.test(conexao?.effectiveType);
  const limite = Math.min(renderer.capabilities.maxTextureSize,
    economizar ? entrada : navigator.deviceMemory <= 2 ? 1024 : toque || navigator.deviceMemory <= 4 ? 2048 : 4096);
  let perto = false, ultimoPerto = 0, parada = 0, anterior = 0, reserva;

  function trocar(foto) {
    renderer.initTexture(foto);
    for (const face of faces) {
      face.map = foto;
      if (face.emissiveMap === atual) face.emissiveMap = foto;
    }
    atual.dispose();
    if (atual !== reserva) atual.image.close?.();
    atual = foto;
    estado.lado = foto.image.width;
    performance.mark(`hako:foto-${estado.lado}`);
  }

  async function subir(lado) {
    estado.carregando = lado;
    try {
      const nova = await carregar(lado);
      await nova.image.decode?.();
      // Não envie a imagem grande à GPU se o visitante já saiu do detalhe.
      if (lado === 4096 && !perto) {
        nova.image.close?.();
        return;
      }
      if (lado === 4096) reserva = atual;
      trocar(nova);
    } catch {
      estado.falhas.push(lado);
    } finally {
      estado.carregando = 0;
    }
  }

  return {
    estado,
    materiais(geos) {
      const grupo = materiais(atual, geos.donos, geos.capa);
      for (const face of Object.values(grupo)) if (face.map === atual) faces.push(face);
      return grupo;
    },
    atualizar(agora, y, abertura, pixels) {
      if (Math.abs(y - anterior) > 1) parada = agora;
      anterior = y;
      perto = pixels > 2450 && innerWidth >= 760;
      if (perto) ultimoPerto = agora;
      if (estado.carregando) return;
      // 4096 em RGBA com mipmaps ocupa ~85 MiB. Ao se afastar, restaure a
      // imagem de 2048 que já foi baixada e libere a grande, sem oscilar na borda.
      if (estado.lado === 4096 && agora - ultimoPerto > 8000) {
        trocar(reserva);
        reserva = null;
      }
      // Um pedido por vez. A resolução máxima espera o fim da rolagem.
      const alvo = perto && agora - parada > 300 ? 4096 : pixels > 1100 ? 2048 : abertura > 0.4 || pixels ? 1024 : entrada;
      const lado = Math.min(estado.lado * 2, alvo);
      if (lado > estado.lado && lado <= limite && !estado.falhas.includes(lado)) subir(lado);
    },
  };
}
