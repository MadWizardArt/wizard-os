"use client";
import { useState } from "react";
import { MUSE_BY_ID, MUSE_DIRECTORY } from "../../lib/museum-directory";
import { councilModes, councilPrompt, type CouncilInput, type CouncilOutput } from "../../lib/museum-council";
import type { MuseId } from "../../lib/museum";
import styles from "./Wonder.module.css";

export default function Salon({ initialMuse }: { initialMuse?: MuseId }) {
  const [question, setQuestion] = useState("");
  const [mode, setMode] = useState<CouncilInput["mode"]>(councilModes[0]);
  const [museIds, setMuseIds] = useState<MuseId[]>(initialMuse ? [initialMuse] : []);
  const [result, setResult] = useState<CouncilOutput | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [asked, setAsked] = useState("");
  const input = { question, mode, museIds };
  const copy = async (value: string) => {
    try { await navigator.clipboard.writeText(value); setNotice("Copied."); }
    catch { setNotice("Clipboard unavailable. Select and copy the text manually."); }
  };
  const transcript = result ? [asked, ...result.perspectives.map(p => `${MUSE_BY_ID[p.museId].name}: ${p.text}`), `Synthesis: ${result.synthesis}`].join("\n\n") : "";
  async function convene() {
    setBusy(true); setNotice(""); setResult(null); setAsked(question);
    try {
      const r = await fetch("/api/museum/council", { method: "POST", headers: {"Content-Type":"application/json"}, body: JSON.stringify(input) });
      const body = await r.json();
      if (!r.ok) throw new Error(body.error || "Council unavailable");
      setResult(body);
    } catch(e) {setNotice(e instanceof Error ? e.message : "Council unavailable");}
    finally {setBusy(false);}
  }
  return <section className={styles.panel}>
    <p className={styles.kicker}>THE COUNCIL OF NINE</p>
    <h2>{museIds.length === 1 ? `Consult ${MUSE_BY_ID[museIds[0]].name}` : "Bring a matter before the Council"}</h2>
    <p>One conversation, many perspectives. Choose up to four Muses, or let the Council choose. No assignments or background activity.</p>
    <label>Subject<textarea disabled={busy} maxLength={900} rows={3} value={question} onChange={e=>setQuestion(e.target.value)} placeholder="What are you curious about?"/></label>
    <label>Conversation<select disabled={busy} value={mode} onChange={e=>setMode(e.target.value as CouncilInput["mode"])}>{councilModes.map(m=><option key={m}>{m}</option>)}</select></label>
    <div className={styles.roster}>{MUSE_DIRECTORY.map(m=><button key={m.id} disabled={busy || (!museIds.includes(m.id) && museIds.length===4)} aria-pressed={museIds.includes(m.id)} onClick={()=>setMuseIds(ids=>ids.includes(m.id)?ids.filter(i=>i!==m.id):[...ids,m.id])}>{m.symbol} {m.name}</button>)}</div>
    <p>{museIds.length ? `${museIds.length} selected` : "Automatic selection"}</p>
    <div className={styles.actions}><button disabled={busy || !question.trim()} onClick={convene}>{busy ? "The Council is considering…" : "Convene · 1 AI request"}</button><button disabled={!question.trim()} onClick={()=>copy(councilPrompt(input,false)+"\n"+mode+": "+question)}>Copy prompt for ChatGPT</button><a href="https://chatgpt.com" target="_blank" rel="noreferrer">Open ChatGPT ↗</a></div>
    {notice && <p role="status">{notice}</p>}
    {result && <div className={styles.results}><h3>{asked}</h3>{result.perspectives.map(p=><article key={p.museId}><h3>{MUSE_BY_ID[p.museId].symbol} {MUSE_BY_ID[p.museId].name}</h3><p>{p.text}</p></article>)}<article><h3>Synthesis</h3><p>{result.synthesis}</p></article>
      <div className={styles.actions}><button onClick={()=>copy(transcript)}>Copy conversation</button><button onClick={()=>{try {const key="wizard-os-salon-saved";const old=JSON.parse(localStorage.getItem(key)||"[]"); localStorage.setItem(key,JSON.stringify([transcript,...old].slice(0,30)));setNotice("Saved in this browser.");}catch{setNotice("Could not save locally.");}}}>Keep conversation</button><button onClick={()=>setResult(null)}>Dismiss</button></div>
    </div>}
    <details><summary>Saved conversations (this browser)</summary><SavedSessions/></details>
  </section>;
}
function SavedSessions(){
  const [saved,setSaved]=useState<string[]>([]);
  return <><button onClick={()=>{try {setSaved(JSON.parse(localStorage.getItem("wizard-os-salon-saved")||"[]"));}catch{setSaved([]);}}}>Show saved conversations</button>{saved.map((s,i)=><p key={i} className={styles.transcript}>{s}</p>)}</>;
}
