"use strict";
const assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path"),cp=require("node:child_process");
const root=path.join(__dirname,"..","..");
for(const browser of ["firefox","chrome"]){
 const dir=path.join(root,"extension",browser),m=JSON.parse(fs.readFileSync(path.join(dir,"manifest.json"),"utf8"));
 assert.ok(m.host_permissions.includes("https://static.crunchyroll.com/*"));
 const c=m.content_scripts.find(x=>x.js.includes("episode-context.js")),p=m.content_scripts.find(x=>x.js.includes("native-player.js"));
 assert.ok(c&&c.matches.includes("https://www.crunchyroll.com/*"));assert.ok(p&&p.matches.includes("https://static.crunchyroll.com/*"));assert.equal(p.all_frames,true);
 for(const name of ["episode-context.js","native-player.js"]){const file=path.join(dir,name),src=fs.readFileSync(file,"utf8");const check=cp.spawnSync(process.execPath,["--check",file],{encoding:"utf8"});assert.equal(check.status,0,check.stderr||check.stdout);assert.equal(src.includes("fetch("),false);assert.equal(src.includes("Authorization"),false);assert.equal(src.includes("challengeBase64"),false);}
 const src=fs.readFileSync(path.join(dir,"native-player.js"),"utf8");for(const token of ["video.play()","video.pause()","video.currentTime=target","EPISODE_CONTEXT","crunchyrollBridgeEnabled"])assert.ok(src.includes(token),browser+" missing "+token);
}
console.log("native player integration: Firefox/Chrome manifests, frame bridge, local controls and syntax passed");
