/* The four looks. Each one only reads the song's measured levels at a moment in time: it never touches the player. */
{
const NIGHT="#0e0d0b",PAPER="#f3eee2",ACID="#d7ff3f",FLARE="#ff5aa8";
const FPS=20,BANDS=12;
/* How each station moves: how fast a sound travels (px a second) and how far it carries (share of the width). */
const FEEL={drift:{speed:150,reach:.62},beats:{speed:250,reach:.5},heavy:{speed:430,reach:.42},host:{speed:230,reach:.4}};

class Levels{
  constructor(b64){this.d=Uint8Array.from(atob(b64),c=>c.charCodeAt(0));this.n=this.d.length/6}
  raw(b,f){if(f<0||f>=this.n)return 0;const v=this.d[f*6+(b>>1)];return(b&1?v>>4:v&15)/15}
  at(b,t){const f=t*FPS,i=Math.floor(f),k=f-i;return this.raw(b,i)*(1-k)+this.raw(b,i+1)*k}
  avg(a,z,t){let s=0;for(let b=a;b<=z;b++)s+=this.at(b,t);return s/(z-a+1)}
  low(t){return this.avg(0,2,t)}
  mid(t){return this.avg(3,7,t)}
  high(t){return this.avg(8,11,t)}
  /* A kick just landed: 1 at the hit, gone a third of a second later. */
  hit(t){let m=0;for(let k=0;k<7;k++){const u=t-k*.05;m=Math.max(m,(this.low(u)-this.low(u-.1))*Math.exp(-k*.42))}return Math.min(1,m*2.2)}
}
function fit(c){const r=Math.min(2,devicePixelRatio||1),w=c.clientWidth,h=c.clientHeight;if(c.width!==Math.round(w*r)||c.height!==Math.round(h*r)){c.width=Math.round(w*r);c.height=Math.round(h*r)}const x=c.getContext("2d");x.setTransform(r,0,0,r,0,0);x.clearRect(0,0,w,h);return[x,w,h]}

/* 1. The place in the song is the transmitter. Every sound leaves it as halftone dots: bass along the bar, treble on top. */
function signal(c,s){
  const[x,w,h]=fit(c);if(!w||!h)return;
  const P=6,rows=Math.floor(h/P),px=s.p*w,{speed,reach}=s.feel,far=Math.max(150,w*reach);
  const cols=Math.floor(w/P),off=(w-cols*P)/2+P/2;
  for(const side of[0,1]){
    x.beginPath();
    for(let i=0;i<cols;i++){
      const cx=off+i*P,d=Math.abs(cx-px);if((cx>px?1:0)!==side)continue;
      const t=s.t-d/speed,fall=Math.exp(-d/far)*s.wake;if(fall<.04)continue;
      for(let r=0;r<rows;r++){
        const b=r/(rows-1)*(BANDS-1.6),i0=Math.floor(b),v0=s.lv.at(i0,t),v=v0+(s.lv.at(Math.min(BANDS-1,i0+1),t)-v0)*(b-i0);
        const e=Math.pow(v,1.7)*fall*(1.12-r/rows*.36),rad=e*4.1;
        if(rad<.5)continue;
        const cy=h-P/2-r*P;x.moveTo(cx+Math.min(rad,3.2),cy);x.arc(cx,cy,Math.min(rad,3.2),0,7)
      }
    }
    x.fillStyle=side?s.rest:s.ink;x.fill()
  }
  const k=s.lv.hit(s.t)*s.wake,m=(10+k*(h-14))*s.wake;
  if(m>1){x.fillStyle=PAPER;x.fillRect(Math.min(w-3,Math.max(0,px-1.5)),h-m,3,m)}
}
/* 2. A radio wave in two inks: pink swings with the bass, acid with the treble. They slip apart on the kick. */
function inks(c,s){
  const[x,w,h]=fit(c);if(!w||!h)return;
  const mid=h/2,A=h/2-3,slip=s.lv.hit(s.t)*6*s.wake,v=s.feel.speed*1.25;
  x.lineWidth=2.4;x.lineJoin="round";x.globalCompositeOperation="lighter";
  for(const[ink,f,len,run,dx,dy]of[[FLARE,t=>Math.pow(s.lv.low(t),1.25),46,2.1,slip,slip*.6],[ACID,t=>Math.pow(s.lv.high(t),1.35)*.8,13,7,-slip,-slip*.6]]){
    x.beginPath();
    for(let i=0;i<=w;i+=1.5){const a=f(s.t-(w-i)/v)*A*s.wake*Math.min(1,i/40,(w-i+8)/30);const y=mid+dy*Math.min(1,i/40)+a*Math.sin((i/len-s.t*run)*6.283);i?x.lineTo(i+dx,y):x.moveTo(i+dx,y)}
    x.strokeStyle=ink;x.stroke()
  }
  x.globalCompositeOperation="source-over"
}
/* 3. Two needles from the tape deck: lows and highs, quick up and slow back, with a lamp at the top. */
const needle={l:0,h:0,lv:0,hv:0};
function needles(c,s){
  const[x,w,h]=fit(c);if(!w||!h)return;
  const g=8,W=(w-g)/2,dt=Math.min(.05,s.dt);
  [["l","lv","LOW",Math.pow(s.lv.low(s.t),1.3)],["h","hv","HIGH",Math.pow(s.lv.high(s.t),1.3)]].forEach(([k,vk,name,to],n)=>{
    to*=s.wake;for(let q=0;q<4;q++){const f=dt/4;needle[vk]+=((to-needle[k])*(to>needle[k]?520:150)-needle[vk]*(to>needle[k]?30:20))*f;needle[k]+=needle[vk]*f}
    const v=Math.max(-.02,Math.min(1.04,needle[k])),L=n*(W+g);
    x.save();x.beginPath();x.roundRect(L,0,W,h,[10,3,10,3]);x.fillStyle=PAPER;x.fill();x.clip();
    const cx=L+W/2,cy=h*1.28,R=h*1.02,a0=-Math.PI/2-.72,a1=-Math.PI/2+.72,at=q=>a0+(a1-a0)*q;
    x.lineWidth=h*.055;x.strokeStyle=NIGHT;x.beginPath();x.arc(cx,cy,R,a0,at(.74));x.stroke();
    x.lineWidth=h*.12;x.strokeStyle=FLARE;x.beginPath();x.arc(cx,cy,R,at(.76),a1);x.stroke();
    x.lineWidth=1.3;x.strokeStyle=NIGHT;x.beginPath();for(let q=0;q<=10;q++){const a=at(q/10),l=q%5?h*.07:h*.12;x.moveTo(cx+Math.cos(a)*(R-l),cy+Math.sin(a)*(R-l));x.lineTo(cx+Math.cos(a)*R,cy+Math.sin(a)*R)}x.stroke();
    const a=at(v);x.lineWidth=2.2;x.beginPath();x.moveTo(cx,cy);x.lineTo(cx+Math.cos(a)*R,cy+Math.sin(a)*R);x.stroke();
    const f=Math.max(13,h*.27);x.fillStyle=NIGHT;x.fillRect(L+3,h-f,W-6,f-3);
    x.fillStyle=PAPER;x.font=`600 ${Math.max(9,h*.16)}px Mono,monospace`;x.textAlign="left";x.textBaseline="middle";x.fillText(name,L+9,h-f/2-1);
    x.beginPath();x.arc(L+W-13,h-f/2-1.5,Math.max(3,h*.055),0,7);x.fillStyle=v>.76?FLARE:"#4e4a3e";x.fill();
    x.restore()
  })
}
/* 4. The cover's own two inks slip out from behind it. On the phone the cover fills the screen, so pink ink climbs up from its foot instead. */
function print(web,melt,s){
  if(web){const u=web.clientWidth/340,l=Math.pow(s.lv.low(s.t),1.5)*s.wake,g=Math.pow(s.lv.high(s.t),1.5)*s.wake,[a,b]=web.querySelectorAll(".slip");
    a.style.opacity=b.style.opacity=s.wake?1:0;
    a.style.transform=`translate(${(3*s.wake+l*15)*u}px,${(3*s.wake+l*15)*u}px) rotate(${s.lv.hit(s.t)*1.6*s.wake}deg)`;
    b.style.transform=`translate(${-(2*s.wake+g*13)*u}px,${(g*9-2*s.wake)*u}px)`}
  if(melt){const[x,w,h]=fit(melt);if(!w)return;const P=9,rows=Math.ceil(h/P),cols=Math.ceil(w/P);x.fillStyle=FLARE;x.beginPath();
    for(let i=0;i<=cols;i++){const cx=i*P,q=Math.abs(cx-w/2)/(w/2),b=q*(BANDS-1.01),i0=Math.floor(b),v=(s.lv.at(i0,s.t)*(1-(b-i0))+s.lv.at(i0+1,s.t)*(b-i0))*s.wake;
      for(let r=0;r<rows;r++){const e=.12+Math.pow(v,1.5)*1.3-r/rows*1.3,rad=Math.min(1,Math.max(0,e))*P*.72;if(rad>.6){const X=cx+(r&1?P/2:0),Y=h-r*P;x.moveTo(X+rad,Y);x.arc(X,Y,rad,0,7)}}}
    x.fill()}
}
window.VZ={Levels,FEEL,fit,signal,inks,needles,print};
}
