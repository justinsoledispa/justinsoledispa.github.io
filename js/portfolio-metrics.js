const targets = [...document.querySelectorAll('[data-portfolio-metric]')];
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

/* Cuenta desde 0 hasta el valor cuando el número entra en pantalla. */
function countUp(target, value) {
  target.textContent = String(value);
  if (reduceMotion || value < 2 || !('IntersectionObserver' in window)) return;
  target.style.minWidth = `${String(value).length}ch`;
  const observer = new IntersectionObserver(entries => {
    if (!entries.some(entry => entry.isIntersecting)) return;
    observer.disconnect();
    const start = performance.now();
    const duration = 900;
    const frame = now => {
      const t = Math.min(1, (now - start) / duration);
      target.textContent = String(Math.round(value * (1 - (1 - t) ** 3)));
      if (t < 1) requestAnimationFrame(frame);
    };
    target.textContent = '0';
    requestAnimationFrame(frame);
  }, { threshold: 0.6 });
  observer.observe(target);
}

if (targets.length) {
  const root = new URL('../', import.meta.url);
  let values = {};
  try {
    const [projectsResponse, achievementsResponse] = await Promise.all([
      fetch(new URL('proyectos.html', root)),
      fetch(new URL('logros.html', root)),
    ]);
    if (!projectsResponse.ok || !achievementsResponse.ok) throw new Error('No se pudieron leer los resúmenes académicos.');
    const [projectsHTML, achievementsHTML] = await Promise.all([projectsResponse.text(), achievementsResponse.text()]);
    const projectsDoc = new DOMParser().parseFromString(projectsHTML, 'text/html');
    const achievementsDoc = new DOMParser().parseFromString(achievementsHTML, 'text/html');
    const subjects = [...projectsDoc.querySelectorAll('#materias .tarjeta-materia')];
    const projectCount = subjects.reduce((sum, subject) => sum + Number(subject.querySelector('.badge-contador')?.textContent.match(/\d+/)?.[0] || 0), 0);
    // Marca los proyectos individuales con data-individual-projects="N" en la tarjeta de su materia.
    const individual = subjects.reduce((sum, subject) => sum + Number(subject.dataset.individualProjects || 0), 0);
    values = {
      subjects: subjects.length,
      projects: projectCount,
      group: projectCount - individual,
      individual,
      credentials: achievementsDoc.querySelectorAll('.tarjeta-certificacion').length,
    };
  } catch (error) {
    console.warn('Se conservan las métricas estáticas del documento.', error);
  }
  targets.forEach(target => {
    const value = Number.isFinite(values[target.dataset.portfolioMetric])
      ? values[target.dataset.portfolioMetric]
      : Number(target.textContent);
    if (Number.isFinite(value)) countUp(target, value);
  });
}
