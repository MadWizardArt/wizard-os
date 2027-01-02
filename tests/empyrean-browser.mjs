import {chromium} from "@playwright/test";
import assert from "node:assert/strict";
import {mkdir} from "node:fs/promises";
import {unlockBrowser} from "./artist-session.mjs";
const base=process.env.WIZARD_TEST_BASE_URL||"http://127.0.0.1:3000";
const browser=await chromium.launch({headless:true,...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH?{executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH}:{})});
try {
 const page=await browser.newPage({viewport:{width:1440,height:900},timezoneId:"America/New_York"});
 await unlockBrowser(page,base);
 await page.goto(base+"/empyrean");
 await page.getByRole("heading",{name:"The Empyrean",exact:true}).waitFor();
 assert.equal(await page.getByRole("button",{name:/^Filter by /}).count(),9);
 assert.equal(await page.getByRole("button",{name:"Discovery",exact:true}).count(),0);
 const title="Browser knowledge "+crypto.randomUUID().slice(0,8);
 await page.getByRole("button",{name:"Import knowledge",exact:true}).first().click();
 const dialog=page.getByRole("dialog",{name:"Import knowledge"});
 await dialog.getByLabel("Knowledge JSON").fill(JSON.stringify({title,content:"A preserved conversation excerpt.",kind:"conversation",tags:["studio"],museIds:["novy"],sources:[{label:"Browser conversation",date:"2027-01-02"}]}));
 await dialog.getByRole("button",{name:"Import entries"}).click();
 await dialog.getByRole("heading",{name:"Knowledge saved"}).waitFor();
 await dialog.getByRole("button",{name:"Done"}).click();
 const screenshotDir=process.env.EMPYREAN_SCREENSHOTS;
 if(screenshotDir){
   await mkdir(screenshotDir,{recursive:true});
   await page.getByRole("button",{name:title,exact:true}).click();
   await page.getByRole("heading",{name:title,exact:true}).waitFor();
   await page.screenshot({path:screenshotDir+"/atlas.png",fullPage:true});
 }
 await page.getByRole("button",{name:"Encyclopedia",exact:true}).click();
 await page.getByRole("searchbox",{name:"Search the encyclopedia"}).fill(title);
 await page.getByRole("button",{name:new RegExp(title)}).click();
 const detail=page.getByRole("complementary",{name:"Knowledge entry"});
 await detail.getByRole("heading",{name:title,exact:true}).waitFor();
 await detail.getByText(/Browser conversation/).waitFor();
 await page.reload();
 await page.getByRole("button",{name:"Encyclopedia",exact:true}).click();
 await page.getByRole("searchbox",{name:"Search the encyclopedia"}).fill(title);
 await page.getByRole("button",{name:new RegExp(title)}).waitFor();
 await page.setViewportSize({width:390,height:844});
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1),"No mobile horizontal overflow");
 await page.getByRole("button",{name:new RegExp(title)}).click();
 await detail.getByRole("heading",{name:title,exact:true}).waitFor();
 if(screenshotDir)await page.screenshot({path:screenshotDir+"/mobile.png",fullPage:true});
 await detail.getByRole("button",{name:"Archive",exact:true}).click();
 await detail.getByRole("button",{name:"Archive",exact:true}).last().click();
 await page.getByLabel("Archived",{exact:true}).check();
 await page.getByRole("button",{name:new RegExp(title)}).waitFor();
 console.log("Empyrean browser: import, atlas, search, reload persistence, responsive encyclopedia and archive passed.");
}finally{await browser.close();}
