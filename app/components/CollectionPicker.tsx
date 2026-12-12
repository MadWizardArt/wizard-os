"use client";
import { useState } from "react";
import type { Painting } from "../../lib/campaign-types";
import { discountedPrice, matchesArtwork } from "../../lib/campaign-quick";
const money = (v:number|null) => v == null ? "Unpriced" : new Intl.NumberFormat("en-US",{style:"currency",currency:"USD"}).format(v/100);
export default function CollectionPicker({paintings, selected, discount, onChange, onDiscount, disabled, reprice=false}:{
  paintings:Painting[]; selected:string[]; discount:string; onChange:(ids:string[])=>void; onDiscount:(discount:string)=>void; disabled:boolean; reprice?:boolean;
}){
  const [query,setQuery]=useState("");
  const filtered=paintings.filter(p=>matchesArtwork(p,query));
  const chosen=paintings.filter(p=>selected.includes(p.projectId));
  const pct=Number(discount)||0;
  const valid=pct>=0&&pct<=100;
  const total=chosen.reduce((sum,p)=>sum+(discountedPrice(p.regularPriceCents,valid?pct:0)??0),0);
  const unpriced=chosen.filter(p=>p.regularPriceCents==null).length;
  const below=chosen.filter(p=>p.regularPriceCents!=null && (discountedPrice(p.regularPriceCents,pct)??0)<(p.materialsCostCents??0)+(p.framingCostCents??0)).length;
  return <section className="panel">
    <div className="salesBar"><strong>{reprice?"Choose artwork to reprice":"Choose available artwork"}</strong><span>{chosen.length} selected</span></div>
    <input aria-label="Search available artwork" placeholder="Search title, medium, dimensions or framing" value={query} onChange={e=>setQuery(e.target.value)} style={{width:"100%",margin:"8px 0"}}/>
    <div className="salesBar">
      <button type="button" disabled={disabled||!filtered.length} onClick={()=>onChange([...new Set([...selected,...filtered.map(p=>p.projectId)])])}>Select all shown</button>
      <button type="button" disabled={disabled||!selected.length} onClick={()=>onChange([])}>Clear selection</button>
    </div>
    <div style={{maxHeight:230,overflowY:"auto",margin:"8px 0"}}>
      {filtered.map(p=><label key={p.projectId} className="salesTask"><input disabled={disabled} type="checkbox" checked={selected.includes(p.projectId)} onChange={e=>onChange(e.target.checked?[...selected,p.projectId]:selected.filter(id=>id!==p.projectId))}/>
        <span style={{flex:1}}>{p.project.title}<small className="salesBlock">{[p.medium,p.dimensions,p.framing].filter(Boolean).join(" · ")}</small></span><span>{money(p.regularPriceCents)}</span></label>)}
      {!filtered.length&&<p>No matching available artwork.</p>}
    </div>
    <label>Collection discount (%) <input type="number" required={reprice} min={0} max={100} step="0.1" value={discount} onChange={e=>onDiscount(e.target.value)}/></label>
    <p>{money(total)} potential collection value{unpriced? ` · ${unpriced} unpriced`:""}. Regular inventory prices stay unchanged.</p>
    {below>0&&<p className="salesOverdue" role="status">{below} selected artwork price(s) below known materials and framing costs.</p>}
    {reprice&&<p>Applied only to selected available paintings; replaces their current campaign-only prices. Zero restores regular prices.</p>}
  </section>;
}
