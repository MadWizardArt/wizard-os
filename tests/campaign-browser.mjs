import { chromium } from "@playwright/test";
import assert from "node:assert/strict";
import { createArtistSession, unlockBrowser, withArtist } from "./artist-session.mjs";
const base = "http://127.0.0.1:3000";
const cookie = await createArtistSession(base);
const options = { headless: true };
if (process.env.CHROME_PATH) {
  options.executablePath = process.env.CHROME_PATH;
  options.args = [
    "--no-sandbox",
    "--disable-dev-shm-usage",
    "--no-zygote",
    "--single-process",
    "--in-process-gpu", "--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader",
  ];
}
const browser = await chromium.launch(options);
try {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 1000 },
    timezoneId: "Asia/Tokyo",
  });
  const errors = [];
  page.on("pageerror", (e) => errors.push({ url: page.url(), message: e.message }));
  await unlockBrowser(page, base);
  const campaignState = await (
    await fetch(`${base}/api/campaigns`, withArtist(base, cookie))
  ).json();
  const studioCampaign = campaignState.campaigns.find(
    (campaign) => campaign.title === "End-of-September Studio Sale",
  );
  assert.ok(studioCampaign?.id, "Campaign browser test requires the disposable studio campaign fixture.");

  await page.goto("http://127.0.0.1:3000/campaigns");
  await page
    .getByRole("heading", { name: "End-of-September Studio Sale", exact: true })
    .waitFor();
  await page
    .getByRole("heading", { name: "End-of-September Studio Sale", exact: true })
    .click();
  await page.getByText("Additional campaign records · tasks, production, promotion & ledger").click();
  await page.getByRole("tab", { name: "Tasks", exact: true }).click();
  await page
    .getByRole("button", { name: /Persistence acceptance task/ })
    .click();
  await page
    .getByLabel("Task", { exact: true })
    .fill("Reload verified preparation");
  await page.getByLabel("Due date", { exact: true }).fill("2026-09-22");
  await page
    .getByLabel("Optional time · Eastern", { exact: true })
    .fill("14:15");
  await page.getByLabel("Completed", { exact: true }).uncheck();
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await page.getByRole("dialog").waitFor({ state: "hidden" });
  await page.reload();
  await page.getByText("Additional campaign records · tasks, production, promotion & ledger").click();
  await page.getByRole("tab", { name: "Tasks", exact: true }).click();
  await page
    .getByRole("button", { name: /Reload verified preparation/ })
    .waitFor();
  assert.ok(
    (
      await page
        .getByRole("button", { name: /Reload verified preparation/ })
        .textContent()
    ).includes("2026-09-22 at 14:15 ET"),
  );
  await page.getByRole("tab", { name: "Artwork", exact: true }).click();
  await page
    .getByRole("heading", { name: "TEST painting", exact: true })
    .waitFor();
  assert.ok(
    (await page.locator(".workspace").textContent()).includes(
      "Sold · unavailable in every campaign",
    ),
  );
  await page.goto("http://127.0.0.1:3000/calendar");
  await page.getByLabel("Calendar month").fill("2026-09");
  await page
    .getByRole("button", { name: /14:15 Reload verified preparation/ })
    .click();
  await page.getByLabel("Due date", { exact: true }).fill("2026-09-21");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await page.getByRole("dialog").waitFor({ state: "hidden" });
  await page.reload();
  await page.getByLabel("Calendar month").fill("2026-09");
  assert.ok(
    await page
      .locator(".salesDay")
      .filter({ has: page.locator('time[datetime="2026-09-21"]') })
      .getByRole("button", { name: /Reload verified preparation/ })
      .count(),
  );
  assert.equal(
    await page
      .locator(".salesWindow")
      .filter({ hasText: "End-of-September Studio Sale" })
      .count(),
    6,
  );
  await page.screenshot({
    path: "/tmp/wizard-calendar-desktop.png",
    fullPage: true,
  });
  await page.getByRole("button", { name: "Agenda", exact: true }).click();
  await page
    .getByRole("button", { name: /Reload verified preparation/ })
    .last()
    .click();
  await page.getByLabel("Completed", { exact: true }).check();
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await page.getByRole("dialog").waitFor({ state: "hidden" });
  await page.goto(
    `http://127.0.0.1:3000/campaigns?campaign=${encodeURIComponent(studioCampaign.id)}`,
  );
  await page.getByText("Additional campaign records · tasks, production, promotion & ledger").click();
  await page.getByRole("tab", { name: "Tasks", exact: true }).click();
  await page
    .getByRole("button", { name: /Reload verified preparation/ })
    .waitFor();
  assert.ok(
    await page
      .getByRole("checkbox", {
        name: "Complete Reload verified preparation",
        exact: true,
      })
      .isChecked(),
  );
  await page.getByRole("tab", { name: "Content", exact: true }).click();
  await page
    .getByRole("button", { name: "New Facebook draft", exact: true })
    .click();
  await page
    .getByLabel("Draft title", { exact: true })
    .fill("Test planning only");
  await page
    .getByLabel("Facebook text", { exact: true })
    .fill("Draft copy stays editable.");
  await page
    .getByLabel("Intended posting date", { exact: true })
    .fill("2026-09-24");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await page.getByRole("dialog").waitFor({ state: "hidden" });
  await page.reload();
  await page.getByText("Additional campaign records · tasks, production, promotion & ledger").click();
  await page.getByRole("tab", { name: "Content", exact: true }).click();
  await page.getByText("Draft copy stays editable.", { exact: true }).waitFor();
  await page.goto("http://127.0.0.1:3000/campaigns");
  await page
    .getByRole("heading", { name: "End-of-September Studio Sale", exact: true })
    .waitFor();
  await page.screenshot({
    path: "/tmp/wizard-campaigns-desktop.png",
    fullPage: true,
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({
    path: "/tmp/wizard-campaigns-mobile.png",
    fullPage: true,
  });
  assert.equal(
    await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    ),
    false,
  );
  await page.setViewportSize({width:1440,height:1000});
  await page.goto('http://127.0.0.1:3000/inventory');
  await page.getByRole('tab',{name:/Available Inventory/}).waitFor();
  await page.getByRole('button',{name:'Add Painting',exact:true}).click();
  await page.getByLabel('Artwork title',{exact:true}).fill('Direct completed browser painting');
  await page.getByLabel('Medium',{exact:true}).fill('Acrylic');
  await page.getByLabel('Dimensions (include units)',{exact:true}).fill('8 × 10 in');
  await page.getByLabel('Framing',{exact:true}).fill('Black frame');
  await page.getByRole('button',{name:'Save',exact:true}).click();
  await page.getByRole('dialog').waitFor({state:'hidden'});
  await page.reload();
  await page.getByRole('heading',{name:'Direct completed browser painting',exact:true}).waitFor();
  await page.goto('http://127.0.0.1:3000/');
  await page.locator('.projectPanel').waitFor();
  assert.equal(await page.locator('.projectPanel').getByText('Direct completed browser painting',{exact:true}).count(),0);
  await page.goto('http://127.0.0.1:3000/inventory');
  const card=page.locator('article').filter({has:page.getByRole('heading',{name:'Direct completed browser painting',exact:true})});
  await card.getByRole('button',{name:'Record Sale',exact:true}).click();
  await page.getByLabel('Actual artwork selling price AFTER discounts ($)',{exact:true}).fill('250');
  await page.getByRole('button',{name:'Save',exact:true}).click();
  await page.getByRole('dialog').waitFor({state:'hidden'});
  assert.equal(await page.getByRole('heading',{name:'Direct completed browser painting',exact:true}).count(),0);
  await page.reload();
  await page.getByRole('tab',{name:/Sold Archive/}).click();
  await page.getByRole('heading',{name:'Direct completed browser painting',exact:true}).waitFor();
  assert.ok((await card.textContent()).includes('Paid'));
  assert.ok((await card.textContent()).includes('Awaiting shipment'));
  assert.ok((await card.textContent()).includes('Provisional profit'));
  await page.screenshot({path:'/tmp/wizard-sold-archive.png',fullPage:true});
  await card.getByRole('button',{name:'Correct status',exact:true}).click();
  await page.getByRole('dialog').getByRole('combobox').first().selectOption('Available');
  await page.getByLabel('Reason (saved in history)',{exact:true}).fill('Browser test return');
  await page.getByRole('button',{name:'Save',exact:true}).click();
  await page.getByRole('dialog').waitFor({state:'hidden'});
  await page.reload();
  await page.getByRole('heading',{name:'Direct completed browser painting',exact:true}).waitFor();
  assert.ok((await card.textContent()).includes('Returned sale'));
  await page.goto(base+"/inventory?new=painting&phase=wip");
  const intake=page.getByRole("dialog",{name:"Add Painting"});
  await intake.waitFor();
  assert.equal(await intake.getByLabel("Medium",{exact:true}).inputValue(),"Acrylic");
  assert.equal(await intake.getByLabel("Framing",{exact:true}).inputValue(),"Black frame");
  assert.equal(await intake.getByLabel("Painting status",{exact:true}).inputValue(),"Not ready");
  assert.equal(await intake.getByLabel("Regular price ($)",{exact:true}).inputValue(),"");
  await intake.getByLabel("Artwork title",{exact:true}).fill("Distillation WIP");
  await intake.getByRole("button",{name:"Save",exact:true}).click();
  await intake.waitFor({state:"hidden"});
  await page.getByRole("heading",{name:"Distillation WIP",exact:true}).waitFor();
  const records=await(await fetch(base+"/api/projects",withArtist(base,cookie))).json();
  const wip=records.find(p=>p.title==="Distillation WIP");
  assert.ok(wip);
  const detail=await(await fetch(base+"/api/projects/"+wip.id,withArtist(base,cookie))).json();
  assert.equal(detail.templateId,null);
  assert.equal(detail.stages.length,0);
  console.log('PASS: browser direct completed entry, WIP exclusion, manual paid sale, provisional profit, fulfillment and return persist after reload; single painting intake remembers studio details without prices or workflow stages');
  // Exercise the new Museum UX with a deterministic Council response; no external AI spend.
  await page.route("**/api/museum/council", async (route) => {
    assert.equal(route.request().method(), "POST");
    const input = route.request().postDataJSON();
    assert.equal(input.question, "What should I paint?");
    await route.fulfill({json: {perspectives: [{museId: "aurelia", text: "Explore color."}, {museId: "novy", text: "Keep it simple."}], synthesis: "Make a small study."}});
  });
  await page.goto(base + "/museum");
  const hall=page.locator('section[aria-label="Council Chamber"]');
  await hall.waitFor();
  assert.equal(await page.getByRole("button",{name:/^Meet /}).count(),9);
  const portal=page.getByRole("button",{name:"Meet Novy, Invention"});
  const alignment=await portal.evaluate(el=>[el.style.getPropertyValue("--portal-x"),el.style.getPropertyValue("--portal-y")]);
  assert.deepEqual(alignment,["22%","20%"]);
  const atlas=await page.request.get(base+"/museum/muse-allegories.webp");
  assert.equal(atlas.status(),200);
  assert.match(atlas.headers()["content-type"],/image\/webp/);
  await portal.click();
  await page.getByRole("dialog",{name:"Novy · Invention"}).waitFor();
  assert.equal(await hall.isVisible(),true);
  await page.keyboard.press("Escape");
  await page.getByRole("dialog",{name:"Novy · Invention"}).waitFor({state:"hidden"});
  await page.getByRole("button",{name:"Open Council table portal"}).click();
  await page.getByRole("button", {name: "Convene Council", exact: true}).click();
  await page.getByLabel("Subject", {exact: true}).fill("What should I paint?");
  await page.getByRole("button", {name: "Convene · 1 AI request"}).click();
  await page.getByText("Make a small study.", {exact: true}).waitFor();
  await page.getByRole("button", {name: "Keep conversation"}).click();
  await page.getByText("Saved in this browser.").waitFor();
  await page.getByRole("button", {name: "Identity",exact:true}).click();
  await page.getByRole("img",{name:/standalone natal sigil/}).waitFor();
  await page.getByRole("heading",{name:"Seven principles"}).waitFor();
  assert.equal((await fetch(base+"/api/museum/sigil")).status,401);
  const sigil=await fetch(base+"/api/museum/sigil",withArtist(base,cookie));
  assert.equal(sigil.status,200);
  assert.match(sigil.headers.get("cache-control"),/private, no-store/);
  assert.equal(await page.getByRole("img",{name:/standalone natal sigil/}).evaluate(async img=>{await img.decode();return img.naturalWidth>0;}),true);
  await page.getByRole("button",{name:"Discovery",exact:true}).click();
  await page.getByRole("button",{name:"Curiosities & saved ideas"}).click();
  await page.getByRole("button", {name: "Collect",exact:true}).first().click();
  await page.getByRole("button", {name: "Treasures", exact: true}).click();
  await page.getByRole("button", {name: "Remove from collection"}).waitFor();
  await page.getByRole("button",{name:"Painting ideas"}).click();
  assert.equal(await page.getByRole("button",{name:"Keep concept"}).count(),3);
  await page.getByRole("button",{name:"Keep concept"}).first().click();
  await page.getByText("Kept in your cabinet on this browser.").waitFor();
  await page.getByRole("button",{name:"Reveal three more"}).click();
  await page.getByRole("button", {name: "Color & composition",exact:true}).click();
  await page.getByLabel("Composition",{exact:true}).selectOption("River");
  await page.getByRole("img",{name:"River color composition study"}).waitFor();
  await page.getByRole("button", {name: "Transmute"}).click();
  await page.getByRole("button", {name: "Retrospective",exact:true}).click();
  await page.getByRole("heading", {name: "Direct completed browser painting", exact: true}).waitFor();
  await page.setViewportSize({width:390,height:844});
  await page.getByRole("button", {name: "Discovery",exact:true}).click();
  await page.getByRole("button",{name:"Curiosities & saved ideas"}).click();
  await page.getByRole("button", {name: "Curiosities", exact: true}).click();
  await page.getByRole("heading", {name: "Phoenix", exact: true}).waitFor();
  console.log("PASS: preserved nine-window alignment, portrait atlas, compact Muse profile, Council, Dreaming Gallery, Observatory, Retrospective and mobile Curiosities.");
  assert.deepEqual(errors, []);
  console.log(
    "PASS: real browser reload, Eastern dates in Tokyo browser, shared month/agenda task edits, inventory links, six-day sale window, Facebook draft persistence, mobile width",
  );
} finally {
  await browser.close();
}
