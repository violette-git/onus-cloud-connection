// The still picture for the car: the cover, and the whole song's Signal printed under it (first second left, last right).
const at=(d,b,t)=>{const n=d.length/6,i=Math.max(0,Math.min(n-1,Math.floor(t*20)));const v=d[i*6+(b>>1)];return(b&1?v>>4:v&15)/15};
const load=src=>new Promise(r=>{const i=new Image();i.onload=()=>r(i);i.onerror=()=>r(null);i.src=src});
async function art(s,look,S=1024){
  const c=document.createElement("canvas");c.width=c.height=S;const x=c.getContext("2d");
  const pic=s.cover?await load(s.cover):await load("data:image/svg+xml,"+encodeURIComponent(s.plate));
  const cover=(X,Y,W,H)=>{const k=Math.max(W/pic.width,H/pic.height),w=W/k,h=H/k;x.drawImage(pic,(pic.width-w)/2,(pic.height-h)*(s.focus??.5),w,h,X,Y,W,H)};
  if(look==="today"){x.fillStyle="#000";x.fillRect(0,0,S,S);if(s.cover)cover(0,0,S,S);else{const og=await load(s.og);const h=S*630/1200;x.drawImage(og,0,(S-h)/2,S,h)}return c}
  if(!s.levels){cover(0,0,S,S);return c}
  const d=Uint8Array.from(atob(s.levels),q=>q.charCodeAt(0)),secs=d.length/6/20,ink=s.cover?"#d7ff3f":s.spec.ink;
  const cols=26,p=S/cols,rows=look==="band"?6:8,H=rows*p+(look==="band"?p*.9:p*.6),top=S-H;
  // Quiet and loud songs both fill the strip: the loudest column sets the scale.
  const v=[];let most=0;for(let i=0;i<cols;i++){v[i]=[];const n=40;for(let r=0;r<rows;r++){const b=Math.round(r/(rows-1)*10.4);let q=0;for(let k=0;k<n;k++)q+=Math.pow(at(d,b,(i+k/n)/cols*secs),2);v[i][r]=Math.sqrt(q/n);most=Math.max(most,v[i][r])}}
  if(look==="band"){cover(0,0,S,top);x.fillStyle="#0e0d0b";x.fillRect(0,top,S,H)}
  else{cover(0,0,S,S);const g=x.createLinearGradient(0,top-S*.18,0,S);g.addColorStop(0,"#0e0d0b00");g.addColorStop(.45,"#0e0d0bc8");g.addColorStop(1,"#0e0d0b");x.fillStyle=g;x.fillRect(0,top-S*.18,S,S)}
  x.fillStyle=ink;for(let i=0;i<cols;i++)for(let r=0;r<rows;r++){const a=Math.pow(v[i][r]/most,1.9)*(1.12-r/rows*.3)*p*.55;const rad=Math.min(p*.5,a);if(rad<p*.07)continue;x.beginPath();x.arc(i*p+p/2,S-p*.45-r*p-p*.0-p*.5+p*.45*.5,rad,0,7);x.fill()}
  return c}
