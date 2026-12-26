# Packs a built dist for a Cloudflare Pages direct upload. Public site files only.
import os,sys,json,gzip,base64,re
from blake3 import blake3
mt={'.js':'application/javascript','.css':'text/css','.html':'text/html','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp','.woff2':'font/woff2','.json':'application/json','.webmanifest':'application/manifest+json','.txt':'text/plain','.xml':'application/xml','.ico':'image/x-icon'}
r,out=sys.argv[1:3]; man={}; up={}; sp={}; raw=''
for d,_,fs in os.walk(r):
  for f in fs:
    p=os.path.join(d,f); n='/'+os.path.relpath(p,r); b=open(p,'rb').read(); raw+=b.decode('latin1')
    if n in('/_worker.js','/_routes.json','/_headers','/_redirects'): sp[n[1:]]=b.decode(); continue
    e=os.path.splitext(f)[1]; x=base64.b64encode(b).decode(); h=blake3((x+e[1:]).encode()).hexdigest()[:32]
    man[n]=h; up[h]={'key':h,'value':x,'metadata':{'contentType':mt.get(e,'application/octet-stream')},'base64':True}
bad=re.findall(r'(sb_secret_\w+|service_role|BEGIN [A-Z ]*PRIVATE KEY|ghp_\w+|sk_live\w+)',raw)
print(r,len(man),'files; secrets found:',len(bad)); 
if bad: sys.exit(1)
sp['manifest']=json.dumps(man)
batches=[[]]; size=0
for v in up.values():
  if size+len(v['value'])>6_000_000 and batches[-1]: batches.append([]); size=0
  batches[-1].append(v); size+=len(v['value'])
os.makedirs(out,exist_ok=True)
for i,b in enumerate(batches): json.dump(b,open(f'{out}/b{i}.json','w'))
json.dump(sp,open(f'{out}/sp.json','w')); print(len(batches),'batches')
