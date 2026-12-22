/* Transición entre páginas: el título de una tarjeta "viaja" hasta el título
   de la página que abre (y vuelve al regresar). Pares padre → hijo:
     proyectos.html → página de materia → página de proyecto.
   Usa la View Transitions API entre documentos; sin soporte, la navegación es
   normal. Se carga como script clásico en <head> para registrar pagereveal a tiempo. */
(() => {
  if (!('onpagereveal' in window) || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const NAME = 'subject-title';
  const SUBJECT = /\/20\d\d-\d-[^/]+\/(index\.html)?$/;
  const PROJECT = /\/20\d\d-\d-[^/]+\/[^/]+\/(index\.html)?$/;
  const clean = url => {
    const u = new URL(url, location.href);
    u.hash = '';
    u.search = '';
    return u.href.replace(/index\.html$/, '');
  };
  const kind = url => {
    const path = new URL(url, location.href).pathname;
    if (path.endsWith('/proyectos.html')) return 'list';
    if (SUBJECT.test(path)) return 'subject';
    if (PROJECT.test(path)) return 'project';
    return 'other';
  };
  /* ¿"child" es una página que se abre desde una tarjeta de "parent"? */
  const isChild = (parent, child) => {
    const pair = `${kind(parent)}>${kind(child)}`;
    if (pair === 'list>subject') return true;
    return pair === 'subject>project' && clean(child).startsWith(clean(parent));
  };
  const cardTitleFor = url => {
    const target = clean(url);
    for (const link of document.querySelectorAll('.tarjeta-materia a[href]')) {
      if (clean(link.href) === target && !new URL(link.href).hash) return link.closest('.tarjeta-materia').querySelector('h3');
    }
    return null;
  };
  const mark = (element, transition) => {
    if (!element || !transition) return;
    element.style.viewTransitionName = NAME;
    transition.finished.finally(() => { element.style.viewTransitionName = ''; });
  };

  /* Si el navegador cancela la transición (por ejemplo al volver con la caché
     de historial), su promesa "ready" se rechaza; no es un error del sitio. */
  const quiet = transition => {
    if (!transition) return;
    for (const promise of [transition.ready, transition.updateCallbackDone, transition.finished]) promise?.catch(() => {});
  };

  addEventListener('pageswap', event => {
    const to = event.activation?.entry?.url;
    quiet(event.viewTransition);
    if (!event.viewTransition || !to) return;
    if (isChild(location.href, to)) mark(cardTitleFor(to), event.viewTransition);
    else if (isChild(to, location.href)) mark(document.querySelector('h1'), event.viewTransition);
  });

  addEventListener('pagereveal', event => {
    const from = navigation?.activation?.from?.url;
    quiet(event.viewTransition);
    if (!event.viewTransition || !from) return;
    if (isChild(from, location.href)) mark(document.querySelector('h1'), event.viewTransition);
    else if (isChild(location.href, from)) mark(cardTitleFor(from), event.viewTransition);
  });
})();
