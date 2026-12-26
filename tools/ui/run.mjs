import{createRequire}from'module';const require=createRequire('/opt/node22/lib/node_modules/x.js');
let pw;try{pw=require('playwright')}catch{pw=require('/opt/node-tools/node_modules/playwright')}
import fs from'fs';const b=await pw.chromium.launch();const p=await b.newPage();p.on('pageerror',e=>console.log('ERR',e.message));
await p.setContent('<body></body>');for(const f of['lib.js',...process.argv.slice(2)])await p.addScriptTag({content:fs.readFileSync(f,'utf8')});
const r=await p.evaluate(()=>Object.entries(out).map(([k,c])=>[k,k.startsWith('bg-')?c.toDataURL('image/jpeg',.88):c.toDataURL('image/png')]));
for(const[k,d]of r){const e=d.startsWith('data:image/jpeg')?'jpg':'png';fs.writeFileSync(`../site/img/${k}.${e}`,Buffer.from(d.split(',')[1],'base64'))}
await b.close();console.log(r.length);
