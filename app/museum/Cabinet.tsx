"use client";
import { useEffect, useState } from "react";
import { MUSE_DIRECTORY } from "../../lib/museum-directory";
import type { SalesData } from "../../lib/campaign-types";
import styles from "./Wonder.module.css";

const arcana = [
  ["The Luminous Unknown","✧","Transformation","Paint something losing its physical form but gaining symbolic meaning.","#192840,#53547c,#9391b3,#c5a768,#f2eadb"],
  ["The Sleeping Orchard","❋","Renewal","Imagine a garden remembering a season that has not yet arrived.","#203829,#52755b,#bcc58e,#d6ac89,#f9e8ca"],
  ["The Silent Tide","☽","Stillness","Make a composition in which the empty space is more important than its subject.","#142b40,#426c83,#8db6bc,#d6d8ce,#ece8d2"],
  ["The Golden Threshold","☉","Courage","Paint a doorway between the familiar and the impossible.","#4b222a,#9a4333,#cf8853,#e5bc70,#f4e5c8"],
  ["The Celestial Thread","◇","Connection","Let a single line connect two seemingly unrelated subjects.","#27223d,#58496f,#9882a2,#d9bcc7,#f1e1d3"],
  ["The Wild Mirror","✺","Play","Make the reflection more real than the object that casts it.","#234b49,#568e76,#b5ba71,#d58f70,#f8e2ca"],
  ["The Ember","△","Patience","Create a small light that becomes the emotional center of an enormous space.","#211c28,#59415b,#b05f55,#e39963,#f3d9ab"],
] as const;
const subjects = ["A moonlit orchard","A sleeping dragon","An impossible waterfall","A fox beneath the aurora","A garden suspended in the clouds","A girl holding a miniature sun"];
const movements = ["Symbolist atmosphere","Art Nouveau ornament","Impressionist light","Japanese woodblock-inspired composition","Renaissance balance","Abstract color fields"];
const moods = ["Wonder","Longing","Quiet joy","Mystery","Tenderness","Anticipation"];
const bestiary = [
  ["Phoenix","☉","A mythic bird associated with renewal. Explore a fire that gives life rather than consumes."],
  ["Griffin","✦","A creature combining an eagle and a lion. Explore the meeting of air and earth."],
  ["Kitsune","❋","A fox figure from Japanese folklore. Explore a playful transformation at twilight."],
  ["Unicorn","◇","A legendary horned creature. Explore an elusive presence in a quiet forest."],
  ["Selkie","☽","A seal-being of North Atlantic folklore. Explore a shoreline between two worlds."],
  ["Dragon","△","A creature with many cultural interpretations. Imagine a guardian of a hidden spring."],
] as const;
const choose = <T,>(a: readonly T[]) => a[Math.floor(Math.random()*a.length)];
type Saved = {title:string; text:string};
export default function Cabinet(){
  const [view,setView]=useState("Daily Arcana");
  const [day,setDay]=useState(0);
  const [saved,setSaved]=useState<Saved[]>([]);
  const [notice,setNotice]=useState("");
  const [experiment,setExperiment]=useState({subject:subjects[0],movement:movements[0],mood:moods[0],palette:arcana[0][4] as string});
  const [paintings,setPaintings]=useState<SalesData["paintings"]|null>(null);
  const [loading,setLoading]=useState(false);
  useEffect(()=>{
    const now=new Date(); setDay(Math.floor(Date.UTC(now.getFullYear(),now.getMonth(),now.getDate())/86400000));
    try { const data=JSON.parse(localStorage.getItem("wizard-os-cabinet")||"[]");if(Array.isArray(data))setSaved(data); }catch{}
  },[]);
  const card=arcana[day%arcana.length];
  const muse=MUSE_DIRECTORY[day%MUSE_DIRECTORY.length];
  function keep(title:string,text:string){
    if(saved.some(s=>s.title===title&&s.text===text)){setNotice("Already in your cabinet.");return;}
    const next=[{title,text},...saved].slice(0,100);
    try{localStorage.setItem("wizard-os-cabinet",JSON.stringify(next));setSaved(next);setNotice("Kept in your cabinet on this browser.");}catch{setNotice("Local storage unavailable.");}
  }
  async function loadPalace(){
    setLoading(true);setNotice("");
    try{const r=await fetch("/api/campaigns",{cache:"no-store"});if(!r.ok)throw Error("Artwork records unavailable.");const d:SalesData=await r.json();setPaintings(d.paintings.filter(p=>p.availability!=="Not ready"));}
    catch(e){setNotice(e instanceof Error?e.message:"Artwork records unavailable.");}finally{setLoading(false);}
  }
  const swatches=(palette:string)=><div className={styles.swatches}>{palette.split(",").map(c=><span key={c} title={c} style={{background:c}}/>)}</div>;
  return <section className={styles.panel}>
    <p className={styles.kicker}>THE CABINET OF WONDERS</p><h2>A place to be curious</h2>
    <div className={styles.roster}>{["Daily Arcana","Alchemist’s Table","Bestiary","Memory Palace","Treasures"].map(v=><button aria-pressed={view===v} key={v} onClick={()=>{setView(v);setNotice("");if(v==="Memory Palace"&&!paintings&&!loading)void loadPalace();}}>{v}</button>)}</div>
    {view==="Daily Arcana"&&<article className={styles.tile}><p className={styles.kicker}>{muse.name} · Daily invitation</p><div className={styles.symbol}>{card[1]}</div><h2>{card[0]}</h2><p>{card[2]} · {card[3]}</p>{swatches(card[4])}<button onClick={()=>keep(card[0],card[2]+" · "+card[3]+" · "+card[4])}>Keep this card</button></article>}
    {view==="Alchemist’s Table"&&<article className={styles.tile}><h3>Mix the unexpected</h3>
      {(["subject","movement","mood"] as const).map((key,i)=><label key={key}>{key}<select value={experiment[key]} onChange={e=>setExperiment(x=>({...x,[key]:e.target.value}))}>{[subjects,movements,moods][i].map(x=><option key={x}>{x}</option>)}</select></label>)}
      {swatches(experiment.palette)}<p>{experiment.subject} · {experiment.movement} · {experiment.mood}</p>
      <div className={styles.actions}><button onClick={()=>setExperiment({subject:choose(subjects),movement:choose(movements),mood:choose(moods),palette:choose(arcana)[4]})}>Transmute</button><button onClick={()=>keep(experiment.subject,[experiment.movement,experiment.mood,experiment.palette].join(" · "))}>Keep this combination</button></div></article>}
    {view==="Bestiary"&&<div className={styles.cards}>{bestiary.map(b=><article key={b[0]} className={styles.tile}><div className={styles.symbol}>{b[1]}</div><h3>{b[0]}</h3><p>{b[2]}</p><button onClick={()=>keep(b[0],b[2])}>Collect</button></article>)}</div>}
    {view==="Memory Palace"&&<><p>A gallery of completed work, drawn from your existing artwork records.</p><button disabled={loading} onClick={loadPalace}>{loading?"Reading records…":"Refresh gallery"}</button>{paintings&&<><p>{paintings.length} completed records · {paintings.filter(p=>p.availability==="Sold").length} sold</p><div className={styles.cards}>{paintings.map(p=><article className={styles.tile} key={p.projectId}>{p.thumbnail?<img loading="lazy" alt={p.project.title} src={`/api/artwork/image/${encodeURIComponent(p.projectId)}`}/>:<div className={styles.symbol}>✦</div>}<h3>{p.project.title}</h3><p>{p.medium||"Artwork"} · {p.availability}</p></article>)}</div></>}</>}
    {view==="Treasures"&&<><p>Collected discoveries · stored in this browser.</p><div className={styles.cards}>{saved.map(s=><article className={styles.tile} key={s.title+s.text}><h3>{s.title}</h3><p>{s.text}</p><button onClick={()=>{const next=saved.filter(x=>x!==s);try{localStorage.setItem("wizard-os-cabinet",JSON.stringify(next));setSaved(next);}catch{setNotice("Could not update collection.");}}}>Remove from collection</button></article>)}</div>{!saved.length&&<p>No treasures yet. Keep something that inspires you.</p>}</>}
    {notice&&<p role="status">{notice}</p>}
  </section>;
}
