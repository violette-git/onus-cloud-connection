import {measure,RATE,FPS} from "./site/measure.mjs";import {execFileSync} from "node:child_process";import fs from "node:fs";
fs.mkdirSync("shots",{recursive:true});const L=[];const say=s=>{console.log(s);L.push(s)};
const env=Object.fromEntries([...fs.readFileSync(".env.production","utf8").matchAll(/^([A-Z_]+)=(.*)$/gm)].map(m=>[m[1],m[2].trim()]));
const dec=(b,...f)=>{const o=execFileSync("ffmpeg",["-v","error",...f,"-i","pipe:0","-ac","1","-ar",String(RATE),"-f","f32le","-"],{input:b,maxBuffer:1e9});return new Float32Array(o.buffer.slice(o.byteOffset,o.byteOffset+o.length))};
const env_=d=>{const r=[];for(let f=0;f<d.length/6;f++){let s=[0,0,0];for(let k=0;k<6;k++){s[k>>1]+=(d[f*6+k]&15)+(d[f*6+k]>>4)}r.push(s)}return r};
const B="https://radio.onus.social";
try{
const segs=new Map();let base="",init=null;
for(let round=0;round<3;round++){
 const m=await(await fetch(B+"/hls/master.m3u8",{cache:"no-store"})).text();const v=m.split("\n").filter(l=>l&&!l.startsWith("#"));let pl=m,u=B+"/hls/master.m3u8";
 if(!m.includes("#EXTINF")){u=new URL(v.at(-1),u).href;pl=await(await fetch(u)).text()}
 if(!round)say(pl.slice(0,500));
 let pdt=null,dur=0;for(const l of pl.split("\n")){if(l.startsWith("#EXT-X-MAP"))init=new URL(l.match(/URI="([^"]+)/)[1],u).href;if(l.startsWith("#EXT-X-PROGRAM-DATE-TIME:"))pdt=Date.parse(l.slice(25));if(l.startsWith("#EXTINF:"))dur=parseFloat(l.slice(8));if(l&&!l.startsWith("#")){const k=new URL(l.trim(),u).href;if(!segs.has(k))segs.set(k,{pdt,dur});if(pdt)pdt+=dur*1000}}
 if(round<2)await new Promise(r=>setTimeout(r,14000));
}
const HIST=[["189bad16-9f52-4a76-b896-3458b4a4dd30","Moons Blanket",1798316197056]];
const list=[...segs].sort((a,b)=>a[1].pdt-b[1].pdt);say(list.length+" segments, "+((list.at(-1)[1].pdt-list[0][1].pdt)/1000)+" s");
const runs=[];for(const[k,v]of list){const r=await fetch(k);if(!r.ok){say("segment "+r.status);continue}const last=runs.at(-1);if(last&&Math.abs(last.end-v.pdt)<150){last.b.push(Buffer.from(await r.arrayBuffer()));last.end=v.pdt+v.dur*1000}else runs.push({from:v.pdt,end:v.pdt+v.dur*1000,b:[Buffer.from(await r.arrayBuffer())]})}
say(runs.map(r=>new Date(r.from).toISOString()+" "+((r.end-r.from)/1000).toFixed(1)+"s").join(" | "));
for(const run of runs){const pcm=dec(Buffer.concat(run.b),"-f","mpegts");say("decoded "+(pcm.length/RATE).toFixed(1)+" s");if(pcm.length<RATE*7)continue;
const S=env_(measure(pcm)),t0=run.from;
for(const[id,title,started_at]of HIST){const h={title,started_at};const F=env_(new Uint8Array(await(await fetch(`https://raw.githubusercontent.com/violette-git/onus-cloud-connection/song-levels/${id.slice(0,2)}/${id}`)).arrayBuffer()));let best=[-9,0],n=S.length;
 for(let off=-n;off<F.length;off++){let c=0,cnt=0;for(let b=0;b<3;b++){let x=0,y=0,xy=0,xx=0,yy=0,m=0;for(let i=0;i<n;i++){const f=F[i+off];if(!f)continue;x+=S[i][b];y+=f[b];xy+=S[i][b]*f[b];xx+=S[i][b]**2;yy+=f[b]**2;m++}if(m<Math.min(120,n*.9))continue;c+=(m*xy-x*y)/Math.sqrt((m*xx-x*x)*(m*yy-y*y)+1e-9);cnt++}if(cnt&&c/cnt>best[0])best=[c/cnt,off]}
 const said=(t0-h.started_at)/1000;say(`${h.title}: match ${best[0].toFixed(3)}, stream begins ${(best[1]/FPS).toFixed(2)} s into the song, started_at says ${said.toFixed(2)} s, difference ${(best[1]/FPS-said).toFixed(2)} s`);
}}}catch(e){say("ERROR "+e.stack)}
fs.writeFileSync("shots/align.txt",L.join("\n"));
