import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");

test("Museum keeps the hall and opens a compact profile instead of individual rooms",()=>{
  const museum=read("../app/museum/page.tsx");
  const profile=read("../app/museum/MuseProfile.tsx");
  assert.match(museum,/<CouncilChamber onEnter=\{setProfile\}/);
  assert.match(museum,/<MuseProfile /);
  assert.match(profile,/showModal\(\)/);
  assert.match(profile,/Historical archive/);
  assert.doesNotMatch(profile,/fetch\(|MUSE_AGENT_CHARTERS/);
  assert.doesNotMatch(museum,/Nearby operational context|copyCouncilPacket|<MuseRoom/);
});

test("Council has a direct lightweight session and a ChatGPT fallback", () => {
  const museum = read("../app/museum/page.tsx");
  const salon = read("../app/museum/Salon.tsx");
  const route = read("../app/api/museum/council/route.ts");
  assert.match(museum, /<Salon /);
  assert.match(museum, /Historical archive/);
  assert.doesNotMatch(museum, /Continue to Intelligence/);
  assert.match(salon, /Copy prompt for ChatGPT/);
  assert.match(route, /verifyArtistSession/);
  assert.match(route, /readIntelligenceFuelUsage/);
  assert.doesNotMatch(route, /runIntelligenceQuest\(|syncIntelligenceWorkingState\(/);
});

test("Agency redirects to the historical archive",()=> {
  assert.match(read("../app/museum/agency/page.tsx"),/redirect\("\/museum\/archive"\)/);
});

test("The Atelier opens independently from Muse identity", () => {
  const grotto = read("../app/grotto/page.tsx");
  assert.doesNotMatch(grotto, /get\("muse"\)/);
  assert.match(grotto, /The Atelier/);
  assert.match(grotto, /REFERENCE_SLOT_COUNT = 20/);
  assert.match(grotto, /loadGallery\(initialSpace\)/);
});
