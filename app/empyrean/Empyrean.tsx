"use client";

import { useEffect, useMemo, useRef, useState, type CSSProperties, type FormEvent } from "react";
import Image from "next/image";
import { MUSE_BY_ID } from "../../lib/museum-directory";
import type { MuseId } from "../../lib/museum";
import { constellation, empyreanImportSchema, phaseForHour, sharedTags, type EntryDetail, type KnowledgeEdge, type KnowledgeEntry, type KnowledgePage, type Phase } from "../../lib/empyrean";
import AllegoryPortrait from "../museum/AllegoryPortrait";
import styles from "./empyrean.module.css";

type View = "atlas" | "encyclopedia";
const POSITIONS: Record<MuseId,readonly [number,number]> = {
  novy:[16,13], aurelia:[84,13], thalia:[5.9,36], lyra:[94.1,36],
  tessa:[8,66],cleo:[92,66],seraphine:[22,87],melina:[78,87],callista:[50,87],
};
const ROSTER: MuseId[] = ["novy","aurelia","thalia","lyra","tessa","cleo","seraphine","melina","callista"];
const EXAMPLE = JSON.stringify({entries:[{
  title:"Studio color notes",content:"A restrained palette can give a painting a coherent atmosphere.",
  kind:"study",tags:["color theory","painting"],museIds:["aurelia"],
  sources:[{label:"Studio discussion",date:"2027-01-02"}],
  related:[],
}]},null,2);
const EMPTY_PAGE: KnowledgePage = {entries:[],relations:[],total:0,page:0,pageSize:40};
const KIND_LABELS: Record<string,string>={concept:"Concept",conversation:"Conversation",reference:"Reference",principle:"Principle",artwork:"Artwork",study:"Study"};
function dateLabel(value:string|null) {
  return value?new Intl.DateTimeFormat("en-US",{month:"short",day:"numeric",year:"numeric",timeZone:"UTC"}).format(new Date(value)):"";
}
async function read<T>(url:string,init?:RequestInit):Promise<T> {
  const response=await fetch(url,{cache:"no-store",...init});
  const data=await response.json().catch(()=>({error:"Wizard OS returned an unreadable response."}));
  if (!response.ok) {
    const issues=Array.isArray(data.issues)?data.issues.map((item:{path:string;message:string})=>`${item.path||"Import"}: ${item.message}`).join("\n"):"";
    throw new Error([data.error||"The Empyrean is unavailable.",issues].filter(Boolean).join("\n"));
  }
  return data as T;
}

