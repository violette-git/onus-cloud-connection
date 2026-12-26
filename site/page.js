{
const $=(s,r=document)=>r.querySelector(s),$$=(s,r=document)=>[...r.querySelectorAll(s)],{Levels,FEEL,fit,signal,inks,needles,print}=VZ;
const LOOKS=[
 ["today","Today","What is live now. The five bars on the cover are a fixed loop: they don't hear the music."],
 ["signal","Signal","The time bar becomes the transmitter. Each sound leaves your place in the song as dots: bass low, treble high."],
 ["inks","Two inks","A radio wave over the time bar. Pink swings with the bass, yellow with the treble, and they slip apart on a kick."],
 ["needles","Needles","Two meters off the tape deck, beside the button. One for lows, one for highs, with a lamp on the loud parts."],
 ["print","Print","Two inks slip out from behind the cover: pink on bass, yellow on treble. In the app, pink dots climb the cover instead."]];
const VIEWS=[["web","Website"],["app","App"]];
const still=matchMedia("(prefers-reduced-motion: reduce)"),audio=$("#audio"),songs=SONGS.map(s=>({...s,lv:new Levels(s.levels)}));
const keep=(k,v)=>{try{if(v===undefined)return localStorage.getItem("vz-"+k);localStorage.setItem("vz-"+k,v)}catch{}return null};
let look=LOOKS.some(l=>l[0]===keep("look"))?keep("look"):"signal",view=keep("view")==="app"||(!keep("view")&&innerWidth<600)?"app":"web",song=songs[0],on=false,wake=0,last=0,base=0,stamp=0;
const PLAY="M7 4v16l13-8z",PAUSE="M6 4h4v16H6zM14 4h4v16h-4z",clock=s=>`${Math.floor(s/60)}:${String(Math.floor(s%60)).padStart(2,"0")}`;
const group=(id,list,get,set)=>{const el=$(id);el.innerHTML=list.map(([k,n])=>`<button type="button" id="${id.slice(1)}-${k}" data-k="${k}">${n}</button>`).join("");el.onclick=e=>{const k=e.target.closest("button")?.dataset.k;if(k){set(k);draw()}}};
group("#looks",LOOKS,0,k=>{look=k;keep("look",k)});
group("#songs",songs.map(s=>[s.id,s.station]),0,k=>{if(k===song.id)return;song=songs.find(s=>s.id===k);load();if(on)play()});
group("#views",VIEWS,0,k=>{view=k;keep("view",k)});
function load(){audio.src=song.id+".mp3";audio.loop=true;base=0;stamp=0}
function play(){on=true;audio.play().catch(()=>{on=false;draw()})}
$$(".go").forEach(b=>b.onclick=()=>{if(on){on=false;audio.pause()}else play();draw()});
audio.onpause=()=>{if(on&&!audio.ended&&document.visibilityState==="visible"&&audio.readyState>2){on=false;draw()}};
/* The player says where it is a few times a second; the clock fills in between. */
function now(ts){const a=audio.currentTime;if(audio.paused||Math.abs(base+(ts-stamp)/1000-a)>.09){base=a;stamp=ts}return Math.min(song.secs,base+(audio.paused?0:(ts-stamp)/1000))}
function draw(){
  document.body.dataset.look=look;document.documentElement.style.setProperty("--ink",song.ink);
  $("#web").hidden=view!=="web";$("#app").hidden=view!=="app";
  $$(".art").forEach(e=>{if(e.dataset.s!==song.id){e.innerHTML=song.plate;e.dataset.s=song.id}});
  $$(".title").forEach(e=>e.textContent=song.id==="host"?"Pepper is on the mic":song.title);$$(".station").forEach(e=>e.textContent=song.id==="host"?"Rush":song.station);
  $$(".by").forEach(e=>{if(e.dataset.h!==song.id){e.dataset.h=song.id;e.textContent=song.id==="host"?"AI host, between two songs":(e.closest("#web")?"by ":"")+"@funkfuture"}});
  const side=$$(".dial span");side[0].textContent=song.id==="host"?"Heavy":"Indie";side[1].textContent=song.id==="host"?"Beats":"Rush";
  for(const[id,cur]of[["looks",look],["songs",song.id],["views",view]])$$(`#${id} button`).forEach(b=>b.setAttribute("aria-pressed",b.dataset.k===cur));
  $("#says").textContent=(still.matches&&look!=="today"?"Your phone asks for less motion, so this stands still. ":"")+(look==="today"&&view==="app"?"What is live now in the app: a flat bar, and nothing that moves with the music.":LOOKS.find(l=>l[0]===look)[2]);
  $$("#web,#app").forEach(e=>e.classList.toggle("on",on));
  $$(".go").forEach(b=>{$("path",b).setAttribute("d",on?PAUSE:PLAY);$("span",b).textContent=on?"Pause":"Tune in"});
  const strip=look==="signal"||look==="inks";$(".web .strip").style.height=strip?"48px":"0";$(".app .strip").style.height=strip?(innerHeight<700?"24px":"36px"):"0";
  $(".melt").hidden=look!=="print";$(".web .needles").hidden=look!=="needles";$$(".slip").forEach(e=>e.style.visibility=look==="print"?"":"hidden");
  document.documentElement.style.setProperty("--pick",$(".pick").offsetHeight+"px")
}
let cost=0,count=0;
function frame(ts){
  requestAnimationFrame(frame);const dt=(ts-last)/1000;if(dt<.026)return;last=ts;
  const t=now(ts),sound=on&&!audio.paused&&audio.readyState>2;
  wake=still.matches?(on?1:0):Math.max(0,Math.min(1,wake+(sound?dt*3.2:-dt*2.6)));
  const p=t/song.secs,box=$(view==="web"?"#web":"#app"),s={t:still.matches?song.secs*.4:t,p,lv:song.lv,wake:wake*wake*(3-2*wake),dt,feel:FEEL[song.id],ink:view==="web"?"#ff5aa8":song.ink,rest:"#9a927f"};
  $(".bar i",box).style.width=p*100+"%";$(".at",box).textContent=clock(t)+(view==="web"?" of "+clock(song.secs):"");
  const l=$(".left",box)||$(".len",box);l.textContent=view==="web"?clock(song.secs-t)+" left":clock(song.secs);
  const a=performance.now();
  if(look==="signal")signal($(".strip",box),s);else if(look==="inks")inks($(".strip",box),s);else if(look==="needles")needles($(".needles",box),s);else if(look==="print")print(view==="web"?$("#webcover"):null,view==="app"?$(".melt"):null,s);
  cost+=performance.now()-a;count++;window.VZ.cost=()=>cost/count
}
addEventListener("resize",draw);still.addEventListener("change",draw);
load();draw();document.fonts?.ready.then(draw);requestAnimationFrame(frame);
}
