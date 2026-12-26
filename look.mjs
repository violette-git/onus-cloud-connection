import { chromium } from "playwright-core"; import fs from "node:fs"; fs.mkdirSync("shots",{recursive:true});
const b=await chromium.launch({channel:"chrome",args:["--autoplay-policy=no-user-gesture-required"]});
const log=[];
async function run(name,vp,jobs,opt={}){
  const c=await b.newContext({viewport:vp,deviceScaleFactor:opt.dpr??2,reducedMotion:opt.still?"reduce":"no-preference"});const p=await c.newPage();
  p.on("pageerror",e=>log.push(name+" ERROR "+e.message));p.on("console",m=>m.type()==="error"&&log.push(name+" "+m.text()));
  await p.goto("http://localhost:8080/");await p.waitForTimeout(500);
  if(opt.slow){const s=await c.newCDPSession(p);await s.send("Emulation.setCPUThrottlingRate",{rate:opt.slow})}
  for(const[song,view,look,at]of jobs){
    await p.click("#songs-"+song);await p.click("#views-"+view);await p.click("#looks-"+look);
    const go=p.locator((view==="web"?"#web":"#app")+" .go");
    if(!(await p.evaluate(()=>!document.querySelector("#audio").paused)))await go.click();
    await p.evaluate(t=>{document.querySelector("#audio").currentTime=t},at);await p.waitForTimeout(opt.slow?2500:900);
    await p.screenshot({path:`shots/${name}-${view}-${look}-${song}.png`});
    const m=await p.evaluate(()=>({wide:document.documentElement.scrollWidth-innerWidth,cost:+VZ.cost().toFixed(2),t:document.querySelector("#audio").currentTime}));
    log.push(`${name} ${view} ${look} ${song} ${JSON.stringify(m)}`);
  }
  await c.close();
}
const all=v=>["today","signal","inks","needles","print"].map((l,i)=>["heavy",v,l,14.3+i*3.1]);
await Promise.all([
  run("desk",{width:1180,height:900},[...all("web"),["drift","web","signal",40],["drift","web","inks",40]],{dpr:1}),
  run("phone",{width:384,height:832},[...all("web"),...all("app"),["beats","app","signal",30]]),
  run("cover",{width:360,height:300},[["heavy","app","signal",20],["heavy","web","signal",20]]),
  run("open",{width:768,height:830},[["heavy","app","signal",20],["heavy","web","needles",20]],{dpr:1}),
  run("still",{width:384,height:832},[["heavy","web","signal",20]],{still:true}),
]);
await run("slow",{width:384,height:832},[["heavy","app","signal",20],["heavy","app","inks",20],["heavy","app","needles",20],["heavy","app","print",20]],{slow:4,dpr:3});
fs.writeFileSync("shots/log.txt",log.join("\n"));console.log(log.join("\n"));await b.close();
