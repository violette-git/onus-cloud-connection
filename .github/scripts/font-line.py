# Who opens Google's font line? Records every method the app calls while it opens, and prints the call path to the provider.
import re, struct, subprocess, sys, time
PKG="com.spottventures.onus"
def adb(*a, t=120):
    try: return subprocess.run(["adb",*a],capture_output=True,timeout=t).stdout
    except subprocess.TimeoutExpired as e: return e.stdout or b""
sh=lambda c,t=120: adb("shell",c,t=t).decode("utf8","replace")
def out(*a): print("LINE",*a,flush=True)
def held():
    d=sh("dumpsys activity providers com.google.android.gms/.fonts.provider.FontsProvider")
    return [l.strip()[:200] for l in d.splitlines() if PKG in l]
adb("install","-r",sys.argv[1]); adb("reverse","tcp:8099","tcp:8099"); sh(f"pm grant {PKG} android.permission.POST_NOTIFICATIONS")
out("webview", sh("dumpsys webviewupdate | grep -i 'Current WebView'").strip())
sh("am start -W -n com.android.settings/.Settings"); time.sleep(60)
# 1. how long the line is held in ordinary opens
for i in range(3):
    sh(f"am force-stop {PKG}"); sh("logcat -b all -c")
    t=time.time(); sh(f"am start -n {PKG}/.MainActivity"); last=None
    while time.time()-t<25:
        h=held()
        if h!=last: out(f"open {i} {time.time()-t:.1f}s", h or "nothing held"); last=h
    for l in sh("logcat -d -b events,system,main | grep -E 'dying proc|FontsProvider|FontsContract|FontLog'").splitlines()[:6]: out("  log", l[:260])
# 2. the call path
sh(f"am force-stop {PKG}"); f="/data/local/tmp/t.trace"
sh(f"rm -f {f}; am start --start-profiler {f} --streaming -n {PKG}/.MainActivity"); time.sleep(40)
out("held while recording", held()); sh(f"am profile stop {PKG}"); time.sleep(8)
adb("pull",f,"t.trace",t=300)
try: d=open("t.trace","rb").read()
except OSError: out("no recording"); sys.exit()
out("recording", len(d), d[:4])
threads,methods,stacks={},{},{}
def meth(l):
    p=l.split("\t"); methods[int(p[0],16)]=".".join(p[1:3])
p=0; streaming=False
def header():
    pass
if d[:1]==b"*":
    e=d.index(b"*end\n")+5; sec=""
    for l in d[:e].decode("utf8","replace").splitlines():
        if l.startswith("*"): sec=l[1:]
        elif sec=="threads" and "\t" in l: a,b=l.split("\t",1); threads[int(a)]=b
        elif sec=="methods" and "\t" in l: meth(l)
    p=e
assert d[p:p+4]==b"SLOW", d[p:p+4]
ver,off=struct.unpack("<HH",d[p+4:p+8]); size=struct.unpack("<H",d[p+16:p+18])[0] if ver&0xff>=3 else 10
out("version",hex(ver),"record",size)
q=p+off; seen=set()
WANT=re.compile(r"\.(acquireProvider|acquireUnstableProvider|acquireExistingProvider)$")
while q+size<=len(d):
    tid,=struct.unpack("<H",d[q:q+2])
    if tid==0:
        op=d[q+2]
        if op==1:
            n,=struct.unpack("<H",d[q+3:q+5]); meth(d[q+5:q+5+n].decode().strip()); q+=5+n; continue
        if op==2:
            t2,n=struct.unpack("<HH",d[q+3:q+7]); threads[t2]=d[q+7:q+7+n].decode().strip(); q+=7+n; continue
        break
    v,=struct.unpack("<I",d[q+2:q+6]); m,act=v&~3,v&3; s=stacks.setdefault(tid,[]); q+=size
    if act==0:
        s.append(m); name=methods.get(m,"?")
        if WANT.search(name):
            path=[methods.get(x,"?") for x in s]; k=(tid,tuple(path))
            if k not in seen:
                seen.add(k); out("CALL",threads.get(tid),name)
                for x in path[-32:]: out("    ",x)
    elif s: s.pop()
out("methods",len(methods),"font ones",[m for m in methods.values() if re.search("font",m,re.I)][:60])
