'use client';
import {useCallback,useState} from 'react';
const COLS=['#FF5C7A','#6FE3C1','#FFB4C2','#1F1B3A','#8E88B8'];
type P={id:number;x:number;y:number;dx:number;dy:number;c:string};
/** const {burst,layer}=useBurst(); <button onClick={e=>{burst(e);...}}/> ... render {layer} once near the root. Needs animations.css (.ny-burst). */
export function useBurst(){
  const [ps,setPs]=useState<P[]>([]);
  const burst=useCallback((e:{clientX:number;clientY:number;currentTarget?:EventTarget})=>{
    if(typeof matchMedia!=='undefined'&&matchMedia('(prefers-reduced-motion: reduce)').matches)return;
    let x=e.clientX,y=e.clientY;
    if(!x&&!y&&e.currentTarget instanceof HTMLElement){const r=e.currentTarget.getBoundingClientRect();x=r.left+r.width/2;y=r.top+r.height/2;}
    const id=Date.now(),n=14;
    const arr=Array.from({length:n},(_,i)=>{const a=Math.PI*2*i/n+Math.random()*.4,d=50+Math.random()*60;return{id:id+i,x,y,dx:Math.cos(a)*d,dy:Math.sin(a)*d,c:COLS[i%5]};});
    setPs(p=>[...p,...arr]);setTimeout(()=>setPs(p=>p.filter(q=>q.id<id||q.id>=id+n)),900);
  },[]);
  const layer=(<>{ps.map(p=><i key={p.id} className="ny-burst" aria-hidden="true" style={{left:p.x,top:p.y,background:p.c,['--dx' as never]:p.dx+'px',['--dy' as never]:p.dy+'px'}}/>)}</>);
  return{burst,layer};
}
