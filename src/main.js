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

const alternativa = document.querySelector('.alternativa');
const ativar = alternativa.querySelector('button');
function mostrarCartaz(motivo, permitir = false) {
  html.classList.remove('com-gl', 'gl-pronto');
  html.classList.add('sem-gl');
  alternativa.hidden = false;
  alternativa.querySelector('span').textContent = motivo;
  ativar.hidden = !permitir;
}

async function animar() {
  alternativa.hidden = true;
  html.classList.replace('sem-gl', 'com-gl');
  try {
    const cena = await import('./gl/app.js');
    await cena.iniciar();
  } catch (erro) {
    console.warn('3D desligado', erro);
    mostrarCartaz('O navegador não conseguiu iniciar o 3D.');
  }
}

if (html.classList.contains('com-gl')) animar();
else mostrarCartaz(html.dataset.pausa, !html.dataset.semWebgl);
ativar.addEventListener('click', () => {
  // A escolha vale para as próximas visitas neste navegador.
  try { localStorage.setItem('cao-animado', '1'); } catch {}
  animar();
});
document.querySelector('#cena').addEventListener('webglcontextlost', () => {
  mostrarCartaz('O navegador interrompeu a aceleração gráfica.');
});
