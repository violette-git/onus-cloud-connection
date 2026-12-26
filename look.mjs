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
  run("phone",{width:384,height:832},[...all("web"),["heavy","app","signal",18],["heavy","app","needles",24],["heavy","app","print",24],["beats","app","inks",30],["drift","web","signal",44],["host","web","signal",2],["host","app","signal",2]]),
  run("cover",{width:360,height:300},[["heavy","app","signal",20],["heavy","web","signal",20]]),
  run("open",{width:768,height:830},[["heavy","app","signal",20],["heavy","web","needles",20]],{dpr:1}),
  run("still",{width:384,height:832},[["heavy","web","signal",20]],{still:true}),
]);

{const p=await b.newPage();await p.goto("http://localhost:8080/");
log.push("browser vs ahead-of-time levels: "+await p.evaluate(async()=>{const {measure,RATE}=await import("/measure.mjs");const buf=await(await fetch("host.mp3")).arrayBuffer();const o=new OfflineAudioContext(1,RATE,RATE);const a=await o.decodeAudioData(buf);const x=measure(a.getChannelData(0));const y=Uint8Array.from(atob(SONGS[3].levels),c=>c.charCodeAt(0));const e=d=>{const r=[];for(let f=0;f<d.length/6;f++){let s=0;for(let k=0;k<6;k++)s+=(d[f*6+k]&15)+(d[f*6+k]>>4);r.push(s)}return r};const A=e(x),B=e(y);const c=l=>{let sa=0,sb=0,sab=0,saa=0,sbb=0,n=0;for(let i=5;i<Math.min(A.length,B.length)-5;i++){const u=A[i],v=B[i+l];sa+=u;sb+=v;sab+=u*v;saa+=u*u;sbb+=v*v;n++}return((n*sab-sa*sb)/Math.sqrt((n*saa-sa*sa)*(n*sbb-sb*sb))).toFixed(3)};return [-2,-1,0,1,2].map(l=>l*50+"ms:"+c(l)).join(" ")}));}
fs.writeFileSync("shots/log.txt",log.join("\n"));console.log(log.join("\n"));await b.close();
