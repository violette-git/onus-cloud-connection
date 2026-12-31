/*
 * ONUS Kids (/kids): the player a child uses, and the page where a parent chooses what may play.
 *
 * It stands apart from the rest of ONUS on purpose: no sign-in, no messages, no links out of the player, no counting and no
 * other website's files. It asks ONUS for one thing, the list of songs an owner has said OK to (kids_list), and sends one thing,
 * a parent's report of a song (kids_report). The age group, topics, hidden songs and the code stay on this phone.
 */
{
const SB="https://lskrhgtxospgnjucjtdp.supabase.co",KEY="sb_publishable_lmoWel7GD5zgg_wYZwP_1Q_S_cPRvOJ",STORE="onus-kids";
const $=s=>document.querySelector(s),esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const{art,ink}=window.KidsArt;
const AGES=["5 and under","6 to 8","9 to 12"],UP=["everyone","6 and up","9 and up"];
const SETS={all:"All",dance:"Dance",sing:"Sing",quiet:"Quiet",bed:"Bedtime"};
const LEVEL={ai_generated:"AI",ai_core:"AI+Human",ai_production:"Human+AI",no_ai:"Human"};
/* each topic: its name, and what each age group gets when it "fits age" */
const TOPICS={
 love:["Love and crushes",["Family and friends only","A crush","Dating, a first kiss"]],
 words:["Rude words",["None","Mild, like \u201cdumb\u201d","Mild ones, rarely"]],
 drink:["Drinking, smoking, drugs",["None","None","A passing mention"]],
 fight:["Fighting and weapons",["None","Cartoon style","Mild"]],
 scary:["Scary or very sad",["None","Only if it ends with hope","Only if it ends with hope"]],
 faith:["Faith",["You decide","You decide","You decide"]]
};
const T=Object.keys(TOPICS);
const REASONS={grown_up:"Too grown-up for kids",sexual:"Sexual content",swearing:"Strong swearing",hate:"Hate",self_harm:"Self-harm",cover:"The title or cover isn't right",words:"The words don't match the song",other:"Something else"};

/* what this phone remembers */
const fresh=()=>({v:1,set:"all",words:false,done:false,kid:{age:0,topics:{love:0,words:0,drink:0,fight:0,scary:0,faith:-1},hide:[],mute:[],only:false,picks:[],timer:0,vol:70,code:""}});
let S;try{S=JSON.parse(localStorage.getItem(STORE));if(!S||S.v!==1||!S.kid)S=fresh()}catch(e){S=fresh()}
let view=S.kid.code?"child":"parent",songs=[],state="loading",reporting=null,remembers=true;
const save=()=>{try{localStorage.setItem(STORE,JSON.stringify(S))}catch(e){remembers=false}};
const ask=(fn,body)=>fetch(`${SB}/rest/v1/rpc/${fn}`,{method:"POST",headers:{apikey:KEY,"content-type":"application/json"},body:JSON.stringify(body||{}),credentials:"omit",referrerPolicy:"no-referrer"}).then(r=>{if(!r.ok)throw Error(r.status);return r.text()}).then(t=>t?JSON.parse(t):null);
const load=()=>ask("kids_list").then(d=>{state=d.open?"ready":"closed";songs=(d.songs||[]).filter(s=>/^radio\/[0-9a-z._-]+$/i.test(s.audio||""));if(!songs.some(s=>s.id===A.id)&&A.id){stop();A.id=null}},()=>{if(state!=="ready")state="lost"}).then(()=>{if(!A.on||view==="parent")render()});

/* what a child can hear: OK'd by ONUS, right age, right topics, nothing hidden */
const by=id=>songs.find(s=>s.id===id);
const fits=s=>{const k=S.kid;if(s.topics.some(t=>!(k.topics[t]>=0)))return false;
 return s.age<=k.age||(s.age===k.age+1&&s.topics.length>0&&s.topics.every(t=>k.topics[t]>0))};
const plays=s=>fits(s)&&!S.kid.hide.includes(s.id)&&(S.kid.only?S.kid.picks.includes(s.id):!S.kid.mute.includes(s.artist_id));
const list=()=>songs.filter(s=>plays(s)&&(S.set==="all"||s.sets.includes(S.set)));

const cv=s=>`<span class="cv">${art(s)}</span>`;
const MARK=`<svg viewBox="0 0 620 667" aria-hidden="true"><path fill="currentColor" d="M100 0H415C300 10 230 140 203 320C195 370 150 405 100 405C45 405 0 360 0 305V100C0 45 45 0 100 0ZM520 667H205C320 657 390 527 417 347C425 297 470 262 520 262C575 262 620 307 620 362V567C620 622 575 667 520 667Z"/></svg>`;
const lockup=()=>`<div class="lock">${MARK}<span><b>ONUS</b><i>Kids</i></span></div>`;
const I=(d,x="")=>`<svg viewBox="0 0 32 32" aria-hidden="true" ${x}>${d}</svg>`;
const IC={play:I('<path d="M8 4.5q0-2 2-1l17 11q1.6 1.5 0 3l-17 11q-2 1-2-1z" fill="currentColor"/>'),pause:I('<path d="M7 4h6v24H7zM19 4h6v24h-6z" fill="currentColor"/>'),next:I('<path d="M7 6l15 10L7 26zM26 6v20" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"/>'),prev:I('<path d="M25 6L10 16l15 10zM6 6v20" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"/>'),lock:I('<path d="M6 14h20v14H6zM10 14V9a6 6 0 0 1 12 0v5" fill="none" stroke="currentColor" stroke-width="3"/>','class="pl"')};
const EQ='<span class="eq"><i></i><i></i><i></i></span>';

/* the song file, played by the browser itself */
const A={el:new Audio(),id:null,on:false};
A.el.preload="none";
const vol=()=>{A.el.volume=S.kid.vol/100};
vol();const setsVolume=Math.abs(A.el.volume-S.kid.vol/100)<.02;
const pos=()=>A.el.duration>0?Math.min(1,A.el.currentTime/A.el.duration):0;
const len=s=>A.id===s.id&&A.el.duration>0&&isFinite(A.el.duration)?A.el.duration:(s.ms||0)/1000;
const stop=()=>{A.on=false;A.el.pause()};
const start=id=>{const s=by(id);if(!s)return;if(A.id!==id){A.id=id;A.el.src=`/radio/audio/${s.audio.replace(/^radio\//,"")}`}A.on=true;vol();
 A.el.play().catch(e=>{if(e.name==="AbortError"||A.id!==id)return;A.on=false;render();if(e.name!=="NotAllowedError")toast("That song didn't load. Try another one.")});
 try{navigator.mediaSession.metadata=new MediaMetadata({title:s.title,artist:s.artist,album:"ONUS Kids"})}catch(e){}
 requestAnimationFrame(tick)};
const toggle=id=>{A.on&&A.id===id?stop():start(id)};
A.el.addEventListener("ended",()=>{A.on=false;const l=list(),i=l.findIndex(s=>s.id===A.id);A.el.currentTime=0;if(view==="child"&&i>=0&&i<l.length-1){hit=true;start(l[i+1].id)}else ended=true;render()});
A.el.addEventListener("pause",()=>{if(A.on&&!A.el.ended){A.on=false;render()}});
A.el.addEventListener("playing",()=>{if(!A.on){A.on=true;render()}});
/* in the Android app, whatever ONUS was playing stops here: it plays outside this page and a child could hear it */
try{const p=window.Capacitor&&Capacitor.Plugins&&Capacitor.Plugins.OnusPlayer;if(p){const no=()=>{};p.stopRadio().then(no,no);p.stop().then(no,no)}}catch(e){}
try{for(const[k,f]of[["play",()=>{const s=cur();s&&start(s.id);render()}],["pause",()=>{stop();render()}],["nexttrack",()=>step(1)],["previoustrack",()=>step(-1)]])navigator.mediaSession.setActionHandler(k,f)}catch(e){}

/* the sleep timer: daylight turns to ONUS black near the end, then the music stops until a grown-up comes back */
let sleepAt=0,sleepLen=0,dim=false,ended=false,hit=false,last=null,drag=false;
const mmss=t=>`${Math.floor(t/60)}:${String(Math.floor(t%60)).padStart(2,"0")}`;
const paint=()=>{const k=$("#seek"),s=k&&cur();if(!s)return;const p=A.id===s.id?pos():0;if(!drag)k.value=p*1000;k.style.setProperty("--p",drag?k.value/1000:p);$("#t0").textContent=mmss(p*len(s));$("#t1").textContent=mmss(len(s))};
const tick=()=>{paint();if(A.on)requestAnimationFrame(tick)};
setInterval(()=>{if(!sleepAt)return;const left=sleepAt-Date.now();if(left<=0){sleepAt=0;dim=false;S.done=true;stop();render()}else if(!dim&&left<Math.max(sleepLen*.2,12e3)){dim=true;$(".kid")?.classList.add("night");$("meta[name=theme-color]").content="#0e0d0b"}},1000);
const setTimer=()=>{sleepLen=S.kid.timer*6e4;sleepAt=S.kid.timer?Date.now()+sleepLen:0;dim=false};
if(view==="child"&&S.kid.timer)setTimer();

const cur=()=>{const l=list();return l.find(s=>s.id===A.id)||l[0]};
const child=()=>{
 if(S.done)return`<div class="kid night bye">${lockup()}<h1>Good night</h1><p style="font-size:19px">The music is done for today.</p><button class="btn" data-a="gate">Grown-ups</button></div>`;
 const l=list(),s=cur(),playing=A.on&&s&&A.id===s.id,mine=songs.filter(plays),h=hit&&!!last&&s&&last.id!==s.id,was=last,bk=h&&l.findIndex(x=>x.id===was.id)>l.indexOf(s);hit=false;last=s||null;
 const sets=Object.entries(SETS).filter(([k])=>k==="all"||k===S.set||mine.some(x=>x.sets.includes(k)));
 const none=state==="loading"?["One moment","Getting the songs."]:state==="lost"?["No internet","Kids needs the internet to play."]:state==="closed"?["Kids is resting","Come back a little later."]:mine.length?["No songs here yet","Try another kind above."]:["No songs here yet","Ask a grown-up to pick some."];
 return`<div class="kid ${s?"two":"one"} ${S.set==="bed"||dim?"night":""} ${playing?"on":""} ${h?"hit":""} ${bk?"back":""}" style="--ink:${s?ink(s):"var(--acid)"};--ink0:${s?ink(h?was:s):"var(--acid)"}">
 <section class="now" aria-label="Now playing"><div class="wash pad">${lockup()}<button data-a="gate">${IC.lock}Grown-ups</button></div>
 ${s?`<div class="art">${h&&!S.words?`<span>${art(was)}</span>`:""}<span class="new">${art(s)}</span>${S.words?`<div class="words" tabindex="0" role="region" aria-label="The words">${s.words?s.words.split("\n").map(x=>`<span>${esc(x)||"&nbsp;"}</span>`).join(""):"<span>No words in this one</span>"}</div>`:""}</div>
 <div class="info pad"><div class="name" role="status">${ended?"That's all of them":esc(s.title)}</div><div class="who">${ended?"Press play to go again.":`${esc(s.artist)}${LEVEL[s.level]?`<span class="tag">${LEVEL[s.level]}</span>`:""}`}</div>
 <div class="seek"><span id="t0">0:00</span><input type="range" id="seek" min="0" max="1000" value="0" aria-label="Place in the song"><span id="t1">0:00</span></div>
 <div class="keys"><span></span><button class="prev" data-a="kprev" aria-label="Song before">${IC.prev}</button><button class="play" data-a="kplay" aria-label="${playing?"Pause":"Play"}">${playing?IC.pause:IC.play}</button><button data-a="knext" aria-label="Next song">${IC.next}</button><button class="w" data-a="words" aria-pressed="${!!S.words}">Words</button></div></div>`:""}</section>
 <section class="list pad">${mine.length?`<div class="sets" role="group" aria-label="Kinds of songs">${sets.map(([k,t])=>`<button data-a="set" data-k="${k}" aria-pressed="${S.set===k}">${t}</button>`).join("")}</div>`:""}
 ${l.length?`<ul class="sg g${S.kid.age}">${l.map(x=>`<li class="${x.id===s.id?"cur":""}"><button data-a="ktile" data-k="${esc(x.id)}">${cv(x)}<span><span class="t">${esc(x.title)}</span><small>${esc(x.artist)}</small></span>${EQ}</button></li>`).join("")}</ul>`:`<div class="none"><h2>${none[0]}</h2><p>${none[1]}</p>${state==="lost"?'<button class="kbtn" data-a="again">Try again</button>':""}</div>`}</section></div>`};

const pick=(name,opts,val,cls="")=>`<div class="seg ${cls}" role="radiogroup" aria-label="${name}">${opts.map(([v,t])=>`<label><input type="radio" name="${name}" id="${name}-${v}" value="${v}" ${String(v)===String(val)?"checked":""}><span>${t}</span></label>`).join("")}</div>`;
const about=s=>`${esc(s.artist)}<br>For ${UP[s.age]}${s.topics.length?`, has ${s.topics.map(t=>TOPICS[t][0].toLowerCase()).join(", ")}`:""}`;
const parent=()=>{
 const k=S.kid,g=k.age,pool=songs.filter(fits),n=songs.filter(plays).length,ready=state==="ready";
 return`<div class="pad top"><div class="in topin">${lockup()}<a class="txt" href="/">Back to ONUS</a></div></div>
 <div class="pad"><div class="in"><div class="head"><h1>${!ready?state==="loading"?"One moment":state==="lost"?"No internet":"Kids is closed for now":songs.length?`Your child hears ${n===1?"1 song":n+" songs"}`:"The first songs are on their way"}</h1><p>${!ready?state==="lost"?'Kids couldn\'t reach ONUS. <button class="txt" data-a="again">Try again</button>':state==="closed"?"Your choices are kept for when it opens.":"":songs.length?"A person at ONUS listened to every one and said OK. Your child needs no account, and can't message anyone here.":"A person at ONUS listens to every song and says OK before it plays here. You can set your choices now."}</p></div>
 <div class="split"><div class="stick">${songs.length?`<div class="wall" style="margin-top:0" aria-hidden="true">${songs.slice(0,40).map(s=>`<div class="${plays(s)?"":"no"}">${cv(s)}</div>`).join("")}</div>`:""}
 <div class="row" ${songs.length?'style="margin-top:24px"':""}><button class="btn go" data-a="tochild">Hand it over</button><button class="btn" data-a="newcode">${k.code?"Change the code":"Make a code"}</button></div><p style="margin-top:14px;color:var(--mut)">They need your code to come back here. ${remembers?"Your choices stay on this device. ONUS never gets them.":"This browser won't let Kids remember your choices, so they last until you close it."}</p></div>
 <div>
 <section class="sect"><h2>Age group</h2><p>That's all Kids asks. No name, no birthday.</p>${pick("age",AGES.map((t,i)=>[i,t]),g,"big")}</section>
 <section class="sect"><h2>What songs can be about</h2><p>Each line starts at what fits ${AGES[g]}.</p><ul class="rows">${T.map(t=>`<li class="top6"><div><h3>${TOPICS[t][0]}</h3><small>${TOPICS[t][1][g]}</small></div>${pick("t-"+t,[[-1,"Never"],[0,t==="faith"?"Allow":"Fits age"],...(g<2&&t!=="faith"?[[1,"Up to "+["8","12"][g]]]:[])],k.topics[t])}</li>`).join("")}</ul><p>Sexual content, strong swearing, hate and self-harm are never allowed in Kids, whatever you choose.</p></section>
 ${songs.length?`<section class="sect"><h2>Songs</h2><label class="sl"><input class="sw" type="checkbox" id="only" ${k.only?"checked":""}>Only play songs I pick</label>
 <ul class="rows">${pool.map(s=>{const m=k.mute.includes(s.artist_id),off=k.only?!k.picks.includes(s.id):k.hide.includes(s.id)||m;return`<li class="song ${off?"dim":""}"><button class="try" data-a="try" data-k="${esc(s.id)}" aria-label="${A.on&&A.id===s.id?"Pause":"Listen to"} ${esc(s.title)}">${cv(s)}<b>${A.on&&A.id===s.id?IC.pause:IC.play}</b></button><div><h3>${esc(s.title)}</h3><small>${m&&!k.only?"You hid this artist":about(s)}</small></div><div class="row" style="flex-wrap:nowrap;gap:4px"><input class="sw" type="checkbox" data-c="${k.only?"picks":"show"}" data-k="${esc(s.id)}" id="pk-${esc(s.id)}" ${off?"":"checked"} ${m&&!k.only?"disabled":""} aria-label="Play ${esc(s.title)}"><details class="more"><summary aria-label="More for ${esc(s.title)}">...</summary><div>${k.only?"":`<button class="txt" data-a="mute" data-k="${esc(s.id)}">${m?"Show":"Hide"} everything by ${esc(s.artist)}</button>`}<button class="txt" data-a="report" data-k="${esc(s.id)}">Report this song</button></div></details></div>
 ${reporting===s.id?`<form class="wide rep" data-k="${esc(s.id)}"><label for="why">What's wrong with it?</label><div class="row" style="flex-wrap:nowrap"><select id="why">${Object.entries(REASONS).map(([v,t])=>`<option value="${v}">${t}</option>`).join("")}</select><button class="btn go">Send</button></div><button type="button" class="txt" data-a="unreport">Cancel</button></form>`:""}</li>`}).join("")||"<li>No songs fit these choices yet.</li>"}</ul></section>`:""}
 <section class="sect"><h2>Sleep timer</h2><p>It starts when you hand it over. The page turns from day to night near the end, then the music stops until you come back.</p>${pick("timer",[[0,"Off"],[15,"15 min"],[30,"30"],[60,"60"]],k.timer)}</section>
 <section class="sect"><h2>Loudest it can go</h2>${setsVolume?`<input type="range" class="vol" id="vol" min="10" max="100" step="5" value="${k.vol}" style="--v:${k.vol}" aria-label="Loudest it can go"><p id="volt">${k.vol}% of the device's volume</p>`:"<p>On an iPhone or iPad, only the volume buttons change how loud it is. Settings, then Sounds, can set a limit for headphones.</p>"}</section>
 <section class="sect"><h2>Keep them on this page</h2><p>Kids can't lock a phone, so use the phone's or tablet's own lock.</p><p style="color:var(--paper);margin-top:12px"><b>Android:</b> turn on App pinning in the security settings, then pin ONUS or your browser.</p><p style="color:var(--paper);margin-top:8px"><b>iPhone:</b> turn on Guided Access in Accessibility, then triple-click the side button.</p></section>
 </div></div></div></div>`};

const render=()=>{const f=document.activeElement?.id,sx=$(".sets")?.scrollLeft,wy=hit?0:$(".words")?.scrollTop;$("#app").innerHTML=view==="child"?child():parent();
 $("meta[name=theme-color]").content=view==="child"&&!S.done&&S.set!=="bed"&&!dim&&cur()?ink(cur()):"#0e0d0b";document.title=view==="child"?"ONUS Kids":"ONUS Kids, for parents";
 if(sx&&$(".sets"))$(".sets").scrollLeft=sx;if(wy&&$(".words"))$(".words").scrollTop=wy;if(f)document.getElementById(f)?.focus({preventScroll:true});paint();save()};
const go=v=>{stop();view=v;ended=false;reporting=null;if(v==="child")S.done=false;render();scrollTo(0,0);if(v==="child")hold()};

let tt=0;
const toast=t=>{clearTimeout(tt);$("#toast").innerHTML=`<span>${esc(t)}</span><button data-a="shut">OK</button>`;$("#toast").hidden=false;tt=setTimeout(()=>$("#toast").hidden=true,7000)};

/* The parent's code. Five wrong tries mean a wait, also after the page is opened again. Forgot it: a sum, and everything starts over at the strictest choices. */
const G={mode:"",buf:"",first:"",bad:0,msg:"",then:null,sum:[0,0]};
const until=()=>S.wait||0;
const gate=(mode,then)=>{Object.assign(G,{mode,buf:"",first:"",msg:"",then});gdraw();if(!$("#gate").open)$("#gate").showModal()};
const need=()=>G.mode==="sum"?String(G.sum[0]*G.sum[1]).length:4;
const gdraw=()=>{const wait=Math.ceil((until()-Date.now())/1000),h=wait>0,n=need();
 $("#gate").className=G.msg&&!G.buf?"no2":"";$("#gate").innerHTML=`<h2 id="gt">${G.mode==="new"?(G.first?"Type it once more":"Make a 4-number code"):G.mode==="sum"?`${G.sum[0]} times ${G.sum[1]}`:"Grown-ups only"}</h2><p>${h?`Too many tries. Wait ${wait} seconds.`:G.msg||(G.mode==="new"?"Your child will need it to leave the player. Don't use your phone's or bank's code.":G.mode==="sum"?"The answer starts Kids over, with a new code and the strictest choices.":"Type your code.")}</p><div class="dots" aria-label="${G.buf.length} of ${n}">${[...Array(n)].map((_,i)=>`<i class="${i<G.buf.length?"f":""}">${G.mode==="sum"?G.buf[i]||"":""}</i>`).join("")}</div>
 <div class="pad9">${[1,2,3,4,5,6,7,8,9].map(d=>`<button data-a="num" data-k="${d}" ${h?"disabled":""}>${d}</button>`).join("")}<button class="x" data-a="gx">Back</button><button data-a="num" data-k="0" ${h?"disabled":""}>0</button><button class="x" data-a="gdel">Delete</button></div>${G.mode==="ask"?`<button class="txt fg" data-a="forgot">Forgot the code?</button>`:""}`;
 if(h)setTimeout(()=>$("#gate").open&&gdraw(),1000)};
const shutGate=()=>{$("#gate").close()};
const num=d=>{const n=need();if(G.buf.length>=n||until()>Date.now())return;G.buf+=d;G.msg="";if(G.buf.length===n){
 if(G.mode==="new"){if(!G.first){G.first=G.buf;G.buf=""}else if(G.first===G.buf){S.kid.code=G.buf;save();shutGate();G.then();return}else{G.first=G.buf="";G.msg="Those didn't match. Start again."}}
 else if(G.mode==="sum"?+G.buf===G.sum[0]*G.sum[1]:G.buf===S.kid.code){S.bad=0;shutGate();G.then();return}
 else{G.buf="";S.bad=(S.bad||0)+1;if(S.bad>=5){S.bad=0;S.wait=Date.now()+60000}else G.msg="That's not it. Try again.";if(G.mode==="sum")G.sum=sum();save()}}gdraw()};
const sum=()=>[12+Math.floor(Math.random()*8),13+Math.floor(Math.random()*6)];

/* in the player, the phone's back button stays in the player */
const hold=()=>{try{if(history.state!=="kids")history.pushState("kids","")}catch(e){}};
addEventListener("popstate",()=>{if(view==="child")hold()});

const step=d=>{const l=list();if(!l.length||view!=="child")return;const i=l.findIndex(s=>s.id===cur().id);ended=false;hit=true;start(l[(i+d+l.length)%l.length].id);render()};
const hand=()=>{go("child");setTimer()};
const ACT={
 shut:()=>{$("#toast").hidden=true},again:()=>{state="loading";render();load()},
 gate:()=>{const t=()=>{S.done=false;sleepAt=0;dim=false;go("parent")};S.kid.code?gate("ask",t):gate("new",t)},
 num,gx:shutGate,gdel:()=>{G.buf=G.buf.slice(0,-1);gdraw()},
 forgot:()=>{G.sum=sum();gate("sum",()=>{const b=S.bad,w=S.wait;S=fresh();S.bad=b;S.wait=w;sleepAt=0;dim=false;vol();go("parent");toast("Kids is back to the start. Make a new code.")})},
 kplay:()=>{const s=cur();if(!s)return;ended=false;toggle(s.id);render()},ktile:k=>{ended=false;hit=A.id!==k;toggle(k);render();if(innerWidth<600&&innerHeight>560)scrollTo({top:0,behavior:matchMedia("(prefers-reduced-motion:reduce)").matches?"auto":"smooth"})},
 try:k=>{toggle(k);render()},words:()=>{S.words=!S.words;render()},knext:()=>step(1),kprev:()=>step(-1),
 set:k=>{S.set=k;ended=false;if(A.on&&!list().some(s=>s.id===A.id))stop();render()},
 mute:k=>{const h=S.kid.mute,a=by(k).artist_id;h.includes(a)?h.splice(h.indexOf(a),1):h.push(a);render()},
 report:k=>{reporting=k;render();$("#why")?.focus()},unreport:()=>{reporting=null;render()},
 newcode:()=>gate("new",()=>{render();toast("Your new code is set.")}),
 tochild:()=>S.kid.code?hand():gate("new",hand)
};
document.addEventListener("click",e=>{const b=e.target.closest("[data-a]");if(b&&!b.disabled&&Object.hasOwn(ACT,b.dataset.a))ACT[b.dataset.a](b.dataset.k)});
document.addEventListener("keydown",e=>{if($("#gate").open){if(/^\d$/.test(e.key))num(e.key);if(e.key==="Backspace")ACT.gdel()}});
document.addEventListener("input",e=>{const t=e.target;if(t.id==="vol"){S.kid.vol=+t.value;t.style.setProperty("--v",t.value);$("#volt").textContent=t.value+"% of the device's volume";vol();save()}
 if(t.id==="seek"){drag=true;t.style.setProperty("--p",t.value/1000);const s=cur();if(s)$("#t0").textContent=mmss(t.value/1000*len(s))}});
document.addEventListener("change",e=>{const t=e.target,d=t.dataset,k=S.kid;
 if(t.id==="seek"){drag=false;const s=cur();if(!s)return;const to=t.value/1000,put=()=>{A.el.currentTime=to*A.el.duration;paint()};if(A.id!==s.id)start(s.id);A.el.readyState>0?put():A.el.addEventListener("loadedmetadata",put,{once:true});render();return}
 if(t.name==="age"){k.age=+t.value;T.forEach(x=>{if(k.topics[x]>0)k.topics[x]=0})}
 else if(t.name?.startsWith("t-"))k.topics[t.name.slice(2)]=+t.value;
 else if(t.id==="only")k.only=t.checked;
 else if(d.c==="show"){t.checked?k.hide=k.hide.filter(x=>x!==d.k):k.hide.push(d.k)}
 else if(d.c==="picks"){t.checked?k.picks.push(d.k):k.picks=k.picks.filter(x=>x!==d.k)}
 else if(t.name==="timer")k.timer=+t.value;
 else return;if(A.on&&!plays(by(A.id)))stop();render()});
document.addEventListener("submit",e=>{e.preventDefault();const k=e.target.dataset.k,why=$("#why").value;reporting=null;if(!S.kid.hide.includes(k))S.kid.hide.push(k);S.kid.picks=S.kid.picks.filter(x=>x!==k);if(A.id===k)stop();render();
 ask("kids_report",{p_song:k,p_reason:why}).then(()=>toast("Thank you. It's off on this device, and ONUS will look at it."),()=>toast("It's off on this device, but the report didn't reach ONUS. Try again later."))});
/* a song that was taken off leaves within minutes, also on a page left open */
setInterval(()=>{if(!document.hidden)load()},5*6e4);
document.addEventListener("visibilitychange",()=>{if(!document.hidden)load()});
if(view==="child")hold();
render();load();
}
