import { chromium } from "playwright-core"; import fs from "node:fs"; fs.mkdirSync("shots",{recursive:true});
const b=await chromium.launch({channel:"chrome"});const log=[];
const p=await b.newPage({viewport:{width:1316,height:850}});
if(fs.existsSync("site/covers.html")){await p.goto("http://localhost:8080/covers.html");await p.waitForLoadState("networkidle");log.push(JSON.stringify(await p.evaluate(()=>[...document.images].map(i=>[i.naturalWidth,i.naturalHeight]))));await p.screenshot({path:"shots/covers.png",fullPage:true});}
if(fs.existsSync("site/car.html")){for(const s of JSON.parse(fs.readFileSync("site/shots.json"))){const q=await b.newPage({viewport:{width:s.w,height:s.h},deviceScaleFactor:s.d??1});q.on("pageerror",e=>log.push("ERROR "+e.message));await q.goto("http://localhost:8080/car.html#"+s.hash);await q.waitForLoadState("networkidle");await q.waitForTimeout(400);await q.screenshot({path:`shots/${s.name}.png`});await q.close();}}
fs.writeFileSync("shots/log.txt",log.join("\n"));await b.close();
