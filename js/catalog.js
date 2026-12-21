/* Catálogo del portafolio construido a partir de los propios HTML.
   No hay datos duplicados: materias, proyectos y tecnologías se leen de
   proyectos.html, de cada página de materia y del stack técnico del inicio. */
const root = new URL('../', import.meta.url);
const CACHE_KEY = 'portfolio-catalog:' + new URL(import.meta.url).search;

const parse = html => new DOMParser().parseFromString(html, 'text/html');
const text = node => node?.textContent.replace(/\s+/g, ' ').trim() || '';
const escapeRegExp = value => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

async function fetchDoc(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`No se pudo leer ${url}`);
  return parse(await response.text());
}

/* Coincidencia de una tecnología dentro del texto de un proyecto, respetando
   mayúsculas y límites de palabra (así "SQL" no coincide dentro de "PostgreSQL"). */
function mentions(content, tech) {
  return new RegExp(`(^|[^\\p{L}\\p{N}])${escapeRegExp(tech)}($|[^\\p{L}\\p{N}])`, 'u').test(content);
}

async function build() {
  const [projectsDoc, homeDoc] = await Promise.all([
    fetchDoc(new URL('proyectos.html', root)),
    fetchDoc(new URL('index.html', root)),
  ]);
  const cards = [...projectsDoc.querySelectorAll('#materias .tarjeta-materia')];
  const subjects = cards.map(card => ({
    name: text(card.querySelector('h3')),
    period: text(card.querySelector('.semestre')),
    url: new URL(card.querySelector('a[href*="index.html"]').getAttribute('href'), root).href,
  }));

  const vocabulary = new Set([...homeDoc.querySelectorAll('.tech-node')].map(text));
  // Relaciones explícitas del inicio: cada tecnología del stack enlaza a un
  // proyecto, y los proyectos destacados listan sus tecnologías.
  const curated = new Map();
  const relate = (key, tech) => { if (!curated.has(key)) curated.set(key, new Set()); curated.get(key).add(tech); };
  // Un enlace puede apuntar a materia/#id o a la página del proyecto (materia/<carpeta>/).
  homeDoc.querySelectorAll('a.tech-node[href]').forEach(link => {
    const url = new URL(link.getAttribute('href'), root);
    relate(url.hash ? `${url.pathname}${url.hash}` : url.pathname.replace(/index\.html$/, ''), text(link));
  });
  homeDoc.querySelectorAll('#destacados article[id]').forEach(article => {
    article.querySelectorAll('.lista-tecnologias li').forEach(li => {
      if (text(li).includes(' + ')) return; // "Laravel + PHP" ya está como Laravel y PHP.
      vocabulary.add(text(li));
      relate(`#${article.id}`, text(li));
    });
  });
  const docs = await Promise.all(subjects.map(subject => fetchDoc(subject.url)));
  docs.forEach(doc => doc.querySelectorAll('.tarjeta-proyecto .lista-tecnologias li').forEach(li => vocabulary.add(text(li))));

  const projects = [];
  docs.forEach((doc, index) => {
    const subject = subjects[index];
    doc.querySelectorAll('article.tarjeta-proyecto[id]').forEach(article => {
      const content = text(article);
      const listed = [...article.querySelectorAll('.lista-tecnologias li')].map(text);
      const page = article.dataset.projectUrl ? new URL(article.dataset.projectUrl, subject.url) : null;
      const linked = new Set([
        ...(curated.get(`${new URL(subject.url).pathname}#${article.id}`) || []),
        ...(page ? curated.get(page.pathname.replace(/index\.html$/, '')) || [] : []),
        ...(curated.get(`#${article.id}`) || []),
      ]);
      const techs = [...vocabulary].filter(tech => listed.includes(tech) || linked.has(tech) || mentions(content, tech));
      projects.push({
        title: text(article.querySelector('h3')),
        url: page ? page.href : `${subject.url}#${article.id}`,
        anchorUrl: `${subject.url}#${article.id}`,
        subject: subject.name,
        subjectUrl: subject.url,
        period: subject.period,
        summary: text(article.querySelector('p')).slice(0, 160),
        image: article.querySelector('img') ? new URL(article.querySelector('img').getAttribute('src'), subject.url).href : null,
        techs,
      });
    });
  });

  const techCount = new Map();
  projects.forEach(project => project.techs.forEach(tech => techCount.set(tech, (techCount.get(tech) || 0) + 1)));
  const techs = [...techCount].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'es')).map(([name, count]) => ({ name, count }));
  return { subjects, projects, techs };
}

let pending;
export function loadCatalog() {
  if (!pending) {
    pending = (async () => {
      try {
        const cached = sessionStorage.getItem(CACHE_KEY);
        if (cached) return JSON.parse(cached);
      } catch { /* almacenamiento no disponible */ }
      const catalog = await build();
      try { sessionStorage.setItem(CACHE_KEY, JSON.stringify(catalog)); } catch { /* sin caché */ }
      return catalog;
    })();
    pending.catch(() => { pending = undefined; });
  }
  return pending;
}

export const siteRoot = root;
