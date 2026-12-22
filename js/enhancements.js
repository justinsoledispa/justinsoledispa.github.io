/* Mejoras progresivas: buscador (Ctrl+K), filtro por tecnología, ampliación
   de capturas y copiar correo. Sin este módulo todo el contenido sigue
   disponible como HTML normal. */
import { loadCatalog, siteRoot } from './catalog.js?v=202612245';
import './ambient-light.js?v=202612245';

const page = path => new URL(path, siteRoot).href;
const normalize = value => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const isMac = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
const create = (tag, props = {}, children = []) => {
  const element = Object.assign(document.createElement(tag), props);
  element.append(...children);
  return element;
};

/* ---------- Aviso breve (toast) ---------- */
let toastTimer;
function toast(message) {
  let box = document.querySelector('.site-toast');
  if (!box) {
    box = create('div', { className: 'site-toast', role: 'status' });
    box.setAttribute('aria-live', 'polite');
    document.body.append(box);
  }
  box.textContent = message;
  box.classList.add('is-visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => box.classList.remove('is-visible'), 2400);
}

/* ---------- Copiar correo ---------- */
document.addEventListener('click', async event => {
  const button = event.target.closest('[data-copy]');
  if (!button) return;
  const value = button.dataset.copy;
  try {
    await navigator.clipboard.writeText(value);
    toast(`Correo copiado: ${value}`);
  } catch {
    toast(`Copia manualmente: ${value}`);
  }
});

/* ---------- Ampliar capturas (lightbox) ---------- */
function mountLightbox() {
  const images = [...document.querySelectorAll('.thumbnail-proyecto, .readme img')].filter(image => !image.closest('a'));
  if (!images.length) return;
  let dialog, opener;
  const open = image => {
    opener = image;
    if (!dialog) {
      dialog = create('dialog', { className: 'lightbox' });
      dialog.setAttribute('aria-label', 'Imagen ampliada');
      const close = create('button', { type: 'button', className: 'lightbox-close', textContent: 'Cerrar ✕' });
      close.addEventListener('click', () => dialog.close());
      dialog.append(close, create('img', { className: 'lightbox-image', alt: '' }), create('p', { className: 'lightbox-caption' }));
      dialog.addEventListener('click', event => { if (event.target === dialog) dialog.close(); });
      dialog.addEventListener('close', () => opener?.focus({ preventScroll: true }));
      document.body.append(dialog);
    }
    const big = dialog.querySelector('img');
    big.src = image.currentSrc || image.src;
    big.alt = image.alt;
    // En las galerías del README la leyenda de la figura describe mejor la captura que el alt.
    const caption = image.closest('figure')?.querySelector('figcaption')?.textContent.trim();
    dialog.querySelector('.lightbox-caption').textContent = caption || image.alt;
    dialog.showModal();
  };
  images.forEach(image => {
    // En el listado de materias la imagen lleva a la página de la materia.
    const link = image.closest('#materias .tarjeta-materia')?.querySelector('a[href*="index.html"]');
    image.tabIndex = 0;
    image.setAttribute('role', link ? 'link' : 'button');
    image.setAttribute('aria-label', link ? `Abrir ${link.closest('.tarjeta-materia').querySelector('h3').textContent}` : `Ampliar imagen: ${image.alt}`);
    image.classList.add(link ? 'is-linked' : 'is-zoomable');
    const activate = () => (link ? link.click() : open(image));
    image.addEventListener('click', activate);
    image.addEventListener('keydown', event => {
      if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); activate(); }
    });
  });
}

/* ---------- Proyectos por tecnología (proyectos.html) ----------
   Sección propia, antes de la galería espacial: la galería reemplaza el
   listado de materias y cambia de altura al montarse. */
