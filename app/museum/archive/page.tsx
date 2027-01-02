"use client";
import {useEffect,useState} from "react";
import styles from "../Wonder.module.css";
type RecordRow={id:string;title:string;payload:string;createdAt:string;status:string};
const kinds=[["records","Memories & knowledge"],["proposals","Proposals"],["intelligence","Intelligence"]];
function content(row:RecordRow){
  try {const value=JSON.parse(row.payload.slice(row.payload.indexOf(":")+1));return value&&typeof value==="object"?value:{};}catch{return {};}
}
export default function Archive(){
  const [kind,setKind]=useState("records");const [page,setPage]=useState(0);
  const [rows,setRows]=useState<RecordRow[]>([]);const [more,setMore]=useState(false);
  const [error,setError]=useState("");const [loading,setLoading]=useState(true);
  useEffect(()=>{const c=new AbortController();setLoading(true);setError("");setRows([]);
    fetch(`/api/museum/archive?kind=${kind}&page=${page}`,{cache:"no-store",signal:c.signal}).then(async r=>{const d=await r.json();if(!r.ok)throw Error(d.error);if(!c.signal.aborted){setRows(d.records);setMore(d.hasMore);}}).catch(e=>{if(!c.signal.aborted)setError(e.message);}).finally(()=>{if(!c.signal.aborted)setLoading(false);});return()=>c.abort();},[kind,page]);
  return <main className={styles.panel}><a href="/empyrean">← The Empyrean</a><p className={styles.kicker}>HISTORICAL RECORDS</p><h2>Museum Archive</h2><p>Past experiments, memories and decisions, preserved for reference. Retired workflows cannot be resumed here.</p><div className={styles.actions}><a href="/museum/identity">Founder identity</a><a href="/museum/retrospective">Artist retrospective</a><a href="/museum/council">Council consultation</a></div>
    <div className={styles.roster}>{kinds.map(([id,label])=><button key={id} aria-pressed={kind===id} onClick={()=>{setKind(id);setPage(0);}}>{label}</button>)}</div>
    {loading&&<p>Reading archive…</p>}{error&&<p role="alert">{error}</p>}{!loading&&!error&&!rows.length&&<p>No records on this page.</p>}
    {rows.map(row=>{const d=content(row);const title=d.title||d.question||d.objective||row.title;return <article key={row.id} className={styles.tile}><h3>{String(title)}</h3><p>{new Date(row.createdAt).toLocaleDateString()} · {row.status}</p>{[d.summary,d.content,d.answer,d.notes].filter(v=>typeof v==="string"&&v).map((v,i)=><p key={i} className={styles.transcript}>{v}</p>)}<details><summary>Original record</summary><pre style={{whiteSpace:"pre-wrap",overflowWrap:"anywhere"}}>{row.payload}</pre></details></article>})}
    <div className={styles.actions}><button disabled={!page||loading} onClick={()=>setPage(p=>p-1)}>Previous</button><span>Page {page+1}</span><button disabled={!more||loading} onClick={()=>setPage(p=>p+1)}>Next</button></div>
  </main>;
}
