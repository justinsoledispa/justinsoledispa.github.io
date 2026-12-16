/* Shared vocabulary for SVG, camera, DOM and navigation. Seconds / CSS pixels. */
export const MOTION = Object.freeze({
  duration: { feedback: .18, reveal: .48, travel: .68, restore: .56 },
  ease: 'cubic-bezier(.22,.72,.2,1)', damping: 12, stagger: .075,
  distance: { reveal: 24, station: 620, approach: 210, scrollPerFile: 620 },
  opacity: { distant: 0, near: 1 }, scale: { enter: .96, rest: 1 },
  threshold: { near: 2400, readable: 1600, behind: 430 },
});
export const clamp = (v,min=0,max=1) => Math.min(max,Math.max(min,v));
export const mix = (a,b,p) => a+(b-a)*p;
export const range = (p,a,b) => clamp((p-a)/(b-a));
export const ease = p => p*p*(3-2*p);
