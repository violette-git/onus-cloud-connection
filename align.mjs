import {measure,RATE,FPS} from "./site/measure.mjs";import {execFileSync} from "node:child_process";import fs from "node:fs";
fs.mkdirSync("shots",{recursive:true});const L=[];const say=s=>{console.log(s);L.push(s)};
const env=Object.fromEntries([...fs.readFileSync(".env.production","utf8").matchAll(/^([A-Z_]+)=(.*)$/gm)].map(m=>[m[1],m[2].trim()]));
const dec=b=>{const o=execFileSync("ffmpeg",["-v","error","-i","pipe:0","-ac","1","-ar",String(RATE),"-f","f32le","-"],{input:b,maxBuffer:1e9});return new Float32Array(o.buffer.slice(o.byteOffset,o.byteOffset+o.length))};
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
const now=await(await fetch(B+"/now",{cache:"no-store"})).json();
const list=[...segs].sort((a,b)=>a[1].pdt-b[1].pdt);say(list.length+" segments, "+((list.at(-1)[1].pdt-list[0][1].pdt)/1000)+" s");
const parts=[];if(init)parts.push(Buffer.from(await(await fetch(init)).arrayBuffer()));for(const[k]of list)parts.push(Buffer.from(await(await fetch(k)).arrayBuffer()));
const pcm=dec(Buffer.concat(parts));say("decoded "+(pcm.length/RATE).toFixed(1)+" s");
const S=env_(measure(pcm)),t0=list[0][1].pdt;
for(const h of now.history.slice(-3).concat([{song_id:now.song_id,title:now.title+" (starts_ms)",started_at:now.starts_ms}])){if(!h.song_id)continue;
 const r=await(await fetch(`${env.VITE_SUPABASE_URL}/rest/v1/radio_tracks?select=r2_key&status=eq.active&song_id=eq.${h.song_id}`,{headers:{apikey:env.VITE_SUPABASE_PUBLISHABLE_KEY}})).json();if(!r[0])continue;
 const a=await fetch("https://onus.social/radio/audio/"+r[0].r2_key.replace(/^radio\//,""));if(!a.ok){say("audio "+a.status);continue}
 const F=env_(measure(dec(Buffer.from(await a.arrayBuffer()))));let best=[-9,0],n=S.length;
 for(let off=-n;off<F.length;off++){let c=0,cnt=0;for(let b=0;b<3;b++){let x=0,y=0,xy=0,xx=0,yy=0,m=0;for(let i=0;i<n;i++){const f=F[i+off];if(!f)continue;x+=S[i][b];y+=f[b];xy+=S[i][b]*f[b];xx+=S[i][b]**2;yy+=f[b]**2;m++}if(m<120)continue;c+=(m*xy-x*y)/Math.sqrt((m*xx-x*x)*(m*yy-y*y)+1e-9);cnt++}if(cnt&&c/cnt>best[0])best=[c/cnt,off]}
 const said=(t0-h.started_at)/1000;say(`${h.title}: match ${best[0].toFixed(3)}, stream begins ${(best[1]/FPS).toFixed(2)} s into the song, started_at says ${said.toFixed(2)} s, difference ${(best[1]/FPS-said).toFixed(2)} s`);
}}catch(e){say("ERROR "+e.stack)}
fs.writeFileSync("shots/align.txt",L.join("\n"));