function ImportDialog({initial,onClose,onSaved}:{initial:string;onClose:()=>void;onSaved:()=>void}) {
  const dialog=useRef<HTMLDialogElement>(null);
  const [raw,setRaw]=useState(initial);
  const [error,setError]=useState("");
  const [busy,setBusy]=useState(false);
  const [result,setResult]=useState<{records:{title:string;created:boolean;archived:boolean}[];warnings:string[]}|null>(null);
  useEffect(()=>{const el=dialog.current;el?.showModal();return()=>{if(el?.open)el.close();};},[]);
  const parsed=useMemo(()=>{
    try {
      const check=empyreanImportSchema.safeParse(JSON.parse(raw));
      if(check.success)return {entries:check.data.entries,error:""};
      return {entries:[],error:check.error.issues.map(issue=>`${issue.path.join(".")||"Import"}: ${issue.message}`).join("\n")};
    }catch{return {entries:[],error:raw.trim()?"Paste valid JSON.":""};}
  },[raw]);
  async function submit(event: FormEvent) {
    event.preventDefault(); if(!parsed.entries.length||busy)return;
    setBusy(true);setError("");
    try {
      const data=await read<NonNullable<typeof result>>("/api/empyrean",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({entries:parsed.entries})});
      setResult(data);onSaved();
    } catch(reason) {setError(reason instanceof Error?reason.message:"Import failed.");}
    finally{setBusy(false);}
  }
  return <dialog ref={dialog} className={styles.dialog} aria-labelledby="empyrean-import-title" onCancel={event=>{event.preventDefault();if(!busy)onClose();}} onClick={event=>{if(event.target===dialog.current&&!busy)onClose();}}>
    <div className={styles.dialogHead}><h2 id="empyrean-import-title">Import knowledge</h2><button aria-label="Close import" className={styles.close} disabled={busy} onClick={onClose}>×</button></div>
    {result?<div className={styles.importResult}>
      <h3>Knowledge saved</h3>
      <p role="status">{result.records.filter(r=>r.created).length} new · {result.records.filter(r=>!r.created).length} already present</p>
      <ul>{result.records.map((record,i)=><li key={i}>{record.title} {record.archived?"— archived":record.created?"— saved":"— existing"}</li>)}</ul>
      {result.warnings.length>0&&<div role="status"><h4>Connections to review</h4><ul>{result.warnings.map((warning,i)=><li key={i}>{warning}</li>)}</ul></div>}
      <button className={styles.primary} onClick={onClose}>Done</button>
    </div>:<form onSubmit={submit} className={styles.importForm}>
      <p>Paste one knowledge entry or an import of up to 20 entries prepared by Novy. Entries and sources are validated before saving.</p>
      <label htmlFor="empyrean-json">Knowledge JSON</label>
      <textarea id="empyrean-json" rows={12} value={raw} onChange={e=>{setRaw(e.target.value);setError("");}} placeholder="Paste the prepared knowledge JSON here…" spellCheck={false} disabled={busy} />
      <details><summary>Import format</summary><pre>{EXAMPLE}</pre><button type="button" className={styles.subtle} onClick={()=>setRaw(EXAMPLE)}>Use example</button><p>Required: title, content, at least one source label. An optional source date must be YYYY-MM-DD. Use related entries with a title or entryId and a reason. Same title and content are not duplicated; revised content is preserved separately.</p></details>
      {parsed.entries.length>0&&<div className={styles.preview} role="status"><strong>{parsed.entries.length} {parsed.entries.length===1?"entry":"entries"} ready</strong><ul>{parsed.entries.map((entry,i)=><li key={i}>{entry.title} <small>· {entry.sources.length} {entry.sources.length===1?"source":"sources"}</small></li>)}</ul></div>}
      {(error||parsed.error)&&<p className={styles.error} role="alert">{error||parsed.error}</p>}
      <div className={styles.formActions}><button type="button" className={styles.subtle} disabled={busy} onClick={onClose}>Cancel</button><button type="submit" className={styles.primary} disabled={busy||!parsed.entries.length}>{busy?"Saving…":"Import entries"}</button></div>
    </form>}
  </dialog>;
}

function Atlas({entries,edges,detail,selected,onSelect,onMuse,muse,onImport,hasSearch,loading,error}:{entries:KnowledgeEntry[];edges:KnowledgeEdge[];detail:EntryDetail|null;selected:string|null;onSelect:(id:string)=>void;onMuse:(id:MuseId)=>void;muse:string;onImport:()=>void;hasSearch:boolean;loading:boolean;error:string}) {
  const focus=detail&&!detail.entry.archivedAt?detail.entry:entries.find(entry=>entry.id===selected);
  const chart=useMemo(()=>constellation(entries,edges,focus,detail?.related??[]),[entries,edges,focus,detail?.related]);
  const [edgeKey,setEdgeKey]=useState("");
  const activeEdge=chart.links.find(link=>[link.fromId,link.toId].sort().join(":")===edgeKey);
  const from=chart.nodes.find(n=>n.id===activeEdge?.fromId);
  const to=chart.nodes.find(n=>n.id===activeEdge?.toId);
  return <div className={styles.atlasShell}><section className={styles.atlas} aria-label="Celestial knowledge atlas">
    <div className={styles.orbits} aria-hidden="true"/>
    <div className={styles.centerpiece} aria-hidden="true"><Image src="/museum/council-centerpiece-clean.png" alt="" width={938} height={1677} priority sizes="(max-width: 720px) 280px, 520px"/></div>
    <div className={styles.muses} aria-label="Filter by Muse">
      {ROSTER.map(id=>{const [x,y]=POSITIONS[id],person=MUSE_BY_ID[id];return <button key={id} className={styles.muse} aria-label={`Filter by ${person.name}`} aria-pressed={muse===id} title={person.name} onClick={()=>onMuse(id)} style={{"--x":`${x}%`,"--y":`${y}%`} as CSSProperties}><span className={styles.arch}><AllegoryPortrait id={id}/></span><span>{person.name}</span></button>;})}
    </div>
    {chart.nodes.length>0?<div className={styles.constellation}>
      <svg className={styles.lines} viewBox="0 0 1000 600" preserveAspectRatio="none" aria-hidden="true">
        {chart.links.map(link=>{const a=chart.nodes.find(n=>n.id===link.fromId)!,b=chart.nodes.find(n=>n.id===link.toId)!;return <line key={`${link.fromId}:${link.toId}`} x1={a.x*10} y1={a.y*6} x2={b.x*10} y2={b.y*6} className={link.inferred?styles.inferred:styles.edge}/>;})}
      </svg>
      {chart.nodes.map(node=><button key={node.id} type="button" className={styles.star} style={{left:`${node.x}%`,top:`${node.y}%`}} aria-pressed={selected===node.id} onClick={()=>{setEdgeKey("");onSelect(node.id);}}><span aria-hidden="true">✦</span><span>{node.title}</span></button>)}
    </div>:<div className={styles.empty}>
      {loading?<p role="status">Reading the atlas…</p>:error?<p role="alert">{error}</p>:hasSearch?<p>No matching stars.</p>:<><h2>The atlas awaits.</h2><p>Give a conversation or idea a place here.</p><button className={styles.primary} onClick={onImport}>Import knowledge</button></>}
    </div>}
  </section>
      {chart.links.length>0&&<div className={styles.connectionControl}>
        <label><span className={styles.srOnly}>Inspect a connection</span><select value={activeEdge?edgeKey:""} onChange={event=>setEdgeKey(event.target.value)}><option value="">Inspect a connection</option>{chart.links.map(link=>{const a=chart.nodes.find(n=>n.id===link.fromId)!,b=chart.nodes.find(n=>n.id===link.toId)!;const key=[link.fromId,link.toId].sort().join(":");return <option value={key} key={key}>{a.title} ↔ {b.title}</option>;})}</select></label>
        {activeEdge&&<p><strong>{from?.title} ↔ {to?.title}</strong><br/>{activeEdge.inferred?"Inferred · ":""}{activeEdge.reason}</p>}
      </div>}
  </div>;
}

