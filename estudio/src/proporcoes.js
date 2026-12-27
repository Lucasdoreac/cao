// Proporções do farol do CAO. O olho O é a lente: circular, como o aro, a pálpebra e a tela CRT.
// Nenhuma expressão, piscada, fala ou pose muda essa forma. A piscada é a pálpebra mecânica
// (abertura); a letra só muda de profundidade (z) e de presença. Nunca é achatada nem estreitada.
export const PROPORCAO_FIXA = Object.freeze({ escalaY: 1, largura: 1 });

/** Argumentos de tracos.atualizar() para os dois olhos. Sem escalaY nem largura: só z.
 *  A piscada não entra aqui de propósito. */
export function argumentosDasLetras({ presenca, realce }) {
  return {
    C: { z: 0.05 * realce },
    O: { z: -0.03 + 0.14 * presenca },
  };
}

// O guia embutido mantém todo o círculo visível inclusive na piscada: simula
// a expressão pela intensidade, não por fenda oval. O estudo não embutido
// conserva seu obturador mecânico original.
export function aberturaDoFarol({montado,abertura,inclinacao,centro,sorriso,luz}) {
  return montado ? {abertura:1,inclinacao:0,centro:0,sorriso:0,luz:luz*(.35+.65*abertura)}
                 : {abertura,inclinacao,centro,sorriso,luz};
}
