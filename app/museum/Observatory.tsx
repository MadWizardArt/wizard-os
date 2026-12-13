"use client";
import {useState} from "react";
import {PALETTES} from "../../lib/museum-exhibits";
import CompositionStudy,{type Composition} from "./CompositionStudy";
import {useTreasures} from "./useTreasures";
import styles from "./Wonder.module.css";
import gallery from "./Exhibits.module.css";
const subjects=["A moonlit orchard","A sleeping dragon","An impossible waterfall","A fox beneath the aurora","A garden suspended in the clouds","A figure holding a miniature sun"];
const movements=["Symbolist atmosphere","Art Nouveau ornament","Impressionist light","Japanese woodblock-inspired composition","Renaissance balance","Abstract color fields"];
const moods=["Wonder","Longing","Quiet joy","Mystery","Tenderness","Anticipation"];
const forms:Composition[]=["Orbits","River","Garden"];
const choose=<T,>(a:readonly T[])=>a[Math.floor(Math.random()*a.length)];
export default function Observatory(){
 const {keep,notice}=useTreasures();
 const [palette,setPalette]=useState(0);const [form,setForm]=useState<Composition>("Orbits");const [scale,setScale]=useState(1);const [rotation,setRotation]=useState(0);
 const [subject,setSubject]=useState(subjects[0]);const [movement,setMovement]=useState(movements[0]);const [mood,setMood]=useState(moods[0]);
 const selected=PALETTES[palette];
 return <section className={styles.panel}><p className={styles.kicker}>NOVY · TESSA</p><h2>The Observatory</h2><p>A small laboratory for color and composition. Change the arrangement, not the rules.</p>
 <div className={gallery.canvas}><CompositionStudy colors={selected.colors} form={form} scale={scale} rotation={rotation}/></div>
 <div className={gallery.controls}>
   <label>Palette<select aria-label="Palette" value={palette} onChange={e=>setPalette(Number(e.target.value))}>{PALETTES.map((p,i)=><option key={p.name} value={i}>{p.name}</option>)}</select></label>
   <label>Composition<select aria-label="Composition" value={form} onChange={e=>setForm(e.target.value as Composition)}>{forms.map(x=><option key={x}>{x}</option>)}</select></label>
   <label>Scale · {Math.round(scale*100)}%<input type="range" min=".6" max="1.6" step=".05" value={scale} onChange={e=>setScale(Number(e.target.value))}/></label>
   <label>Rotation · {rotation}°<input type="range" min="-45" max="45" step="1" value={rotation} onChange={e=>setRotation(Number(e.target.value))}/></label>
 </div>
 <div className={styles.swatches}>{selected.colors.map(c=><span key={c} title={c} style={{background:c}}/>)}</div>
 <div className={styles.actions}><button onClick={()=>keep(selected.name+" · "+form,`Palette: ${selected.colors.join(", ")} · scale ${Math.round(scale*100)}% · rotation ${rotation}°`)}>Keep color study</button><button onClick={()=>{setScale(1);setRotation(0);}}>Reset composition</button></div>
 <article className={styles.tile}><h3>The Alchemist’s Table</h3><div className={gallery.controls}><label>Subject<select aria-label="Subject" value={subject} onChange={e=>setSubject(e.target.value)}>{subjects.map(x=><option key={x}>{x}</option>)}</select></label><label>Movement<select aria-label="Movement" value={movement} onChange={e=>setMovement(e.target.value)}>{movements.map(x=><option key={x}>{x}</option>)}</select></label><label>Mood<select aria-label="Mood" value={mood} onChange={e=>setMood(e.target.value)}>{moods.map(x=><option key={x}>{x}</option>)}</select></label></div>
 <p>{subject} · {movement} · {mood}</p><div className={styles.actions}><button onClick={()=>{setSubject(choose(subjects));setMovement(choose(movements));setMood(choose(moods));setPalette(Math.floor(Math.random()*PALETTES.length));setForm(choose(forms));}}>Transmute</button><button onClick={()=>keep(subject,[movement,mood,selected.colors.join(", ")].join(" · "))}>Keep this combination</button></div></article>
 {notice&&<p role="status">{notice}</p>}
 </section>;
}