function Encyclopedia({entries,selected,onSelect,loading,error}:{entries:KnowledgeEntry[];selected:string|null;onSelect:(id:string)=>void;loading:boolean;error:string}) {
  return <section className={styles.encyclopedia} aria-label="Encyclopedia entries">
    {loading&&<p role="status">Reading the encyclopedia…</p>}
    {error&&<p role="alert" className={styles.error}>{error}</p>}
    {!loading&&!error&&!entries.length&&<p>No entries to display.</p>}
    {entries.map(entry=><button key={entry.id} className={styles.entryRow} aria-pressed={selected===entry.id} onClick={()=>onSelect(entry.id)}><div><span className={styles.kind}>{KIND_LABELS[entry.kind]??entry.kind}</span><h2>{entry.title}</h2><p>{entry.content}</p><span className={styles.meta}>{entry.sources[0]?.label} {entry.sources.length>1?` · +${entry.sources.length-1} sources`:""}</span></div><span aria-hidden="true">›</span></button>)}
  </section>;
}

function EntryPanel({detail,loading,error,onClose,onNavigate,onArchive,onRevise,entries}:{detail:EntryDetail|null;loading:boolean;error:string;onClose:()=>void;onNavigate:(id:string)=>void;onArchive:(entry:KnowledgeEntry)=>Promise<void>;onRevise:(entry:KnowledgeEntry)=>void;entries:KnowledgeEntry[]}) {
  const [confirm,setConfirm]=useState(false),[busy,setBusy]=useState(false),[mutationError,setMutationError]=useState("");
  useEffect(()=>{setConfirm(false);setMutationError("");},[detail?.entry.id]);
  const entry=detail?.entry;
  const relatedIds=new Set(detail?.related.map(r=>r.entry.id));
  const inferred=entry&&!entry.archivedAt?entries.filter(other=>other.id!==entry.id&&!relatedIds.has(other.id)&&sharedTags(entry,other).length>0).slice(0,6):[];
  async function archive() {
    if(!entry||busy)return;setBusy(true);setMutationError("");
    try{await onArchive(entry);setConfirm(false);}catch(reason){setMutationError(reason instanceof Error?reason.message:"Could not update entry.");}finally{setBusy(false);}
  }
  return <aside className={styles.detail} aria-label="Knowledge entry">
    <div className={styles.detailHeader}><span className={styles.kind}>{entry?KIND_LABELS[entry.kind]??entry.kind:"Entry"}</span><button className={styles.close} aria-label="Close entry" onClick={onClose}>×</button></div>
    {loading&&<p role="status">Opening entry…</p>}{error&&<p className={styles.error} role="alert">{error}</p>}
    {entry&&<><h2>{entry.title}</h2><p className={styles.entryContent}>{entry.content}</p>{entry.tags.length>0&&<div className={styles.tags}>{entry.tags.map(tag=><span key={tag}>{tag}</span>)}</div>}
      <section><h3>Sources</h3><ul>{entry.sources.map(source=><li key={source.id}>{source.url?<a href={source.url} target="_blank" rel="noopener noreferrer">{source.label} ↗</a>:source.label}{source.occurredAt&&<small>{dateLabel(source.occurredAt)}</small>}</li>)}</ul></section>
      {!entry.archivedAt&&<section><h3>Connections</h3>{(!detail?.related.length&&!inferred.length)&&<p>No connections yet.</p>}{detail?.related.map(({entry:neighbor,reason})=><button key={neighbor.id} className={styles.related} onClick={()=>onNavigate(neighbor.id)}><strong>{neighbor.title}</strong><small>{reason}</small></button>)}{inferred.map(other=><button key={other.id} className={styles.related} onClick={()=>onNavigate(other.id)}><strong>{other.title}</strong><small>Shared tags: {sharedTags(entry,other).join(", ")}</small></button>)}</section>}
      <div className={styles.detailFooter}><small>Saved {dateLabel(entry.createdAt)}</small><div className={styles.formActions}>{!entry.archivedAt&&<button className={styles.subtle} onClick={()=>onRevise(entry)}>Create revision</button>}<button className={styles.subtle} onClick={()=>setConfirm(true)} disabled={busy}>{entry.archivedAt?"Restore":"Archive"}</button></div>{confirm&&<div className={styles.confirm}><p>{entry.archivedAt?"Restore this entry to the Atlas?":"Archive this entry? Its sources and connections are preserved."}</p><div className={styles.formActions}><button className={styles.subtle} disabled={busy} onClick={()=>setConfirm(false)}>Cancel</button><button className={styles.primary} onClick={()=>void archive()} disabled={busy}>{busy?"Saving…":entry.archivedAt?"Restore":"Archive"}</button></div></div>}{mutationError&&<p className={styles.error} role="alert">{mutationError}</p>}</div>
    </>}
  </aside>;
}

