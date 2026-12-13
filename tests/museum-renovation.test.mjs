import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {MUSE_LENSES,EXHIBITS,DREAMS,dreamSelection} from "../lib/museum-exhibits.ts";
const read=p=>readFileSync(new URL(p,import.meta.url),"utf8");
test("nine identity-keyed portraits occupy nine unique atlas cells and three shared purposes",()=>{
 assert.equal(Object.keys(MUSE_LENSES).length,9);
 assert.deepEqual(Object.values(MUSE_LENSES).map(x=>x.cell).sort((a,b)=>a-b),[0,1,2,3,4,5,6,7,8]);
 assert.deepEqual(EXHIBITS.map(e=>e.id),["identity","retrospective","discovery"]);
 for(const muse of Object.values(MUSE_LENSES))assert.ok(EXHIBITS.some(e=>e.id===(muse.exhibit==="retrospective"?"retrospective":"discovery")));
 const chamber=read("../app/museum/CouncilChamber.tsx");
 assert.match(chamber,/council-centerpiece-clean\.png/);
 assert.match(chamber,/novy: \[22, 20\]/);
 assert.match(chamber,/callista: \[50, 84\]/);
});
test("Dreaming Gallery uses three distinct curated concepts and rotates without AI spend",()=>{
 assert.equal(DREAMS.length,18);
 assert.equal(new Set(dreamSelection(5).map(x=>x[0])).size,3);
 assert.ok(dreamSelection(5,1).every(x=>!dreamSelection(5).includes(x)));
 assert.doesNotMatch(read("../app/museum/DreamingGallery.tsx"),/fetch\(/);
 assert.doesNotMatch(read("../app/museum/Observatory.tsx"),/fetch\(/);
});
test("retrospective reads only completed artist records, not financial ledger",()=>{
 const route=read("../app/api/museum/retrospective/route.ts");
 assert.match(route,/verifyArtistSession/);
 assert.match(route,/availability:\{in:\["Available","Reserved","Sold"\]\}/);
 assert.doesNotMatch(route,/\.transaction|\.create\(|export async function POST/);
});
