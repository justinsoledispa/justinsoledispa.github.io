const targets = [...document.querySelectorAll('[data-portfolio-metric]')];
if (targets.length) {
  const root = new URL('../', import.meta.url);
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
    const values = {
      subjects: subjects.length,
      projects: projectCount,
      credentials: achievementsDoc.querySelectorAll('.tarjeta-certificacion').length,
    };
    targets.forEach(target => {
      const value = values[target.dataset.portfolioMetric];
      if (Number.isFinite(value)) target.textContent = String(value);
    });
  } catch (error) {
    console.warn('Se conservan las métricas estáticas del documento.', error);
  }
}
