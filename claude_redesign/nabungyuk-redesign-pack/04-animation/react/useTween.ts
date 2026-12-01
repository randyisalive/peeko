'use client';
import {useEffect,useRef,useState} from 'react';
/** Animates a number toward `target` (ease-out cubic). Use for count-ups: money totals, months, percentages. */
export function useTween(target:number,ms=800){
  const [v,setV]=useState(target);const from=useRef(0);const first=useRef(true);
  useEffect(()=>{
    const reduce=typeof matchMedia!=='undefined'&&matchMedia('(prefers-reduced-motion: reduce)').matches;
    if(reduce){from.current=target;setV(target);return;}
    if(first.current){first.current=false;from.current=0;}
    const a=from.current,t0=performance.now();let raf=0;
    const tick=(t:number)=>{const p=Math.min(1,(t-t0)/ms),e=1-Math.pow(1-p,3),cur=a+(target-a)*e;from.current=cur;setV(cur);if(p<1)raf=requestAnimationFrame(tick);};
    raf=requestAnimationFrame(tick);return()=>cancelAnimationFrame(raf);
  },[target,ms]);
  return v;
}