async function mountTechFilter() {
  const anchor = document.querySelector('[data-spatial-gallery="proyectos"]');
  if (!anchor) return;
  const section = create('section', { id: 'por-tecnologia', className: 'seccion-proyectos seccion-amplia tech-section' });
  section.setAttribute('aria-labelledby', 'titulo-por-tecnologia');
  section.innerHTML = '<div class="encabezado-seccion"><span class="etiqueta-seccion">Stack</span>'
    + '<h2 id="titulo-por-tecnologia">Proyectos por tecnología</h2>'
    + '<p>Elige una tecnología para ver en qué proyectos la usé.</p></div>';
  const box = create('div', { className: 'tech-filter' });
  box.setAttribute('role', 'group');
  box.setAttribute('aria-label', 'Tecnologías');
  const chips = create('div', { className: 'tech-filter-chips' });
  const status = create('p', { className: 'tech-filter-status', role: 'status', textContent: 'Cargando tecnologías…' });
  status.setAttribute('aria-live', 'polite');
  const results = create('div', { className: 'tech-results' });
  box.append(chips, status);
  section.append(box, results);
  anchor.before(section);

  let catalog;
  try { catalog = await loadCatalog(); } catch { section.remove(); return; }

  const COLLAPSED = 14;
  let expanded = false;
  let active = new URLSearchParams(location.search).get('tech');
  if (active && !catalog.techs.some(tech => tech.name === active)) active = null;

  const renderChips = () => {
    chips.replaceChildren();
    const visible = expanded || catalog.techs.length <= COLLAPSED + 2 ? [...catalog.techs] : catalog.techs.slice(0, COLLAPSED);
    if (active && !visible.some(tech => tech.name === active)) visible.push(catalog.techs.find(tech => tech.name === active));
    visible.forEach(tech => {
      const chip = create('button', { type: 'button', className: 'tech-chip' }, [tech.name, create('span', { textContent: tech.count })]);
      chip.setAttribute('aria-pressed', String(tech.name === active));
      chip.addEventListener('click', () => apply(tech.name === active ? null : tech.name));
      chips.append(chip);
    });
    if (catalog.techs.length > COLLAPSED + 2) {
      const more = create('button', { type: 'button', className: 'tech-chip tech-chip-more', textContent: expanded ? 'Ver menos' : `Ver todas (+${catalog.techs.length - COLLAPSED})` });
      more.setAttribute('aria-expanded', String(expanded));
      more.addEventListener('click', () => { expanded = !expanded; renderChips(); });
      chips.append(more);
    }
    if (active) {
      const clear = create('button', { type: 'button', className: 'tech-chip tech-chip-more', textContent: 'Limpiar ✕' });
      clear.addEventListener('click', () => apply(null));
      chips.append(clear);
    }
  };

  const projectCard = project => {
    const card = create('a', { className: 'tech-result', href: project.url });
    if (project.image) card.append(create('img', { src: project.image, alt: '', loading: 'lazy', decoding: 'async' }));
    const techs = create('ul', { className: 'tech-result-techs' });
    project.techs.forEach(tech => {
      const item = create('li', { textContent: tech });
      if (tech === active) item.className = 'is-active';
      techs.append(item);
    });
    card.append(
      create('span', { className: 'tech-result-meta', textContent: `${project.period} · ${project.subject}` }),
      create('strong', { className: 'tech-result-title', textContent: project.title }),
      techs,
    );
    return card;
  };

  const apply = tech => {
    active = tech;
    const url = new URL(location.href);
    if (tech) url.searchParams.set('tech', tech); else url.searchParams.delete('tech');
    history.replaceState(history.state, '', url);
    const matches = tech ? catalog.projects.filter(project => project.techs.includes(tech)) : [];
    const subjects = new Set(matches.map(project => project.subject)).size;
    results.replaceChildren(...matches.map(projectCard));
    status.textContent = tech
      ? `${matches.length} ${matches.length === 1 ? 'proyecto' : 'proyectos'} en ${subjects} ${subjects === 1 ? 'materia' : 'materias'} usan ${tech}.`
      : `${catalog.techs.length} tecnologías en ${catalog.projects.length} proyectos.`;
    renderChips();
  };
  apply(active);
  if (location.hash === '#por-tecnologia') section.scrollIntoView({ block: 'start', behavior: 'instant' });
}

