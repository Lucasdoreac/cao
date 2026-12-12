// Entrada leve: o HTML já traz todo o conteúdo. O 3D (three.js, postprocessing e Lenis)
// só é baixado quando o navegador tem WebGL2, o movimento está liberado e não há economia
// de dados. A decisão é tomada no <head> (classe com-gl ou sem-gl em <html>).
const html = document.documentElement;

// Seção atual no menu, sem ouvir a rolagem.
const links = new Map([...document.querySelectorAll('[data-secao]')].map((a) => [a.dataset.secao, a]));
new IntersectionObserver((entradas) => {
  for (const e of entradas) {
    const a = links.get(e.target.id);
    if (a) a.setAttribute('aria-current', e.isIntersecting ? 'true' : 'false');
  }
}, { rootMargin: '-45% 0px -45% 0px' }).observe(document.getElementById('projetos'));
for (const id of ['contato']) new IntersectionObserver(([e]) => links.get(id).setAttribute('aria-current', e.isIntersecting ? 'true' : 'false'), { rootMargin: '-45% 0px -45% 0px' }).observe(document.getElementById(id));

if (html.classList.contains('com-gl')) {
  import('./gl/app.js')
    .then((m) => m.iniciar())
    .catch((erro) => {
      // Se o 3D falhar, o site continua inteiro, como na versão sem WebGL.
      console.warn('3D desligado:', erro);
      html.classList.replace('com-gl', 'sem-gl');
    });
}
