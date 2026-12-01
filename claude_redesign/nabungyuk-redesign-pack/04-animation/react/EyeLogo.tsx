'use client';
import {useState} from 'react';
/** Eye-Coin logo. variant "tile" = guava app-icon tile; "mark" = ring + pupil. follow = pupil tracks the cursor over its wrapper. */
export function EyeLogo({size=34,variant='tile',follow=false}:{size?:number;variant?:'tile'|'mark';follow?:boolean}){
  const [o,setO]=useState({x:0,y:0});
  const move=(e:React.MouseEvent<HTMLElement>)=>{const r=e.currentTarget.getBoundingClientRect();
    setO({x:Math.max(-1,Math.min(1,((e.clientX-(r.left+r.width/2))/r.width)*2))*8,y:Math.max(-1,Math.min(1,((e.clientY-(r.top+r.height/2))/r.height)*2))*8});};
  const g={transform:`translate(${o.x}px,${o.y}px)`,transition:'transform .12s ease-out'};
  const svg=variant==='tile'?(
    <svg width={size} height={size} viewBox="0 0 100 100" role="img" aria-label="NabungYuk"><rect width="100" height="100" rx="26" fill="#FF5C7A"/><circle cx="50" cy="50" r="36" fill="#FFF8F0"/><g style={g}><circle className="ny-pupil" cx="57" cy="59" r="15" fill="#1F1B3A"/></g></svg>
  ):(
    <svg width={size} height={size} viewBox="0 0 100 100" role="img" aria-label="NabungYuk"><circle cx="50" cy="50" r="42" fill="#fff" stroke="#1F1B3A" strokeWidth="7"/><g style={g}><circle className="ny-pupil" cx="58" cy="60" r="17" fill="#FF5C7A"/></g></svg>
  );
  return follow?<span onMouseMove={move} style={{display:'inline-block'}}>{svg}</span>:svg;
}
