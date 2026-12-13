"use client";
import {useEffect,useState} from "react";
import {DREAMS,PALETTES,dreamSelection} from "../../lib/museum-exhibits";
import {useTreasures} from "./useTreasures";
import CompositionStudy,{type Composition} from "./CompositionStudy";
import styles from "./Wonder.module.css";
import gallery from "./Exhibits.module.css";

export default function DreamingGallery(){
 const [day,setDay]=useState(0);const [offset,setOffset]=useState(0);
 const {keep,notice}=useTreasures();const [copyNotice,setCopyNotice]=useState("");
 useEffect(()=>{const d=new Date();setDay(Math.floor(Date.UTC(d.getFullYear(),d.getMonth(),d.getDate())/86400000));},[]);
 const dreams=dreamSelection(day,offset);
 return <section className={styles.panel}><p className={styles.kicker}>AURELIA · LYRA · THALIA</p><h2>The Dreaming Gallery</h2><p>Paintings that do not yet exist. Three invitations, with color studies and composition notes. Keep a promising idea in your Cabinet.</p>
  <div className={gallery.exhibitGrid}>{dreams.map((dream,i)=>{const [title,subject,composition,paletteIndex]=dream;const palette=PALETTES[paletteIndex];const text=`Subject: ${subject}\nComposition: ${composition}\nPalette: ${palette.name} · ${palette.colors.join(", ")}`;return <article key={title} className={gallery.dream}>
   <div className={gallery.dreamMark}><CompositionStudy colors={palette.colors} form={(["Orbits","River","Garden"] as Composition[])[(DREAMS.indexOf(dream)+i)%3]}/></div>
   <h3>{title}</h3><p>{subject}</p><p>{composition}</p>
   <div className={styles.swatches}>{palette.colors.map(c=><span key={c} title={c} style={{background:c}}/>)}</div>
   <div className={styles.actions}><button onClick={()=>{setCopyNotice("");keep(title,text);}}>Keep concept</button><button onClick={async()=>{try{await navigator.clipboard.writeText(title+"\n"+text);setCopyNotice("Painting brief copied.");}catch{setCopyNotice("Clipboard unavailable; you can select the brief.");}}}>Copy brief</button></div>
  </article>})}</div>
  <div className={styles.actions}><button onClick={()=>{setOffset(x=>(x+1)%Math.ceil(DREAMS.length/3));setCopyNotice("");}}>Reveal three more</button></div>
  <p className={styles.kicker}>CURATED CONCEPTS · COLOR STUDIES, NOT GENERATED PAINTINGS</p>
  {(notice||copyNotice)&&<p role="status">{copyNotice||notice}</p>}
 </section>;
}
