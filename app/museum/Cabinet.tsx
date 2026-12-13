"use client";
import {useState} from "react";
import {useTreasures} from "./useTreasures";
import styles from "./Wonder.module.css";
const curiosities=[
 ["Phoenix","☉","A mythic bird associated with renewal. Explore a fire that gives life rather than consumes."],
 ["Griffin","✦","A creature combining an eagle and a lion. Explore the meeting of air and earth."],
 ["Kitsune","❋","A fox figure from Japanese folklore. Explore a playful transformation at twilight."],
 ["Unicorn","◇","A legendary horned creature. Explore an elusive presence in a quiet forest."],
 ["Selkie","☽","A seal-being of North Atlantic folklore. Explore a shoreline between two worlds."],
 ["Dragon","△","A creature with many cultural interpretations. Imagine a guardian of a hidden spring."],
 ["The Golden Spiral","◉","A spiraling rhythm can guide the eye without making the composition perfectly symmetrical. Try a sweeping arc."],
 ["Negative space","◇","The space around the subject can tell its own story. Design the emptiness before adding the subject."],
 ["Threshold","☽","An artistic motif: the passage from one world into another. Explore a door, river, window or change of season."],
] as const;
export default function Cabinet(){
 const [view,setView]=useState("Curiosities");
 const {saved,notice,keep,remove}=useTreasures();
 return <section className={styles.panel}><h2>Cabinet of Curiosities</h2><p>Symbols, mythology, creative invitations, and the things you decide are worth keeping.</p>
 <div className={styles.roster}>{["Curiosities","Treasures"].map(v=><button key={v} aria-pressed={view===v} onClick={()=>setView(v)}>{v}</button>)}</div>
 {view==="Curiosities"&&<div className={styles.cards}>{curiosities.map(c=><article className={styles.tile} key={c[0]}><div className={styles.symbol}>{c[1]}</div><h3>{c[0]}</h3><p>{c[2]}</p><button onClick={()=>keep(c[0],c[2])}>Collect</button></article>)}</div>}
 {view==="Treasures"&&<><p>All saved ideas and curiosities, including your previous Cabinet treasures. Saved in this browser.</p><div className={styles.cards}>{saved.map(s=><article className={styles.tile} key={s.title+s.text}><h3>{s.title}</h3><p className={styles.transcript}>{s.text}</p><button onClick={()=>remove(s.title,s.text)}>Remove from collection</button></article>)}</div>{!saved.length&&<p>No treasures yet.</p>}</>}
 {notice&&<p role="status">{notice}</p>}
 </section>;
}
