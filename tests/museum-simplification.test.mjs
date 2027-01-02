import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");

test("The Empyrean replaces the hall while preserving the original composition and archive", () => {
  const redirect=read("../app/museum/page.tsx");
  const empyrean=read("../app/empyrean/Empyrean.tsx");
  assert.match(redirect,/redirect\("\/empyrean"\)/);
  assert.match(empyrean,/council-centerpiece-clean\.png/);
  assert.match(empyrean,/AllegoryPortrait/);
  assert.match(empyrean,/Museum archive/);
  assert.doesNotMatch(empyrean,/<Discovery|<MuseRoom|Nearby operational context/);
});

test("Council remains a bounded legacy consultation, separate from the Empyrean", () => {
  const council = read("../app/museum/council/page.tsx");
  const salon = read("../app/museum/Salon.tsx");
  const route = read("../app/api/museum/council/route.ts");
  assert.match(council, /<Salon\/>/);
  assert.match(read("../app/museum/archive/page.tsx"), /\/museum\/council/);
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
