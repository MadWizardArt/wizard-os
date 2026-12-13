"use client";
import {useState} from "react";
import DreamingGallery from "./DreamingGallery";
import Cabinet from "./Cabinet";
import Observatory from "./Observatory";
import styles from "./Exhibits.module.css";
export type DiscoveryTool="dreaming"|"cabinet"|"observatory";
export default function Discovery({initialTool="dreaming"}:{initialTool?:DiscoveryTool}){
 const [tool,setTool]=useState<DiscoveryTool>(initialTool);
 return <section aria-label="Discovery" className={styles.discoveryBody}>
  <nav className={styles.discoveryNav} aria-label="Creative exploration">
   {([["dreaming","Painting ideas"],["observatory","Color & composition"],["cabinet","Curiosities & saved ideas"]] as const).map(([id,label])=><button key={id} aria-pressed={tool===id} onClick={()=>setTool(id)}>{label}</button>)}
  </nav>
  {tool==="dreaming"?<DreamingGallery/>:tool==="observatory"?<Observatory/>:<Cabinet/>}
 </section>;
}
