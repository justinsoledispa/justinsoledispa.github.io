/* Transición entre páginas: el título de la tarjeta de una materia "viaja"
   hasta el título de su página (y vuelve al regresar). Usa la View Transitions
   API entre documentos; en navegadores sin soporte la navegación es normal.
   Se carga como script clásico en <head> para registrar pagereveal a tiempo. */
(() => {
  if (!('onpagereveal' in window) || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const NAME = 'subject-title';
  const SUBJECT = /\/20\d\d-\d-[^/]+\/(index\.html)?$/;
  const clean = url => {
    const u = new URL(url, location.href);
    u.hash = '';
    u.search = '';
    return u.href.replace(/index\.html$/, '');
  };
  const isSubject = url => SUBJECT.test(new URL(url, location.href).pathname);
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

  addEventListener('pageswap', event => {
    const to = event.activation?.entry?.url;
    if (!event.viewTransition || !to) return;
    if (isSubject(to) && !isSubject(location.href)) mark(cardTitleFor(to), event.viewTransition);
    else if (isSubject(location.href) && !isSubject(to)) {
      if (new URL(to).pathname.endsWith('/proyectos.html')) mark(document.querySelector('h1'), event.viewTransition);
    }
  });

  addEventListener('pagereveal', event => {
    const from = navigation?.activation?.from?.url;
    if (!event.viewTransition || !from) return;
    if (isSubject(location.href) && !isSubject(from)) {
      if (new URL(from).pathname.endsWith('/proyectos.html')) mark(document.querySelector('h1'), event.viewTransition);
    } else if (isSubject(from) && !isSubject(location.href)) {
      mark(cardTitleFor(from), event.viewTransition);
    }
  });
})();
