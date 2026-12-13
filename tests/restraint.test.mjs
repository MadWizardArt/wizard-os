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
