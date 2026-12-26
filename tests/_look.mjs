import { withGame } from './browser.mjs';
const what=(process.argv[2]??'hall,place,fight').split(',');
await withGame({query:'battle',port:4100+Math.floor(Math.random()*800),width:1280,height:720}, async({page,step,until,shot})=>{
  page.setDefaultTimeout(15000);
  await until(()=>window.game.stage?.phase==='hall','hall');
  const run=(s)=>page.evaluate((s)=>{const g=game;for(let i=0;i<s*20;i++){g.time+=.05;g.env.time.value=g.time;g.stage.update(.05,g.time);}},s);
  const snap=async(n)=>{await step(.02);await shot(n);};
  await step(1); await run(1); if(what.includes('hall')) await snap('b-hall');
  if(what.length===1&&what[0]==='hall') return;
  await page.click('[data-do=practice]'); await page.click('[data-do=auto]'); await run(3); if(what.includes('place')) await snap('b-place');
  await page.click('[data-do=ready]');
  if(what.includes('fight')) for(const t of [5,8,12]){ await run(t); await snap('b-fight'+t);}
  if(what.includes('recap')){ await run(40); console.log(await page.evaluate(()=>game.stage.phase)); await snap('b-recap'); }
});