/* ---------- Buscador tipo terminal (Ctrl+K) ---------- */
function mountCommandPalette() {
  const navbar = document.querySelector('.navbar');
  if (!navbar) return;
  const shortcut = isMac ? '⌘K' : 'Ctrl K';
  const trigger = create('button', { type: 'button', className: 'command-trigger' }, [
    create('span', { textContent: 'Buscar' }),
    create('kbd', { textContent: shortcut }),
  ]);
  trigger.setAttribute('aria-haspopup', 'dialog');
  trigger.setAttribute('aria-keyshortcuts', isMac ? 'Meta+K' : 'Control+K');
  navbar.querySelector('.navbar-toggle')?.before(trigger);

  const staticEntries = [
    { title: 'Inicio', hint: 'Página', url: page('index.html'), keys: 'home portada' },
    { title: 'Proyectos y materias', hint: 'Página', url: page('proyectos.html'), keys: 'materias listado' },
    { title: 'Logros', hint: 'Página', url: page('logros.html'), keys: 'aws academy certificados insignias spacehack hackaton' },
    { title: 'Trayectoria académica', hint: 'Inicio', url: page('index.html#trayectoria'), keys: 'periodos arbol' },
    { title: 'Stack técnico', hint: 'Inicio', url: page('index.html#tecnologias'), keys: 'tecnologias herramientas' },
    { title: 'Contacto', hint: 'Inicio', url: page('index.html#contacto'), keys: 'correo email' },
    { title: 'Descargar CV', hint: 'PDF', url: page('cv-justin-soledispa.pdf'), keys: 'curriculum hoja de vida resume' },
    { title: 'GitHub', hint: 'Externo', url: 'https://github.com/justinsoledispa', keys: 'repositorios codigo' },
    { title: 'LinkedIn', hint: 'Externo', url: 'https://www.linkedin.com/in/justin-soledispa-due%C3%B1as-391962336/', keys: 'perfil profesional' },
  ];
  let entries = staticEntries;
  let results = [];
  let selected = 0;
  let dialog, input, list, returnFocus;

  const index = catalog => {
    entries = [
      ...staticEntries,
      ...catalog.subjects.map(subject => ({ title: subject.name, hint: `Materia · ${subject.period}`, url: subject.url, keys: 'materia' })),
      ...catalog.projects.map(project => ({ title: project.title, hint: `Proyecto · ${project.subject}`, url: project.url, keys: `${project.techs.join(' ')} ${project.summary}` })),
      ...catalog.techs.map(tech => ({ title: tech.name, hint: `Tecnología · ${tech.count} ${tech.count === 1 ? 'proyecto' : 'proyectos'}`, url: `${page('proyectos.html')}?tech=${encodeURIComponent(tech.name)}#por-tecnologia`, keys: 'tecnologia stack' })),
    ];
    entries.forEach(entry => { entry.haystack = normalize(`${entry.title} ${entry.hint} ${entry.keys}`); entry.name = normalize(entry.title); });
    if (dialog?.open) search();
  };
  staticEntries.forEach(entry => { entry.haystack = normalize(`${entry.title} ${entry.hint} ${entry.keys}`); entry.name = normalize(entry.title); });

  const search = () => {
    const query = normalize(input.value.trim());
    const tokens = query.split(/\s+/).filter(Boolean);
    results = (tokens.length ? entries.filter(entry => tokens.every(token => entry.haystack.includes(token))) : entries.slice(0, 9))
      .map(entry => ({ entry, score: !query ? 0 : entry.name.startsWith(query) ? 3 : entry.name.includes(query) ? 2 : 1 }))
      .sort((a, b) => b.score - a.score)
      .slice(0, 12)
      .map(({ entry }) => entry);
    selected = 0;
    list.replaceChildren(...results.map((entry, i) => {
      const option = create('li', { id: `command-option-${i}`, role: 'option' }, [
        create('span', { className: 'command-title', textContent: entry.title }),
        create('span', { className: 'command-hint', textContent: entry.hint }),
      ]);
      option.addEventListener('click', () => go(entry));
      option.addEventListener('pointermove', () => highlight(i));
      return option;
    }));
    if (!results.length) list.append(create('li', { className: 'command-empty', textContent: `Sin resultados para "${input.value.trim()}"` }));
    highlight(0);
  };

  const highlight = i => {
    selected = i;
    [...list.querySelectorAll('[role="option"]')].forEach((option, n) => option.setAttribute('aria-selected', String(n === i)));
    const current = list.querySelector(`#command-option-${i}`);
    if (current) { input.setAttribute('aria-activedescendant', current.id); current.scrollIntoView({ block: 'nearest' }); }
    else input.removeAttribute('aria-activedescendant');
  };

  const go = entry => {
    dialog.close();
    if (entry.url.startsWith(siteRoot.origin)) location.href = entry.url;
    else window.open(entry.url, '_blank', 'noopener');
  };

  const build = () => {
    dialog = create('dialog', { className: 'command-palette' });
    dialog.setAttribute('aria-label', 'Buscar en el portafolio');
    const prompt = create('label', { className: 'command-prompt', htmlFor: 'command-input', textContent: '~/justin$' });
    input = create('input', { id: 'command-input', type: 'search', placeholder: 'Busca una materia, proyecto o tecnología…', autocomplete: 'off', spellcheck: false });
    input.setAttribute('role', 'combobox');
    input.setAttribute('aria-expanded', 'true');
    input.setAttribute('aria-controls', 'command-results');
    input.setAttribute('aria-autocomplete', 'list');
    list = create('ul', { id: 'command-results', className: 'command-results', role: 'listbox' });
    list.setAttribute('aria-label', 'Resultados');
    const help = create('p', { className: 'command-help' }, ['↑↓ moverse · Enter abrir · Esc cerrar']);
    dialog.append(create('div', { className: 'command-field' }, [prompt, input]), list, help);
    input.addEventListener('input', search);
    input.addEventListener('keydown', event => {
      if (event.key === 'ArrowDown') { event.preventDefault(); if (results.length) highlight((selected + 1) % results.length); }
      else if (event.key === 'ArrowUp') { event.preventDefault(); if (results.length) highlight((selected - 1 + results.length) % results.length); }
      else if (event.key === 'Enter' && results[selected]) { event.preventDefault(); go(results[selected]); }
      // En un campo de búsqueda, Escape solo borraría el texto: aquí cierra el buscador de una vez.
      else if (event.key === 'Escape') { event.preventDefault(); dialog.close(); }
    });
    dialog.addEventListener('click', event => { if (event.target === dialog) dialog.close(); });
    // El foco vuelve a donde estaba al abrir (el botón o, con Ctrl+K, el elemento activo).
    dialog.addEventListener('close', () => (returnFocus?.isConnected ? returnFocus : trigger).focus({ preventScroll: true }));
    document.body.append(dialog);
  };

  const open = () => {
    if (!dialog) build();
    if (dialog.open) return;
    returnFocus = document.activeElement && document.activeElement !== document.body ? document.activeElement : trigger;
    input.value = '';
    search();
    dialog.showModal();
    input.focus();
    loadCatalog().then(index).catch(() => {});
  };

  trigger.addEventListener('click', open);
  document.addEventListener('keydown', event => {
    const typing = event.target.closest?.('input, textarea, select, [contenteditable="true"]');
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
      event.preventDefault();
      if (dialog?.open) dialog.close(); else open();
    } else if (event.key === '/' && !typing && !dialog?.open) {
      event.preventDefault();
      open();
    }
  });
}

mountCommandPalette();
mountLightbox();
mountTechFilter();
