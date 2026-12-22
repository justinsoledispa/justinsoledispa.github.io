/* Progressive enhancement: all original HTML stays navigable without this module. */
const rootURL = new URL('../', import.meta.url);
import { director, mountEditorial, motion } from './motion.js?v=202612233';
import { mountAcademic } from './academic.js?v=202612233';
export { motion };
const home = new URL('index.html', rootURL).href;
const projects = new URL('proyectos.html', rootURL).href;
const pageName = document.querySelector('h1')?.textContent.trim() || 'Portafolio';
const isSubject = /\/20\d\d-\d-[^/]+\//.test(location.pathname);
const isProject = document.body.classList.contains('pagina-proyecto');

function navigation() {
  const skip = document.createElement('a');
  skip.className = 'skip-link';
  skip.href = '#contenido';
  skip.textContent = 'Saltar al contenido';
  document.body.prepend(skip);
  document.querySelector('main')?.setAttribute('id', 'contenido');
  const bar = document.createElement('div');
  bar.className = 'location-bar';
  const nav = document.createElement('nav');
  nav.setAttribute('aria-label', 'Ruta del portafolio');
  const a = document.createElement('a');
  a.href = home; a.textContent = '~/justin'; nav.append(a);
  if (isSubject) {
    const sep = document.createElement('span'); sep.textContent = '/'; nav.append(sep);
    const parent = document.createElement('a'); parent.href = projects; parent.textContent = 'proyectos'; nav.append(parent);
    if (isProject) {
      const sep2 = document.createElement('span'); sep2.textContent = '/'; nav.append(sep2);
      const subject = document.createElement('a'); subject.href = new URL('../index.html', location.href).href; subject.textContent = document.body.dataset.subject || 'materia'; nav.append(subject);
    }
  }
  const separator = document.createElement('span'); separator.textContent = '/';
  const current = document.createElement('span'); current.setAttribute('aria-current', 'page');
  current.textContent = isSubject ? pageName : location.pathname.endsWith('proyectos.html') ? 'proyectos' : location.pathname.endsWith('logros.html') ? 'logros' : 'inicio';
  nav.append(separator, current);
  bar.append(nav); document.querySelector('.navbar')?.after(bar);
  const dock = document.createElement('div'); dock.className = 'system-dock';
  dock.innerHTML = '<span data-dock-status>Explorado 0%</span><progress max="100" value="0" aria-label="Progreso de lectura"></progress>';
  document.body.append(dock);
  const status=dock.querySelector('[data-dock-status]'), meter=dock.querySelector('progress');
  let dockState='reading', percent=0;
  const showStatus=()=>{status.textContent=dockState==='reading'?`Explorado ${percent}%`:dockState==='loading'?'Abriendo directorio':'Recorriendo';};
  director.subscribe(({state,location})=>{
    current.textContent=location.replace('~/justin/','')||'inicio';
    dockState=state;showStatus();
  });
  director.add({element:document.body,always:true,update(){
    const value=Math.min(100,Math.max(0,100*scrollY/Math.max(1,document.documentElement.scrollHeight-innerHeight)));
    meter.value=value;
    const rounded=Math.round(value);
    if(rounded!==percent){percent=rounded;showStatus();}  // el texto solo cambia cuando cambia el número entero
    return false;
  }});
  const trace=document.createElement('div');trace.className='experience-trace';trace.setAttribute('aria-hidden','true');
  trace.innerHTML='<svg viewBox="0 0 100 100" preserveAspectRatio="none"><path d="M4 0V38l2 2v25l-2 2v33"/><path d="M96 0v65l-2 2v33"/></svg>';
  document.body.append(trace);

}

navigation(); mountEditorial();
document.addEventListener('click',async event=>{
  const link=event.target.closest('a[href="#archivo"]');if(!link)return;
  const destination=document.getElementById('archivo');if(!destination||director.static)return;
  event.preventDefault();
  const inset=document.querySelector('.location-bar').getBoundingClientRect().bottom;
  const arrived=await director.scrollTo(scrollY+destination.getBoundingClientRect().top-inset);
  if(arrived){history.pushState(null,'','#archivo');destination.querySelector('.spatial-stage')?.focus({preventScroll:true});}
});
// Classify, do not recolor: existing lime labels keep both their color and treatment.
document.querySelectorAll('.hero-etiqueta,.etiqueta-seccion,.badge').forEach(element=>{
  const color=getComputedStyle(element).color.replace(/\s/g,'');
  element.classList.add(color==='rgb(171,227,74)'||element.classList.contains('badge-finalizado')?'eyebrow-green':'eyebrow-dark');
});
mountAcademic();

const core = document.querySelector('[data-core]');
if (core) {
  const observer = new IntersectionObserver(entries => {
    if (!entries.some(e => e.isIntersecting)) return;
    observer.disconnect();
  import('./core.js?v=202612233').then(module => module.mountCore(core)).catch(error => {
      console.warn('El diagrama conserva su ilustración estática.', error);
      document.querySelector('.home-sequence')?.classList.add('is-static');
    });
  }, { rootMargin: '200px' });
  observer.observe(core);
}

const gallery = document.querySelector('[data-spatial-gallery]');
if (gallery) {
  if (location.hash.startsWith('#archivo/')) gallery.scrollIntoView({ behavior: 'instant' });
  const observer = new IntersectionObserver(entries => {
    if (!entries.some(e => e.isIntersecting)) return;
    observer.disconnect();
    import('./gallery.js?v=202612233').then(module => module.mountGallery(gallery)).catch(error => {
      console.warn('La galería usa la navegación convencional.', error);
      gallery.querySelector('.spatial-message').innerHTML = '<p>La vista espacial no está disponible en este navegador.</p><a href="#' + (gallery.dataset.spatialGallery === 'logros' ? 'certificaciones' : gallery.dataset.spatialGallery === 'subject' ? 'proyectos' : 'materias') + '">Ir al contenido completo ↓</a>';
    });
  }, { rootMargin: '900px' });
  observer.observe(gallery);
}