export default function Empyrean() {
  const [phase,setPhase]=useState<Phase>("midnight");
  const [view,setView]=useState<View>("atlas"),[query,setQuery]=useState(""),[muse,setMuse]=useState(""),[page,setPage]=useState(0),[archived,setArchived]=useState(false),[refresh,setRefresh]=useState(0);
  const [data,setData]=useState(EMPTY_PAGE),[loading,setLoading]=useState(true),[error,setError]=useState("");
  const [selected,setSelected]=useState<string|null>(null),[detail,setDetail]=useState<EntryDetail|null>(null),[detailLoading,setDetailLoading]=useState(false),[detailError,setDetailError]=useState("");
  const [importText,setImportText]=useState<string|null>(null);
  useEffect(()=>{const update=()=>setPhase(phaseForHour(new Date().getHours()));update();const timer=window.setInterval(update,60000);return()=>window.clearInterval(timer);},[]);
  useEffect(()=>{const abort=new AbortController();setLoading(true);setError("");setData(EMPTY_PAGE);
    const timeout=window.setTimeout(()=>{const params=new URLSearchParams({q:query,muse,page:String(page),archived:archived?"1":"0",limit:view==="atlas"?"9":"40"});void read<KnowledgePage>("/api/empyrean?"+params,{signal:abort.signal}).then(result=>{if(!abort.signal.aborted)setData(result);}).catch(reason=>{if(!abort.signal.aborted)setError(reason.message);}).finally(()=>{if(!abort.signal.aborted)setLoading(false);});},query?180:0);
    return()=>{abort.abort();window.clearTimeout(timeout);};},[query,muse,page,archived,refresh,view]);
  useEffect(()=>{setDetail(null);setDetailError("");if(!selected){setDetailLoading(false);return;}const abort=new AbortController();setDetailLoading(true);
    void read<EntryDetail>("/api/empyrean?entryId="+encodeURIComponent(selected),{signal:abort.signal}).then(result=>{if(!abort.signal.aborted)setDetail(result);}).catch(reason=>{if(!abort.signal.aborted)setDetailError(reason.message);}).finally(()=>{if(!abort.signal.aborted)setDetailLoading(false);});return()=>abort.abort();},[selected,refresh]);
  function selectEntry(id:string){setSelected(id);}
  function changeFilter(id:string){setMuse(muse===id?"":id);setPage(0);setSelected(null);}
  function changeView(next:View){setView(next);setPage(0);if(next==="atlas"&&archived){setArchived(false);setPage(0);setSelected(null);}}
  function revise(entry:KnowledgeEntry) {
    setImportText(JSON.stringify({title:entry.title,content:entry.content,kind:entry.kind,tags:entry.tags,museIds:entry.museIds,sources:entry.sources.map(source=>({label:source.label,...(source.url?{url:source.url}:{}),...(source.occurredAt?{date:source.occurredAt.slice(0,10)}:{})})),related:[{entryId:entry.id,reason:"Revision of this earlier entry"}]},null,2));
  }
  async function archive(entry:KnowledgeEntry) {
    await read("/api/empyrean",{method:"PATCH",headers:{"content-type":"application/json"},body:JSON.stringify({id:entry.id,action:entry.archivedAt?"restore":"archive"})});
    setSelected(null);setRefresh(value=>value+1);
  }
  return <main className={styles.page} data-phase={phase}>
    <header className={styles.header}>
      <a href="/" className={styles.back}>← Wizard OS</a>
      <h1>The Empyrean</h1>
      <div className={styles.headerActions}><label className={styles.search}><span className={styles.srOnly}>Search the encyclopedia</span><span aria-hidden="true">⌕</span><input type="search" placeholder="Search the encyclopedia" value={query} onChange={event=>{setQuery(event.target.value);setPage(0);setSelected(null);}}/></label><button className={styles.primary} onClick={()=>setImportText("")}>Import knowledge</button></div>
    </header>
    <div className={styles.toolbar}>
      <nav className={styles.switcher} aria-label="Empyrean views"><button aria-pressed={view==="atlas"} onClick={()=>changeView("atlas")}>Atlas</button><button aria-pressed={view==="encyclopedia"} onClick={()=>changeView("encyclopedia")}>Encyclopedia</button></nav>
      <div className={styles.filters}><label className={styles.srOnly} htmlFor="empyrean-muse">Muse filter</label><select id="empyrean-muse" value={muse} onChange={e=>{setMuse(e.target.value);setPage(0);setSelected(null);}}><option value="">All Muses</option>{ROSTER.map(id=><option key={id} value={id}>{MUSE_BY_ID[id].name}</option>)}</select>{view==="encyclopedia"&&<label className={styles.archiveToggle}><input type="checkbox" checked={archived} onChange={e=>{setArchived(e.target.checked);setPage(0);setSelected(null);}}/> Archived</label>}</div>
    </div>
    <div className={`${styles.workspace} ${selected?styles.withDetail:""}`}>
      {view==="atlas"?<Atlas entries={data.entries} edges={data.relations} detail={detail} selected={selected} onSelect={selectEntry} onMuse={changeFilter} muse={muse} onImport={()=>setImportText("")} hasSearch={Boolean(query||muse)} loading={loading} error={error}/>:<Encyclopedia entries={data.entries} selected={selected} onSelect={selectEntry} loading={loading} error={error}/>}
      {selected&&<EntryPanel detail={detail} loading={detailLoading} error={detailError} onClose={()=>setSelected(null)} onNavigate={selectEntry} onArchive={archive} onRevise={revise} entries={data.entries}/>}
    </div>
    <footer className={styles.footer}><div>{!loading&&!error&&<span>{data.total} {data.total===1?"entry":"entries"}{data.total>data.pageSize?` · Page ${page+1}`:""}</span>}{(page>0||data.total>(page+1)*data.pageSize)&&<div className={styles.pagination}><button disabled={page===0||loading} onClick={()=>{setPage(p=>p-1);setSelected(null);}}>Previous</button><button disabled={loading||(page+1)*data.pageSize>=data.total} onClick={()=>{setPage(p=>p+1);setSelected(null);}}>Next</button></div>}{error&&<button className={styles.subtle} onClick={()=>setRefresh(v=>v+1)}>Retry</button>}</div><a href="/museum/archive">Museum archive</a></footer>
    {importText!==null&&<ImportDialog initial={importText} onClose={()=>setImportText(null)} onSaved={()=>{setRefresh(value=>value+1);setArchived(false);setPage(0);setQuery("");setMuse("");}}/>}
  </main>;
}
