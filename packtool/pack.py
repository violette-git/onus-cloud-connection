import os,json,gzip,base64,hashlib,re
from blake3 import blake3
mt={'.js':'application/javascript','.css':'text/css','.html':'text/html','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp','.woff2':'font/woff2','.json':'application/json','.webmanifest':'application/manifest+json','.txt':'text/plain','.xml':'application/xml','.ico':'image/x-icon'}
up={}; sp={}
for name,r in(('web','web/dist'),('app','app/dist')):
  man={}; s={}
  for d,_,fs in os.walk(r):
    for f in fs:
      p=os.path.join(d,f); n='/'+os.path.relpath(p,r); b=open(p,'rb').read()
      if n in('/_worker.js','/_routes.json','/_headers','/_redirects'): s[n[1:]]=b.decode(); continue
      e=os.path.splitext(f)[1]; x=base64.b64encode(b).decode(); h=blake3((x+e[1:]).encode()).hexdigest()[:32]
      man[n]=h; up[h]={'key':h,'value':x,'metadata':{'contentType':mt.get(e,'application/octet-stream')},'base64':True}
  s['manifest']=json.dumps(man); sp[name]=s; print(name,len(man),{k:len(v) for k,v in s.items()})
batches=[[]]; size=0
for v in up.values():
  if size+len(v['value'])>6_000_000 and batches[-1]: batches.append([]); size=0
  batches[-1].append(v); size+=len(v['value'])
kv={f'b{i}':json.dumps(b) for i,b in enumerate(batches)}
for n in sp: kv['sp-'+n]=json.dumps(sp[n])
raw=json.dumps(kv)
bad=re.findall(r'(sb_secret_\w+|service_role|BEGIN [A-Z ]*PRIVATE KEY|ghp_\w+|sk_live\w+)',''.join(''.join(s.values()) for s in sp.values())+''.join(base64.b64decode(v['value']).decode('latin1') for v in up.values()))
print('secrets found:',len(bad),set(bad))
z=gzip.compress(raw.encode()); out='deploy.gz'; open(out,'wb').write(z)
print(list(kv),{k:len(v) for k,v in kv.items()},'gz',len(z),hashlib.sha256(z).hexdigest())
