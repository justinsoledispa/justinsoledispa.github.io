import { director, clamp, mix } from './motion.js?v=202612213';
import { range, ease } from './motion-config.js?v=202612213';

/** Isometric SVG plate stack; the same vector remains readable without JavaScript. */
export async function mountCore(host) {
  const response=await fetch(new URL('../img/formation-map.svg',import.meta.url));
  if(!response.ok)throw new Error('No se pudo cargar el diagrama de formación.');
  const svg=new DOMParser().parseFromString(await response.text(),'image/svg+xml').documentElement;
  if(svg.nodeName!=='svg')throw new Error('SVG inválido.');
  host.querySelector('.formation-art').replaceChildren(svg);
  const fullViewBox=svg.getAttribute('viewBox');
  const fitViewBox=()=>svg.setAttribute('viewBox',innerWidth<=760?'90 130 900 450':fullViewBox);
  fitViewBox();addEventListener('resize',fitViewBox,{passive:true});
  const sequence=host.closest('.home-sequence'),hero=sequence.querySelector('.home-hero');
  const groups=[...svg.querySelectorAll('[data-layer]')].sort((a,b)=>Number(a.dataset.layer)-Number(b.dataset.layer)),labels=[...svg.querySelectorAll('[data-label]')].sort((a,b)=>Number(a.dataset.label)-Number(b.dataset.label));
  const connectors=[...svg.querySelectorAll('[data-connection]')],cover=svg.querySelector('[data-cover]');
  const continuation=svg.querySelector('.continuation-trace');
  // The compact stack keeps a visible board edge; scroll opens the plates along the projected axis.
  const offsets=[[-54,-126],[-27,-63],[0,0],[27,63],[54,126]],layerNames=['Datos','Backend','Frontend','Infraestructura','Distribución'];
  let previous=-1;
  director.add({element:sequence,resize:fitViewBox,update({rect,height,static:still}){
    const stickyTop=parseFloat(getComputedStyle(hero).top)||0;
    const scrollSpan=Math.max(1,rect.height-hero.offsetHeight);
    const p=still?.68:clamp((stickyTop-rect.top)/scrollSpan);
    if(Math.abs(p-previous)<.0001)return false;previous=p;
    const split=ease(range(p,.035,.57)),exit=still?0:ease(range(p,.70,.94));
    groups.forEach((group,i)=>{
      const [x,y]=offsets[i],assembled=(i-2)*34;
      group.setAttribute('transform',`translate(${x*split} ${assembled+y*split})`);
      group.style.opacity=mix(i===0?1:.42,1,split)*(1-exit*.65);
      labels[i].style.opacity=range(p,.2+i*.055,.38+i*.055)*(1-exit);
    });
    connectors.forEach((line,i)=>{
      const [ax,ay]=offsets[i],[bx,by]=offsets[i+1],baseA=(i-2)*8,baseB=(i-1)*8;
      const x1=190+ax*split,y1=350+baseA+ay*split,x2=190+bx*split,y2=350+baseB+by*split,route=112-i*12;
      const q=range(p,.16+i*.045,.50+i*.045);
      line.setAttribute('d',`M${x1} ${y1}H${route}V${y2}H${x2}`);
      line.style.strokeDashoffset=1-q;line.style.opacity=q*(1-exit*.4);
    });
    if(continuation){
      const q=range(p,.43,.68),x=470+offsets[4][0]*split,y=562+68+offsets[4][1]*split;
      continuation.setAttribute('d',`M${x} ${y}V820`);
      continuation.style.strokeDashoffset=1-q;continuation.style.opacity=q*(1-exit*.4);
    }
    svg.querySelectorAll('.signal-trace').forEach((line,i)=>line.style.strokeDashoffset=String(-p*(8+i%3)));
    cover.style.opacity=1-range(p,.04,.25);
    hero.style.setProperty('--formation-split',split);
    hero.style.setProperty('--formation-text',range(p,.15,.48));
    const textFade=innerWidth<=560?range(p,.12,.36):exit;
    hero.querySelector('.hero-contenido').style.visibility=textFade>.99?'hidden':'visible';
    hero.style.setProperty('--formation-exit',exit);
    sequence.style.setProperty('--trace-extension',range(p,.55,1));
    host.dataset.progress=p.toFixed(3);
    const label=layerNames[Math.min(4,Math.floor(split*5))];
    host.querySelectorAll('[data-layer-name]').forEach(item=>{
      if(item.dataset.layerName===label)item.setAttribute('aria-current','step');
      else item.removeAttribute('aria-current');
    });
    if(rect.top<=height*.3&&rect.bottom>=height*.6)director.setLocation(exit>.3?'~/justin/ → proyectos/':`~/justin/ · ${label}`);
    return false;
  }});
  host.classList.add('is-ready');
  const context=document.querySelector('.home-context');
  if(context)director.add({element:context,update({rect,height,static:still}){
    const progress=still?1:ease(range((height-rect.top)/(height*.58),0,1));
    context.style.setProperty('--context-progress',progress);
    context.querySelectorAll('.resumen-item').forEach((item,index)=>item.style.setProperty('--metric-reveal',still?1:ease(range(progress,.08+index*.09,.42+index*.09))));
    return false;
  }});
}
