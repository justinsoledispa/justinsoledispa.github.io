import { MOTION, clamp, mix, ease } from './motion-config.js?v=202612213';
export { MOTION, clamp, mix, ease };
const preference=matchMedia('(prefers-reduced-motion: reduce)');
export const motion={reduced:preference.matches};
const scenes=new Set(), listeners=new Set();
let frame=0,last=0,lastY=scrollY,revision=0,task=null;
let state='reading', locationText='Inicio';
const reduced=()=>motion.reduced;
function emit() {
  document.documentElement.dataset.navigationState=state;
  listeners.forEach(fn=>fn({state,location:locationText,motion}));
}
function tick(time) {
  frame=0;if(document.hidden)return;
  const dt=Math.min((time-last)/1000||1/60,.05);last=time;
  const y=scrollY,delta=y-lastY;lastY=y;
  const viewport={width:document.documentElement.clientWidth,height:innerHeight,y,delta,dt,time,static:reduced(),state};
  const measurements=[...scenes].map(scene=>{const rect=scene.element.getBoundingClientRect();scene.measure?.();return {scene,rect};});
  let again=false;
  if(task) {
    const current=task,p=reduced()?1:clamp((time-current.start)/(current.duration*1000));
    current.update(ease(p));again=p<1;
    if(p===1&&task===current){task=null;state=current.finishState;emit();current.resolve(true);}
  }
  for(const {scene,rect} of measurements) {
    const visible=rect.bottom>-120&&rect.top<innerHeight+120;
    scene.visibility?.(visible);
    if(visible||scene.always)again=!!scene.update({...viewport,rect})||again;
  }
  if(again)wake();
}
function wake(){if(!frame&&!document.hidden)frame=requestAnimationFrame(tick);}
function cancel(){revision++;if(task){const old=task;task=null;old.resolve(false);}state='reading';emit();wake();}
export const director={
  add(scene){scenes.add(scene);wake();return()=>scenes.delete(scene);},
  subscribe(fn){listeners.add(fn);fn({state,location:locationText,motion});return()=>listeners.delete(fn);},
  wake,cancel,
  get state(){return state;},get revision(){return revision;},get static(){return reduced();},
  setLocation(value){if(locationText!==value){locationText=value;emit();}},
  begin(value){cancel();state=value;emit();return revision;},valid(token){return token===revision;},
  transition(value,update,duration=MOTION.duration.travel,finishState='reading'){
    cancel();state=value;emit();
    return new Promise(resolve=>{task={update,duration,resolve,start:performance.now(),finishState};wake();});
  },
  scrollTo(y){const from=scrollY;return this.transition('traversing',p=>scrollTo({top:mix(from,y,p),behavior:'instant'}));},
};
function changed(){
  document.documentElement.classList.toggle('motion-static',reduced());
  cancel();window.dispatchEvent(new CustomEvent('portfolio:motion',{detail:motion}));emit();wake();
}
preference.addEventListener('change',()=>{motion.reduced=preference.matches;changed();});
addEventListener('scroll',wake,{passive:true});
for(const event of ['wheel','touchstart'])addEventListener(event,()=>{if(task||state==='loading')cancel();},{passive:true});
addEventListener('keydown',e=>{if(['PageDown','PageUp','Home','End','ArrowDown','ArrowUp','Escape'].includes(e.key)&&task)cancel();});
addEventListener('resize',()=>{cancel();document.documentElement.style.setProperty('--viewport-width',document.documentElement.clientWidth+'px');scenes.forEach(scene=>scene.resize?.());wake();});
document.addEventListener('visibilitychange',()=>{if(document.hidden){cancelAnimationFrame(frame);frame=0;}else{last=performance.now();wake();}});
document.addEventListener('click',e=>{if(e.target.closest('a[href]'))cancel();},true);
addEventListener('pageshow',()=>{lastY=scrollY;wake();});
addEventListener('popstate',()=>cancel());
addEventListener('pagehide',()=>cancel());
document.documentElement.style.setProperty('--viewport-width',document.documentElement.clientWidth+'px');
document.documentElement.style.setProperty('--motion-ease',MOTION.ease);
for(const [name,seconds] of Object.entries(MOTION.duration))document.documentElement.style.setProperty('--motion-'+name,seconds+'s');
document.documentElement.style.setProperty('--motion-enter-scale',MOTION.scale.enter);
document.documentElement.style.setProperty('--motion-stagger',MOTION.stagger+'s');
document.documentElement.classList.add('motion-ready');changed();

export function mountEditorial(){
  document.querySelectorAll('main > section:not(.spatial-section):not(.root-directories)').forEach(element=>{
    const heading=element.querySelector('.encabezado-seccion');if(!heading)return;
    director.add({element,update({rect,height,static:still}){
      const p=still?1:ease(clamp((height-rect.top)/(height*.3)));
      if(element.id&&rect.top<height*.35&&rect.bottom>height*.4)director.setLocation('~/justin/'+element.id+'/');
      heading.style.transform=`translateY(${(1-p)*MOTION.distance.reveal}px)`;heading.style.opacity=mix(.5,1,p);return false;
    }});
  });
  if(matchMedia('(hover:hover) and (pointer:fine)').matches){
    const cursor=document.createElement('div');cursor.className='custom-cursor is-hidden';cursor.setAttribute('aria-hidden','true');document.body.append(cursor);
    let x=0,y=0,tx=0,ty=0,visible=false;
    addEventListener('pointermove',e=>{tx=e.clientX;ty=e.clientY;visible=true;cursor.classList.remove('is-hidden');cursor.classList.toggle('is-hovering',!!e.target.closest('a,button,summary,input,select'));wake();},{passive:true});
    document.addEventListener('mouseleave',()=>{visible=false;cursor.classList.add('is-hidden');});
    director.add({element:document.body,always:true,update({dt,static:still}){
      cursor.hidden=still;if(!visible||still)return false;
      const a=1-Math.exp(-MOTION.damping*dt);x=mix(x,tx,a);y=mix(y,ty,a);
      cursor.style.transform=`translate3d(${x}px,${y}px,0) translate(-50%,-50%)`;return Math.abs(x-tx)+Math.abs(y-ty)>.3;
    }});
  }
}
