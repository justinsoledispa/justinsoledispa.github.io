/* Iluminación ambiental: un brillo radial muy tenue sigue al puntero sobre
   algunas tarjetas oscuras. Solo con mouse o trackpad y sin movimiento
   reducido; no toca la Exploded View, el Git Tree ni la galería espacial. */
const SURFACES = [
  '#destacados .tarjeta-materia',
  '.tarjeta-proyecto',
  '.tarjeta-certificacion',
  '.tarjeta-hackaton',
  '.contexto-grupo',
  '.panel-contacto',
].join(', ');
const EXCLUDED = '.spatial-section, [data-spatial-gallery], .formation-map, .academic-tree, .tree-section';

const finePointer = matchMedia('(hover: hover) and (pointer: fine)');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

let lit = null;
let frame = 0;
let pending = null;

function surfaceFrom(target) {
  const surface = target instanceof Element ? target.closest(SURFACES) : null;
  return surface && !surface.closest(EXCLUDED) ? surface : null;
}

function light(surface) {
  if (lit === surface) return;
  lit?.classList.remove('is-lit');
  lit = surface;
  if (!surface) return;
  if (!surface.querySelector(':scope > .ambient-glow')) {
    surface.classList.add('has-ambient');
    surface.prepend(Object.assign(document.createElement('span'), { className: 'ambient-glow', ariaHidden: 'true' }));
  }
  surface.classList.add('is-lit');
}

function onMove(event) {
  pending = event;
  if (frame) return;
  frame = requestAnimationFrame(() => {  // como mucho una actualización por cuadro
    frame = 0;
    const surface = surfaceFrom(pending.target);
    light(surface);
    if (!surface) return;
    const box = surface.getBoundingClientRect();
    surface.style.setProperty('--glow-x', `${pending.clientX - box.left}px`);
    surface.style.setProperty('--glow-y', `${pending.clientY - box.top}px`);
  });
}

function sync() {
  const enabled = finePointer.matches && !reducedMotion.matches;
  document.removeEventListener('pointermove', onMove);
  if (enabled) document.addEventListener('pointermove', onMove, { passive: true });
  else light(null);
}

document.addEventListener('pointerleave', () => light(null));
finePointer.addEventListener('change', sync);
reducedMotion.addEventListener('change', sync);
sync();
