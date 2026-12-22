import * as THREE from '../vendor/three/three.module.min.js';
import { CSS3DObject, CSS3DRenderer } from '../vendor/three/CSS3DRenderer.js';
import { director, MOTION, clamp, mix } from './motion.js?v=202612245';
import { range, ease } from './motion-config.js?v=202612245';

const cache=new Map();
const slugify=text=>text.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/-$/,'');
async function documentAt(url,signal){
  if(cache.has(url))return cache.get(url);
  const response=await fetch(url,{signal});if(!response.ok)throw new Error(`HTTP ${response.status}`);
  const doc=new DOMParser().parseFromString(await response.text(),'text/html');cache.set(url,doc);return doc;
}
function fileFrom(article,url){
  const title=article.querySelector('h3').textContent.trim(),source=article.dataset.projectUrl?new URL(article.dataset.projectUrl,url):new URL(url);if(!article.dataset.projectUrl)source.hash=article.id||slugify(title);
  const image=article.querySelector('img');
  return {title,meta:article.querySelector('.badge')?.textContent.trim()||'Proyecto académico',
    description:article.querySelector('.proyecto-detalle p,p')?.textContent.trim()||'',
    image:image?.src,alt:image?.alt,badge:article.classList.contains('tarjeta-certificacion'),url:source.href};
}

