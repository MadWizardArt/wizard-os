import {useId} from "react";
export type Composition="Orbits"|"River"|"Garden";
export default function CompositionStudy({colors,form="Orbits",scale=1,rotation=0}:{colors:readonly string[];form?:Composition;scale?:number;rotation?:number}){
 const id=useId().replace(/:/g,"");
 const [a,b,c,d,e]=colors;
 return <svg viewBox="0 0 600 340" role="img" aria-label={`${form} color composition study`} xmlns="http://www.w3.org/2000/svg">
   <defs><clipPath id={id}><rect width="600" height="340"/></clipPath></defs>
   <rect width="600" height="340" fill={a}/>
   <g clipPath={`url(#${id})`} transform={`translate(300 170) rotate(${rotation}) scale(${scale}) translate(-300 -170)`}>
   {form==="Orbits"?<>
     <circle cx="310" cy="164" r="140" fill={b}/><circle cx="310" cy="164" r="102" fill="none" stroke={d} strokeWidth="1.5"/>
     <ellipse cx="310" cy="164" rx="236" ry="77" fill="none" stroke={c} strokeWidth="30" transform="rotate(-28 310 164)"/>
     <circle cx="354" cy="125" r="65" fill={e}/><circle cx="185" cy="223" r="34" fill={d}/><circle cx="453" cy="234" r="11" fill={e}/>
   </>:form==="River"?<>
     <path d="M-160 90 Q110 290 320 110 T760 100 V340 H-160Z" fill={b}/>
     <path d="M-100 125 Q120 340 325 145 T730 140" stroke={c} strokeWidth="58" fill="none"/>
     <path d="M-100 125 Q120 340 325 145 T730 140" stroke={d} strokeWidth="11" fill="none"/>
     <circle cx="458" cy="70" r="46" fill={e}/>
   </>:<>
     {Array.from({length:7},(_,i)=><g key={i} transform={`translate(${80+i*72} ${235-(i%3)*25}) rotate(${i%2?24:-22})`}>
       <path d="M0 110 Q-20 20 0 -100" stroke={d} strokeWidth="3" fill="none"/>
       <ellipse cy="-48" rx="40" ry="76" fill={i%2?c:b}/>
       <circle cy="-90" r={i%2?20:30} fill={i===3?e:d}/>
     </g>)}<circle cx="460" cy="52" r="34" fill={e}/>
   </>}
   </g>
 </svg>;
}
