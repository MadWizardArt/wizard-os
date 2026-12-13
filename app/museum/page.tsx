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
import Identity from "./Identity";
import Discovery,{type DiscoveryTool} from "./Discovery";
import Retrospective from "./Retrospective";
import GrottoGate from "./GrottoGate";
type Mode="hall"|"council"|typeof EXHIBITS[number]["id"];

export default function MuseumPage(){
 const [mode,setMode]=useState<Mode>("hall");
 const [discoveryTool,setDiscoveryTool]=useState<DiscoveryTool>("dreaming");
 const [profile,setProfile]=useState<MuseId|null>(null);
 const [consultMuse,setConsultMuse]=useState<MuseId|undefined>();
 const openCouncil=(id?:MuseId)=>{setProfile(null);setConsultMuse(id);setMode("council");};
 const change=(next:Mode)=>{setProfile(null);setMode(next);};
 return <main className={`${styles.page} ${transitions.page}`} data-palette="novy">
   <div className={styles.atmosphere}/>
   <section className={`${styles.shell} ${polish.shell}`}>
    <header className={`${styles.topbar} ${polish.topbar}`}>
      <a className={styles.backLink} href="/">← Wizard OS</a>
      <div className={`${styles.titleBlock} ${polish.titleBlock}`}><p className={styles.kicker}>MAD WIZARD ART</p><h1>The Museum</h1><p>Identity, discovery and artistic legacy.</p></div>
      <div className={polish.gatewayCluster}><GrottoGate/></div>
    </header>
    <nav className={`${styles.museumNav} ${polish.museumNav} ${exhibits.exhibitNav}`} aria-label="Museum exhibits">
      <button className={mode==="hall"?styles.navActive:""} aria-pressed={mode==="hall"} onClick={()=>change("hall")}>Council Chamber</button>
      {EXHIBITS.map(e=><button key={e.id} className={mode===e.id?styles.navActive:""} aria-pressed={mode===e.id} onClick={()=>change(e.id)}>{e.title}</button>)}

    </nav>
    <div key={mode} className={`${transitions.view} ${mode==="hall"?transitions.hallView:transitions.councilView}`}>
      {mode==="hall"&&<CouncilChamber onEnter={setProfile} onCouncil={()=>openCouncil()}/>}
      {mode==="identity"&&<Identity/>}
      {mode==="retrospective"&&<Retrospective/>}
      {mode==="discovery"&&<Discovery initialTool={discoveryTool}/> }
      {mode==="council"&&<Salon key={consultMuse??"council"} initialMuse={consultMuse}/>}
    </div>
    {profile&&<MuseProfile key={profile} muse={MUSE_BY_ID[profile]} onClose={()=>setProfile(null)} onConsult={()=>openCouncil(profile)} onExplore={()=>{const exhibit=MUSE_LENSES[profile].exhibit;if(exhibit==="retrospective")change(exhibit);else{setDiscoveryTool(exhibit);change("discovery");}}}/>}
    <footer className={`${styles.footerNote} ${polish.footerNote}`}><span>THE MUSEUM</span><p>Solve et Coagula · <a href="/museum/archive">Historical archive</a></p></footer>
   </section>
 </main>;
}