/** One camera follows document scroll, without wheel interception, bays or pagination. */
export async function mountGallery(host){
  const type=host.dataset.spatialGallery,stage=host.querySelector('.spatial-stage');
  const back=host.querySelector('[data-back]'),viewSwitch=host.querySelector('[data-view-switch]');
  const current=host.querySelector('[data-current]'),status=host.querySelector('.spatial-status');
  const heading=host.querySelector('.encabezado-seccion'),headingText=heading.querySelector('h2').textContent;
  const rootURL=new URL('../',import.meta.url),projectURL=new URL('proyectos.html',rootURL).href;
  const rootDocument=type==='home'?await documentAt(projectURL):document;
  const roots=['home','proyectos'].includes(type)?[...rootDocument.querySelectorAll('#materias .tarjeta-materia')].map(article=>{
    const url=new URL(article.querySelector('a').getAttribute('href'),projectURL);
    return {title:article.querySelector('h3').textContent.trim(),meta:article.querySelector('.semestre').textContent.trim()+' / '+article.querySelector('.badge').textContent.trim(),
      description:article.querySelector(':scope > p')?.textContent.trim()||'',reference:article.querySelector('.proyecto-representativo')?.textContent.trim()||'',url:url.href,id:url.pathname.split('/').at(-2),directory:true};
  }):[...document.querySelectorAll(type==='logros'?'.tarjeta-certificacion,.tarjeta-hackaton':'#proyectos .tarjeta-materia')].map(article=>fileFrom(article,location.href));
  if(!roots.length)throw new Error('No hay contenido académico para este recorrido.');
  const world=new THREE.Scene();world.fog=new THREE.Fog(0x101018,1800,7200);
  const html=new THREE.Scene(),camera=new THREE.PerspectiveCamera(38,1,1,26000);
  const css=new CSS3DRenderer();css.domElement.className='spatial-html';stage.append(css.domElement);
  const webglHost=document.createElement('div');webglHost.className='spatial-webgl';stage.prepend(webglHost);
  const flatList=document.createElement('div');flatList.className='spatial-flat-list';stage.append(flatList);
  const listHeading=document.createElement('div');listHeading.className='flat-list-heading';
  listHeading.innerHTML='<h2>Proyectos por Materia</h2><p>Materias ordenadas por periodo. Abre cada página académica para consultar sus proyectos.</p>';
  const architecture=new THREE.Group();world.add(architecture);
  const line=new THREE.LineBasicMaterial({color:0x3a3a4d,transparent:true,opacity:.6});
  const violet=new THREE.LineBasicMaterial({color:0x5b21b6,transparent:true,opacity:.7});
  const cyan=new THREE.LineBasicMaterial({color:0x4cc0cf,transparent:true,opacity:.35});
  const grid=new THREE.GridHelper(24000,120,0x3a3a4d,0x2a2a38);grid.position.set(0,-300,-10000);architecture.add(grid);
  for(let i=0;i<20;i++){
    const z=500-i*MOTION.distance.station;
    const points=[[-830,-300,z],[-830,460,z],[830,460,z],[830,-300,z]];
    architecture.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(points.map(p=>new THREE.Vector3(...p))),i%3===0?violet:line));
  }
  for(const x of [-580,580])architecture.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(x,-299,1500),new THREE.Vector3(x,-299,-20000)]),cyan));
  let webgl=null,available=true,entries=roots,directory=null,objects=[],rootContext=null;
  let preferredView='scroll',hasViewPreference=false;
  try{preferredView=localStorage.getItem('portfolio-view')||'scroll';hasViewPreference=localStorage.getItem('portfolio-view')!==null;}catch{}
  let cursor=0,target=0,active=-1,origin=0,baseX=0,flat=director.static||preferredView==='list'||(stage.clientWidth<540&&!hasViewPreference),wantedFlat=flat;
  if(type==='proyectos'&&location.hash==='#materias'){flat=true;wantedFlat=true;}
  let focus={x:0,z:0,dim:1},pending=null,disposed=false,visible=false,measurePending=2;
  const distance=MOTION.distance.station,perFile=MOTION.distance.scrollPerFile;
  const prefix=['home','proyectos'].includes(type)?'~/justin/proyectos/':type==='logros'?'~/justin/logros/':`~/justin/proyectos/${document.querySelector('h1').textContent.trim()}/`;
  const mobile=()=>stage.clientWidth<1000;
  const travelSpan=()=>Math.max(240,(entries.length-1)*perFile);
  function topInset(){const r=document.querySelector('.location-bar').getBoundingClientRect();return r.bottom;}
  function startY(){return host.getBoundingClientRect().top+scrollY-topInset();}
  function depth(){const focal=stage.clientHeight/(2*Math.tan(THREE.MathUtils.degToRad(camera.fov/2)));return Math.max(850,focal*(mobile()?390/Math.max(280,stage.clientWidth-40):1));}
  function setupRenderer(){
    if(webgl||!available||director.static)return;
    try{
      webgl=new THREE.WebGLRenderer({alpha:true,antialias:false,powerPreference:'low-power'});
      webgl.setClearColor(0x101018,0);webgl.setPixelRatio(Math.min(devicePixelRatio,1.35));
      webglHost.append(webgl.domElement);webgl.domElement.setAttribute('aria-hidden','true');
      webgl.domElement.addEventListener('webglcontextlost',event=>{event.preventDefault();available=false;setFlat(true);status.textContent='Vista de lista activada: WebGL no está disponible.';});
    }catch{available=false;flat=true;}
  }
  function label(){return prefix+(directory?directory.title+'/':'')+(entries[active]?.title||'');}
  function announce(index){
    if(index===active)return;active=index;
    const title=entries[index]?.title||'';current.textContent=entries[index]?.meta||title;
    status.textContent=directory?directory.title+' / '+title:title;
    host.dataset.activeEntry=String(index);host.dataset.activeTitle=title;
  }
  function makeCard(entry,index){
    const card=document.createElement('article');card.className='spatial-card'+(entry.badge?' is-badge':'');card.dataset.fileIndex=index;
    const meta=document.createElement('span');meta.textContent=entry.meta;if(entry.directory)meta.className='spatial-card-period-badge';card.append(meta);
    if(entry.image){const img=document.createElement('img');img.src=entry.image;img.alt=entry.alt||entry.title;img.width=390;img.height=150;img.decoding='async';card.append(img);}
    const title=document.createElement('h3');title.textContent=entry.title;title.title=entry.title;card.append(title);
    const p=document.createElement('p');p.textContent=entry.description.length>140?entry.description.slice(0,137)+'…':entry.description;card.append(p);
    if(entry.reference){const reference=document.createElement('p');reference.className='spatial-card-reference';reference.textContent=entry.reference;card.append(reference);}
    const link=document.createElement('a');link.href=entry.url;link.textContent='Página ↗';link.setAttribute('aria-label',`Abrir página de ${entry.title}`);
    card.append(link);
    return card;
  }
  function layout(){
    objects.forEach((object,i)=>{
      const side=mobile()||entries.length===1?0:i%2===0?-1:1;
      object.position.set(baseX+side*(235+(i%3)*18),[0,-12,18][i%3],origin-i*distance);
      object.userData.side=side;object.rotation.y=side*-.08;
    });
  }
  function rebuild(){
    objects.forEach(object=>{html.remove(object);object.element.remove();});objects=[];flatList.replaceChildren();
    if(flat&&!directory&&type==='proyectos')flatList.append(listHeading);
    entries.forEach((entry,index)=>{
      const card=makeCard(entry,index);
      if(flat)flatList.append(card);
      else{const object=new CSS3DObject(card);html.add(object);objects.push(object);}
    });
    host.classList.toggle('is-flat',flat);host.style.setProperty('--spatial-travel',travelSpan()+'px');
    heading.querySelector('h2').textContent=directory?.title||headingText;
    flatList.hidden=!flat;css.domElement.hidden=flat;webglHost.hidden=flat;
    viewSwitch?.setAttribute('aria-checked',String(flat));
    back.hidden=!directory;
    measurePending=2;active=-1;announce(Math.round(target));layout();resize();director.wake();
  }
  function resize(){
    const w=stage.clientWidth,h=stage.clientHeight;if(!w||!h)return;
    measurePending=2;camera.aspect=w/h;camera.updateProjectionMatrix();css.setSize(w,h);webgl?.setSize(w,h);layout();director.wake();
  }
  function setFlat(value){
    const oldCursor=cursor;flat=value||director.static||!available;setupRenderer();if(!available)flat=true;
    rebuild();cursor=target=oldCursor;
    if(visible)window.scrollTo({top:flat?startY():startY()+cursor*perFile,behavior:'instant'});
  }
  async function approach(index){
    const object=objects[index];if(flat||!object||director.static)return true;
    object.element.classList.add('is-approaching');
    const from={...focus},toX=object.position.x-baseX;
    const done=await director.transition('entering',p=>{focus={x:mix(from.x,toX,p),z:mix(from.z,-MOTION.distance.approach,p),dim:mix(1,.25,p)};},MOTION.duration.travel,'reading');
    object.element.classList.remove('is-approaching');return done;
  }
  async function enter(entry,index,record=true,immediate=false){
    pending?.abort();pending=new AbortController();
    const token=director.begin('loading');status.textContent=`Abriendo ${entry.title}…`;
    try{
      const doc=await documentAt(entry.url,pending.signal);
      if(!director.valid(token))return;
      const files=[...doc.querySelectorAll('#proyectos .tarjeta-materia')].map(article=>fileFrom(article,entry.url));
      if(!files.length)throw new Error('No hay artículos de proyecto.');
      const snapshot={cursor:immediate?index:target,origin,baseX,entryIndex:index};
      const selected=objects[index]?.position.clone()||new THREE.Vector3(baseX,0,origin-index*distance);
      if(!immediate&&!await approach(index)){director.wake();return;}
      rootContext=snapshot;directory=entry;entries=files;origin=selected.z-MOTION.distance.approach;baseX=selected.x;cursor=target=0;focus={x:0,z:0,dim:1};
      rebuild();
      // History restores native scroll after popstate; settle on the shared next frame.
      if(immediate)await director.transition('restoring',()=>scrollTo({top:startY(),behavior:'instant'}),0);
      else scrollTo({top:startY(),behavior:'instant'});
      director.setLocation(label());
      if(record)history.pushState(null,'',`#archivo/${entry.id}`);
      if(!immediate)(flat?flatList:css.domElement).querySelector('a')?.focus({preventScroll:true});
      director.cancel();
    }catch(error){
      if(error.name==='AbortError')return;
      director.cancel();status.replaceChildren(document.createTextNode('No se pudo abrir el espacio. '));
      const link=document.createElement('a');link.href=entry.url;link.textContent='Abrir la página directamente';status.append(link);
    }
  }
  async function toRoot(record=true){
    if(!directory)return;pending?.abort();
    const saved=rootContext||{cursor:0,origin:0,baseX:0};
    if(!flat&&!director.static){const from={...focus};const ok=await director.transition('restoring',p=>{focus={x:from.x,z:mix(from.z,MOTION.distance.approach,p),dim:mix(1,.4,p)};},MOTION.duration.restore);if(!ok){focus={x:0,z:0,dim:1};return;}}
    entries=roots;directory=null;origin=saved.origin;baseX=saved.baseX;cursor=target=saved.cursor;focus={x:0,z:0,dim:1};
    rebuild();scrollTo({top:startY()+cursor*perFile,behavior:'instant'});director.setLocation(label());
    if(record)history.pushState(null,'','#archivo');
  }
  const rememberView=value=>{wantedFlat=value;try{localStorage.setItem('portfolio-view',value?'list':'scroll');}catch{}director.cancel();setFlat(value);};
  viewSwitch?.addEventListener('click',()=>rememberView(!flat));
  back.addEventListener('click',()=>toRoot());
  // Explicit keyboard alternatives scroll the same continuous track; no discrete camera jumps.
  stage.addEventListener('keydown',event=>{
    if(flat||event.target.closest('button,a,select,input'))return;
    if(event.key==='ArrowRight'||event.key==='ArrowLeft'){
      event.preventDefault();director.scrollTo(startY()+clamp(Math.round(target)+(event.key==='ArrowRight'?1:-1),0,entries.length-1)*perFile);
    }
  });
  const release=director.add({element:host,resize,measure(){if(measurePending>0){objects.forEach(object=>object.userData.height=object.element.offsetHeight||450);measurePending--;}},visibility(on){visible=on;},update({rect,dt,height,state,static:still}){
    if(disposed||flat)return false;
    const raw=clamp((topInset()-rect.top)/travelSpan());target=raw*Math.max(0,entries.length-1);
    const alpha=still?1:1-Math.exp(-MOTION.damping*dt);cursor=mix(cursor,target,alpha);
    if(!['entering','restoring'].includes(director.state))focus={x:mix(focus.x,0,alpha),z:mix(focus.z,0,alpha),dim:mix(focus.dim,1,alpha)};
    const z=origin+depth()-cursor*distance;
    camera.position.set(baseX+Math.sin(cursor*Math.PI)*35+focus.x,Math.sin(cursor*1.7)*8,z+focus.z);
    camera.lookAt(baseX+focus.x*.9,0,z+focus.z-depth());
    let candidate=clamp(Math.round(cursor),0,entries.length-1),bestScore=-1;
    const entrance=ease(clamp((height-rect.top)/(height*.7)));
    const focal=stage.clientHeight/(2*Math.tan(THREE.MathUtils.degToRad(camera.fov/2)));
    objects.forEach((object,index)=>{
      const relative=object.position.z-camera.position.z;
      const d=-relative;
      const fit=Math.min(1,(stage.clientHeight-175)/Math.max(1,object.userData.height||450));
      object.scale.setScalar(fit);
      const center=stage.clientWidth/2+(object.position.x-camera.position.x)*focal/Math.max(1,d);
      const half=(mobile()?370:390)*fit*focal/Math.max(1,d)/2;
      const centerY=stage.clientHeight/2-(object.position.y-camera.position.y)*focal/Math.max(1,d);
      const halfHeight=(object.userData.height||450)*fit*focal/Math.max(1,d)/2;
      const margin=Math.min(center-half,stage.clientWidth-center-half,centerY-halfHeight-20,stage.clientHeight-centerY-halfHeight-64);
      const near=range(margin,0,20),far=1-range(d,MOTION.threshold.readable,MOTION.threshold.near);
      const contextOpacity=index===active?1:Math.max(.52,focus.dim);
      const opacity=near*far*entrance*contextOpacity;
      const score=opacity/(1+Math.abs(d-depth())/depth());
      if(opacity>.3&&score>bestScore){bestScore=score;candidate=index;}
      object.userData.opacity=opacity;
      object.visible=d>100&&d<MOTION.threshold.near&&opacity>.02;
      object.element.style.opacity=opacity;
      object.rotation.y=object.userData.side*-.08*clamp(Math.abs(index-cursor));
    });
    announce(candidate);
    objects.forEach(object=>{const readable=object.userData.opacity>.38;object.element.inert=!readable;object.element.setAttribute('aria-hidden',String(!readable));});
    if(rect.top<=height*.35&&rect.bottom>=height*.65)director.setLocation(label());
    const headerOpacity=1-range(raw,0,.18);heading.style.opacity=headerOpacity;heading.style.visibility=headerOpacity<.01?'hidden':'visible';
    host.querySelector('.spatial-hud > span').style.opacity=1-range(raw,0,.08);
    webgl?.render(world,camera);css.render(html,camera);
    host.dataset.scrollProgress=raw.toFixed(4);host.dataset.cameraZ=camera.position.z.toFixed(1);
    const settling=!['entering','restoring'].includes(director.state)&&(Math.abs(focus.x)+Math.abs(focus.z)+Math.abs(1-focus.dim)*100>.05);
    return Math.abs(cursor-target)>.0005||settling||measurePending>0;
  }});
  addEventListener('portfolio:motion',()=>{director.cancel();setFlat(wantedFlat||director.static);});
  const restore=()=>{
    if(director.state==='restoring')return;
    const id=decodeURIComponent(location.hash.split('/')[1]||'');
    if(directory?.id===id)return;
    const index=roots.findIndex(item=>item.id===id);
    if(index>=0){if(directory){entries=roots;directory=null;origin=baseX=0;rebuild();}enter(roots[index],index,false,true);}
    else if(directory)toRoot(false);
  };
  if(['home','proyectos'].includes(type)){addEventListener('popstate',restore);addEventListener('hashchange',restore);}
  setupRenderer();if(!available)flat=true;
  if(type==='proyectos'){
    const sourceList=document.getElementById('materias');
    if(sourceList){sourceList.hidden=true;sourceList.removeAttribute('id');}
    flatList.id='materias';
  }
  host.querySelector('.spatial-message').hidden=true;host.classList.add('is-mounted');rebuild();
  if(type==='proyectos'&&location.hash==='#materias')flatList.scrollIntoView({behavior:'instant',block:'start'});
    if(location.hash.startsWith('#archivo/'))restore();
  const ro=new ResizeObserver(resize);ro.observe(stage);
  addEventListener('pagehide',event=>{if(event.persisted)return;disposed=true;pending?.abort();release();ro.disconnect();architecture.traverse(object=>object.geometry?.dispose());[line,violet,cyan].forEach(material=>material.dispose());grid.material.dispose();webgl?.dispose();},{once:true});
}
