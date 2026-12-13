"use client";
import {useEffect,useRef} from "react";
import type {MuseDirectoryEntry} from "../../lib/museum-directory";
import {MUSE_LENSES, EXHIBITS} from "../../lib/museum-exhibits";
import AllegoryPortrait from "./AllegoryPortrait";
import styles from "./Exhibits.module.css";
import wonder from "./Wonder.module.css";

export default function MuseProfile({muse,onClose,onConsult,onExplore}:{muse:MuseDirectoryEntry;onClose:()=>void;onConsult:()=>void;onExplore:()=>void}){
 const dialog=useRef<HTMLDialogElement>(null);
 const entry=MUSE_LENSES[muse.id];const exhibit=EXHIBITS.find(e=>e.id===(entry.exhibit==="retrospective"?"retrospective":"discovery"))!;
 useEffect(()=>{const element=dialog.current;if(element&&!element.open)element.showModal();return()=>{if(element?.open)element.close();};},[]);
 return <dialog ref={dialog} className={styles.profile} aria-label={`${muse.name} · ${entry.lens}`} onCancel={e=>{e.preventDefault();onClose();}} onClick={e=>{if(e.target===dialog.current)onClose();}}>
   <button className={styles.profileClose} aria-label="Close Muse profile" onClick={onClose}>×</button>
   <div className={styles.profileArt}><AllegoryPortrait id={muse.id}/></div>
   <div className={styles.profileBody}>
     <p className={wonder.kicker}>{entry.lens}</p><h2>{muse.name}</h2>
     <p>{entry.invitation}</p><blockquote>“{muse.coreLine}”</blockquote>
     <div className={wonder.actions}><button onClick={onExplore}>Explore {exhibit.title}</button><button onClick={onConsult}>Consult {muse.name}</button></div>
     <details><summary>About this Muse</summary><p>{muse.role} · {muse.domain}</p><a href="/museum/archive">Historical archive</a></details>
   </div>
 </dialog>;
}
