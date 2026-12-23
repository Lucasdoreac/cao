// Entrada leve: o HTML já traz todo o conteúdo. A cena (three.js, postprocessing e Lenis)
// só é baixada quando o navegador tem WebGL2. A decisão é tomada no <head> (classe com-gl ou sem-gl em <html>).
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

const alternativa = document.querySelector('.alternativa');
function mostrarCartaz(motivo) {
  html.classList.remove('com-gl', 'gl-pronto');
  html.classList.add('sem-gl');
  const cartaz = document.getElementById('cartaz-estatico');
  if (cartaz) cartaz.replaceWith(cartaz.content);
  alternativa.hidden = false;
  alternativa.textContent = motivo;
}

async function animar() {
  try {
    const cena = await import('./gl/app.js');
    await cena.iniciar();
  } catch (erro) {
    console.warn('Cena desligada', erro);
    mostrarCartaz('O navegador não conseguiu iniciar a animação. A imagem mostra o CAO parado.');
  }
}

if (html.classList.contains('com-gl')) animar();
else mostrarCartaz(html.dataset.pausa);
document.querySelector('#cena').addEventListener('webglcontextlost', () => {
  mostrarCartaz('O navegador interrompeu a aceleração gráfica. A imagem mostra o CAO parado.');
});
