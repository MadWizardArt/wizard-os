"use client";
import {useEffect,useState} from "react";
export type Treasure={title:string;text:string};
const key="wizard-os-cabinet";
function load():Treasure[]{try{const raw=JSON.parse(localStorage.getItem(key)||"[]");return Array.isArray(raw)?raw.filter(v=>typeof v?.title==="string"&&typeof v?.text==="string"):[];}catch{return [];}}
export function useTreasures(){
 const [saved,setSaved]=useState<Treasure[]>([]);
 const [notice,setNotice]=useState("");
 useEffect(()=>{setSaved(load());},[]);
 function write(next:Treasure[]){try{localStorage.setItem(key,JSON.stringify(next));setSaved(next);return true;}catch{setNotice("Local storage unavailable.");return false;}}
 function keep(title:string,text:string){const all=load();if(all.some(s=>s.title===title&&s.text===text)){setNotice("Already in your cabinet.");return;}if(write([{title,text},...all].slice(0,100)))setNotice("Kept in your cabinet on this browser.");}
 function remove(title:string,text:string){if(write(load().filter(s=>s.title!==title||s.text!==text)))setNotice("Removed from your cabinet.");}
 return {saved,notice,keep,remove};
}
