import assert from "node:assert/strict";
import {test} from "node:test";
import {suggestArtworkCampaign, discountedPrice, campaignPotential, matchesArtwork} from "../lib/campaign-quick.ts";
const painting={projectId:"p",project:{title:"Winter Fox"},medium:"Acrylic",dimensions:"8x10",framing:"Framed",availability:"Available",regularPriceCents:20000};
const campaign={id:"c",status:"Live",startDate:"2026-12-01",endDate:"2026-12-31",targetCents:40000,bookedCents:10000,artwork:[{projectId:"p",painting,salePriceCents:15000}]};
test("sale attribution is only automatic when exactly one linked active campaign covers the date",()=>{
  assert.equal(suggestArtworkCampaign([campaign],"p","2026-12-31")?.id,"c");
  assert.equal(suggestArtworkCampaign([campaign],"p","2027-01-01"),undefined);
  assert.equal(suggestArtworkCampaign([campaign],"other","2026-12-12"),undefined);
  assert.equal(suggestArtworkCampaign([campaign,{...campaign,id:"other"}],"p","2026-12-12"),undefined);
  assert.equal(suggestArtworkCampaign([{...campaign,status:"Draft"}],"p","2026-12-12"),undefined);
});
test("discount rounds cents, preserves unpriced artwork, and potential excludes sold inventory",()=>{
  assert.equal(discountedPrice(19999,15),16999);
  assert.equal(discountedPrice(null,15),null);
  assert.deepEqual(campaignPotential(campaign),{potential:15000,unpriced:0,gap:15000});
  assert.deepEqual(campaignPotential({...campaign,artwork:[...campaign.artwork,{projectId:"s",painting:{...painting,availability:"Sold"},salePriceCents:30000},{projectId:"u",painting:{...painting,regularPriceCents:null},salePriceCents:null}]}),{potential:15000,unpriced:1,gap:15000});
  assert.equal(matchesArtwork(painting," acrylic "),true);
  assert.equal(matchesArtwork(painting,"summer"),false);
});
