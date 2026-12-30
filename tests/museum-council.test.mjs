import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read = path => readFileSync(new URL(path,import.meta.url),"utf8");
test("Council is one bounded, authenticated gateway request and has no operational side effects",()=>{
 const route=read("../app/api/museum/council/route.ts");
 assert.equal((route.match(/await fetch\(/g)||[]).length,1);
 assert.match(route,/isolationLevel: "Serializable"/);
 assert.match(route,/intelligenceFuelEnabled\(\)/);
 assert.match(route,/parseCouncilOutput\(raw, input\)/);
 assert.doesNotMatch(route,/\.project\.|\.painting\.|\.campaign\./);
});
test("Cabinet uses curated content and local collection, not paid AI",()=>{
 const cabinet=read("../app/museum/Cabinet.tsx");
 for(const label of ["Curiosities","Treasures"]) assert.ok(cabinet.includes(label));
 assert.doesNotMatch(cabinet,/Daily Arcana/);
 assert.match(read("../app/museum/useTreasures.ts"),/localStorage\.setItem/);
 assert.doesNotMatch(cabinet,/api\/museum\/council|method: "POST"/);
});
test("Campaign detail defaults to collection and financial goal, leaving older tools accessible",()=>{
 const file=read("../app/components/Campaigns.tsx");
 assert.match(file,/Featured collection/);
 assert.match(file,/Revenue goal progress/);
 assert.match(file,/<details className="panel">/);
 assert.doesNotMatch(read("../app/campaigns/page.tsx"),/CampaignLifecycleControls/);
});
import { councilInput, councilPrompt, parseCouncilOutput } from "../lib/museum-council.ts";
test("Council input accepts automatic or single-Muse selection but rejects spam and invalid IDs",()=>{
 const base={question:"What should I paint?",mode:"Creative exploration",museIds:[]};
 assert.ok(councilInput.safeParse(base).success);
 assert.ok(councilInput.safeParse({...base,museIds:["aurelia"]}).success);
 assert.equal(councilInput.safeParse({...base,museIds:["aurelia","aurelia"]}).success,false);
 assert.equal(councilInput.safeParse({...base,museIds:["unknown"]}).success,false);
 assert.equal(councilInput.safeParse({...base,question:" "}).success,false);
 assert.equal(councilInput.safeParse({...base,museIds:["aurelia","novy","cleo","tessa","lyra"]}).success,false);
 assert.match(councilPrompt({...base,museIds:["aurelia"]},false),/Use the Muse names/);
});
test("Council output rejects hallucinated or duplicate roster and validates single consultation",()=>{
 const input={question:"What should I paint?",mode:"Creative exploration",museIds:["aurelia"]};
 const valid={perspectives:[{museId:"aurelia",text:"Try a limited palette."}],synthesis:"Make a study."};
 assert.deepEqual(parseCouncilOutput(JSON.stringify(valid),input),valid);
 assert.throws(()=>parseCouncilOutput(JSON.stringify({...valid,perspectives:[{museId:"novy",text:"Try a study."}]}),input));
 assert.throws(()=>parseCouncilOutput(JSON.stringify({...valid,perspectives:[...valid.perspectives,...valid.perspectives]}),input));
 assert.throws(()=>parseCouncilOutput("not JSON",input));
});

import { CREATIVE_SOVEREIGNTY, creativeSovereigntyPrompt } from "../lib/creative-sovereignty.ts";
test("Creative Sovereignty is shared by Identity, the active Council, copied prompts and archive intelligence",()=>{
 const input={question:"Should I automate my creative practice?",mode:"Philosophical symposium",museIds:[]};
 const doctrine=creativeSovereigntyPrompt();
 for(const structured of [true,false]) assert.ok(councilPrompt(input,structured).includes(doctrine));
 for(const {name,meaning} of CREATIVE_SOVEREIGNTY.principles) {
   assert.ok(doctrine.includes(name));
   assert.ok(doctrine.includes(meaning));
 }
 assert.match(doctrine,/manual or hybrid path/);
 assert.match(doctrine,/consent, compensation, provenance/);
 assert.match(doctrine,/no new authority is granted/);
 assert.match(read("../app/museum/Identity.tsx"),/CREATIVE_SOVEREIGNTY\.principles\.map/);
 assert.match(read("../app/museum/Salon.tsx"),/councilPrompt\(input,false\)/);
 assert.match(read("../app/api/museum/council/route.ts"),/content: councilPrompt\(input\)/);
 assert.match(read("../lib/museum-intelligence.ts"),/const system = .*creativeSovereigntyPrompt\(\)/);
});
