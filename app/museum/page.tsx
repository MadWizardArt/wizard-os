"use client";
import {useState} from "react";
import {MUSE_BY_ID} from "../../lib/museum-directory";
import {EXHIBITS,MUSE_LENSES} from "../../lib/museum-exhibits";
import type {MuseId} from "../../lib/museum";
import styles from "./museum.module.css";
import polish from "./MuseumPolish.module.css";
import transitions from "./MuseumTransitions.module.css";
import exhibits from "./Exhibits.module.css";
import CouncilChamber from "./CouncilChamber";
import MuseProfile from "./MuseProfile";
import Salon from "./Salon";
import Cabinet from "./Cabinet";
import DreamingGallery from "./DreamingGallery";
import Retrospective from "./Retrospective";
import Observatory from "./Observatory";
import GrottoGate from "./GrottoGate";
type Mode="hall"|"council"|typeof EXHIBITS[number]["id"];

export default function MuseumPage(){
 const [mode,setMode]=useState<Mode>("hall");
 const [profile,setProfile]=useState<MuseId|null>(null);
 const [consultMuse,setConsultMuse]=useState<MuseId|undefined>();
 const openCouncil=(id?:MuseId)=>{setProfile(null);setConsultMuse(id);setMode("council");};
 const change=(next:Mode)=>{setProfile(null);setMode(next);};
 return <main className={`${styles.page} ${transitions.page}`} data-palette="novy">
   <div className={styles.atmosphere}/>
   <section className={`${styles.shell} ${polish.shell}`}>
    <header className={`${styles.topbar} ${polish.topbar}`}>
      <a className={styles.backLink} href="/">← Wizard OS</a>
      <div className={`${styles.titleBlock} ${polish.titleBlock}`}><p className={styles.kicker}>NINE MUSES · ONE SHARED WORLD</p><h1>The Museum</h1><p>A sanctuary for imagination, discovery and your artistic legacy.</p></div>
      <div className={polish.gatewayCluster}><GrottoGate/></div>
    </header>
    <nav className={`${styles.museumNav} ${polish.museumNav} ${exhibits.exhibitNav}`} aria-label="Museum exhibits">
      <button className={mode==="hall"?styles.navActive:""} aria-pressed={mode==="hall"} onClick={()=>change("hall")}>Council Chamber</button>
      {EXHIBITS.map(e=><button key={e.id} className={mode===e.id?styles.navActive:""} aria-pressed={mode===e.id} onClick={()=>change(e.id)}>{e.title}</button>)}
      <button className={mode==="council"?styles.navActive:""} aria-pressed={mode==="council"} onClick={()=>openCouncil()}>Convene Council</button>
    </nav>
    <div key={mode} className={`${transitions.view} ${mode==="hall"?transitions.hallView:transitions.councilView}`}>
      {mode==="hall"&&<CouncilChamber onEnter={setProfile} onCouncil={()=>openCouncil()}/>}
      {mode==="dreaming"&&<DreamingGallery/>}
      {mode==="retrospective"&&<Retrospective/>}
      {mode==="cabinet"&&<Cabinet/>}
      {mode==="observatory"&&<Observatory/>}
      {mode==="council"&&<Salon key={consultMuse??"council"} initialMuse={consultMuse}/>}
    </div>
    {profile&&<MuseProfile key={profile} muse={MUSE_BY_ID[profile]} onClose={()=>setProfile(null)} onConsult={()=>openCouncil(profile)} onExplore={()=>change(MUSE_LENSES[profile].exhibit)}/>}
    <footer className={`${styles.footerNote} ${polish.footerNote}`}><span>THE MUSEUM</span><p>Character · Curiosity · Imagination. <a href="/museum/archive">Historical archive</a></p></footer>
   </section>
 </main>;
}
