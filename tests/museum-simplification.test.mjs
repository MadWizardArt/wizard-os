import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");

test("Museum shows character profiles without mirroring Crucible project cards", () => {
  const museum = read("../app/museum/page.tsx");
  const room = read("../app/museum/MuseRoom.tsx");
  assert.doesNotMatch(museum, /Nearby operational context|projects\.slice\(0, 8\)|copyCouncilPacket/);
  assert.match(room, /MUSE_AGENT_CHARTERS\[muse\.id\]/);
  assert.match(room, /\/api\/museum\/memory\?muse=/);
  assert.match(room, /href="\/grotto">Enter The Atelier/);
  assert.doesNotMatch(room, /Visual only\. Manual presence/);
});

test("Council has a direct lightweight session and a ChatGPT fallback", () => {
  const museum = read("../app/museum/page.tsx");
  const salon = read("../app/museum/Salon.tsx");
  const route = read("../app/api/museum/council/route.ts");
  assert.match(museum, /<Salon /);
  assert.match(museum, /Intelligence archive/);
  assert.doesNotMatch(museum, /Continue to Intelligence/);
  assert.match(salon, /Copy prompt for ChatGPT/);
  assert.match(route, /verifyArtistSession/);
  assert.match(route, /readIntelligenceFuelUsage/);
  assert.doesNotMatch(route, /runIntelligenceQuest\(|syncIntelligenceWorkingState\(/);
});

test("Agency focuses on proposals while profiles own charter and memory presentation", () => {
  const agency = read("../app/museum/agency/page.tsx");
  assert.doesNotMatch(agency, /AGENT CHARTERS|Memory Ledger/);
  assert.match(agency, /Proposal Queue/);
  assert.match(agency, /outcomeByProposal/);
  assert.match(agency, /recordOutcome/);
});

test("The Atelier opens independently from Muse identity", () => {
  const grotto = read("../app/grotto/page.tsx");
  assert.doesNotMatch(grotto, /get\("muse"\)/);
  assert.match(grotto, /The Atelier/);
  assert.match(grotto, /REFERENCE_SLOT_COUNT = 20/);
  assert.match(grotto, /loadGallery\(initialSpace\)/);
});
