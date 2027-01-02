import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {summarizeReceivedLedger} from "../lib/ledger-summary.ts";
const read=p=>readFileSync(new URL(p,import.meta.url),"utf8");
test("cash summary uses actual received payments and refunds, not estimates",()=>{
 const rows=[{type:"INCOME",amountCents:20000,isNonArt:false,receivedAt:"2026-12-01"},{type:"REFUND",amountCents:5000,isNonArt:false,receivedAt:"2026-12-02"},{type:"INCOME",amountCents:4000,isNonArt:true,incomeClass:"RECURRING",receivedAt:"2026-12-03"},{type:"INCOME",amountCents:99999,isNonArt:false,receivedAt:null}];
 assert.deepEqual(summarizeReceivedLedger(rows,2000),{totalCents:19000,artCents:15000,nonArtCents:4000,qualifyingCents:4000,expensesCents:2000,netCashCents:17000});
});
test("artwork changes cannot create Museum signals",()=>{
 const route=read("../app/api/artwork/route.ts");
 assert.doesNotMatch(route,/emitMuseSignal/);
 assert.match(route,/artworkHistory\.create/);
});
test("Museum history is retained in the archive and retired mutations are blocked",()=>{
 const route=read("../app/api/museum/archive/route.ts");
 assert.match(route,/verifyArtistSession/);
 assert.match(route,/museumProposal\.findMany/);
 assert.match(route,/museumIntelligenceQuest\.findMany/);
 assert.doesNotMatch(route,/\.create\(|\.delete\(|\.update\(/);
 assert.match(read("../middleware.ts"),/RETIRED_MUSEUM_MUTATIONS/);
});
test("ordinary project setup is template-free and dashboard request is compact",()=>{
 assert.match(read("../app/api/projects/route.ts"),/simple \? \[\]/);
 assert.match(read("../app/components/Campaigns.tsx"),/\/api\/campaigns\?view=summary/);
 assert.doesNotMatch(read("../app/inventory/page.tsx"),/SoldPaintingsCounter/);
});
import {paintingDefaults} from "../lib/painting-defaults.ts";
test("painting defaults contain only studio details, never prices, availability, titles or campaign assignments",()=>{
 assert.deepEqual(paintingDefaults({title:"New",dimensions:"8x10",medium:"Acrylic",framing:"Black",regularPriceCents:999,availability:"Sold",campaignId:"x"}),{dimensions:"8x10",medium:"Acrylic",framing:"Black"});
 assert.deepEqual(paintingDefaults(null),{dimensions:"",medium:"",framing:""});
 const create=read("../app/api/campaigns/route.ts").split('case "painting":')[1].split('case "linkPainting":')[0];
 assert.doesNotMatch(create,/workflowTemplate|stages:\s*\{/);
});
test("distillation retains historical records while retiring scorecards and duplicate inspiration",()=>{
 const home=read("../app/page.tsx");
 assert.doesNotMatch(home,/Optional historical scorecard|Legacy non-art income targets|New Work Order/);
 assert.match(home,/CashSummary compact/);
 assert.match(home,/Previous workflow stages/);
 const museum=read("../app/museum/page.tsx");
 assert.match(read("../app/museum/identity/page.tsx"),/<Identity\/>/);
 assert.match(museum,/redirect\("\/empyrean"\)/);
 assert.doesNotMatch(read("../app/empyrean/Empyrean.tsx"),/<Discovery/);
 assert.doesNotMatch(read("../app/museum/Cabinet.tsx"),/Daily Arcana/);
 assert.match(read("../app/museum/Identity.tsx"),/\/api\/museum\/sigil/);
 assert.doesNotMatch(read("../app/museum/Identity.tsx"),/Natal_Seal/);
});
