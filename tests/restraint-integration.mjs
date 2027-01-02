import assert from "node:assert/strict";
import {createArtistSession,withArtist,unlockBrowser} from "./artist-session.mjs";
import {chromium} from "@playwright/test";
const base="http://127.0.0.1:3000";
const cookie=await createArtistSession(base);
async function get(path){const r=await fetch(base+path,withArtist(base,cookie));assert.equal(r.status,200,await r.clone().text());return r.json();}
async function post(path,body,status=200){const r=await fetch(base+path,withArtist(base,cookie,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)}));assert.equal(r.status,status,await r.clone().text());return r.json();}
assert.equal((await fetch(base+"/api/museum/archive")).status,401);
const archive=await get("/api/museum/archive?kind=records");
assert.ok(Array.isArray(archive.records));
await post("/api/museum/observe",{},410);
await post("/api/museum/intelligence",{museId:"novy"},410);
const before=await get("/api/museum/archive?kind=records");
const project=await post("/api/projects",{title:"Restraint simple test",type:"INTERNAL",simple:true,nextAction:"Paint"},201);
assert.equal(project.templateId,null);
assert.equal((await get("/api/projects/"+project.id)).stages.length,0);
const painting=(await post("/api/campaigns",{action:"painting",title:"Restraint test artwork",availability:"Not ready",regularPriceCents:2000})).result;
await post("/api/artwork",{action:"complete",projectId:painting.projectId});
await post("/api/artwork",{action:"sale",projectId:painting.projectId,saleDate:"2026-12-13",salePriceCents:2000,discountCents:0,salesTaxCents:0,shippingIncomeCents:0,sellingFeesCents:null,shippingExpenseCents:null,materialsCostCents:null,framingCostCents:null,fulfillment:"Awaiting shipment",receivedCents:0,receivedTaxCents:0,receivedShippingCents:0,receivedDate:"2026-12-13",source:"Restraint test sale",requestKey:"restraint-test-sale"});
assert.deepEqual((await get("/api/museum/archive?kind=records")).records,before.records);
const full=await get("/api/campaigns");const summary=await get("/api/campaigns?view=summary");
assert.deepEqual(summary.goal,full.goal);
for(const c of summary.campaigns)assert.equal(c.bookedCents,full.campaigns.find(x=>x.id===c.id).bookedCents);
assert.equal(Object.hasOwn(summary,"paintings"),false);
const month="2027-01";
// Other integration suites share the database and may create receipts in this
// month. Measure the fixture's contribution rather than assuming an empty ledger.
const priorMetrics=await get("/api/metrics/income?month="+month);
const priorDecember=await get("/api/metrics/income?month=2026-12");
await post("/api/transactions",{type:"INCOME",amount:100,source:"Restraint cash test",occurredAt:"2026-12-31",receivedAt:"2027-01-01",incomeClass:"ACTIVE",isNonArt:false},201);
await post("/api/transactions",{type:"EXPENSE",amount:20,source:"Restraint expense test",occurredAt:"2027-01-02"},201);
const metrics=await get("/api/metrics/income?month="+month);
assert.equal(metrics.totalCents-priorMetrics.totalCents,10000);
assert.equal(metrics.expensesCents-priorMetrics.expensesCents,2000);
assert.equal(metrics.netCashCents-priorMetrics.netCashCents,8000);
const december=await get("/api/metrics/income?month=2026-12");
assert.equal(december.totalCents,priorDecember.totalCents,"A December booking received in January is not December cash");
const ledger=await get("/api/transactions?month="+month);assert.ok(ledger.some(t=>t.source==="Restraint cash test"));
const browser=await chromium.launch({headless:true});
try{
 const page=await browser.newPage({viewport:{width:1280,height:900}});
 await unlockBrowser(page,base);
 await page.goto(base+"/");
 await page.getByRole("heading",{name:"Quick actions",exact:true}).waitFor();
 await page.getByRole("button",{name:"+ New Project",exact:true}).click();
 await page.getByLabel("Project title").fill("Restraint browser project");
 assert.equal(await page.getByLabel("Workflow template").count(),0);
 await page.getByRole("button",{name:"Create project"}).click();
 await page.getByRole("button",{name:"Create project"}).waitFor({state:"hidden"});
 await page.goto(base+"/?view=projects");
 await page.getByText("Restraint browser project",{exact:true}).waitFor();
 await page.goto(base+"/museum/intelligence");
 await page.getByRole("heading",{name:"Museum Archive"}).waitFor();
 assert.ok(page.url().includes("/museum/archive"));
 await page.goto(base+"/inventory");
 await page.getByRole("tab",{name:/Sold Archive/}).click();
 await page.getByText(/documented sale value/).waitFor();
 console.log("PASS: archived Museum, no sale signals, lightweight projects, dashboard summary parity, received ledger, and Chromium UI.");
}finally{await browser.close();}
