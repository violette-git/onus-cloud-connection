import { plateSvg, plateSpec } from "/home/user/vz/plate.ts";
import { execSync } from "node:child_process"; import { writeFileSync } from "node:fs";
const lv=id=>execSync(`git -C /home/claude/onus-cloud-connection show origin/song-levels:${id.slice(0,2)}/${id}`,{maxBuffer:1e7}).toString("base64");
const S=JSON.parse(process.argv[2]).map(s=>({...s,levels:s.nolevels?null:lv(s.id),plate:plateSvg({seed:s.id,title:s.title},"art"),spec:plateSpec(s.id)}));
writeFileSync("site/songs.js","window.SONGS="+JSON.stringify(S)); console.log(S.map(s=>[s.title,s.spec,s.levels?.length]));
