// lesson by hand, then ranked to the end, then back to village
import { withGame } from './browser.mjs';
import assert from 'node:assert/strict';
await withGame({query:'battle&standin=all',port:4100+Math.floor(Math.random()*800),width:1280,height:720}, async({page,step,until,shot})=>{
  page.setDefaultTimeout(8000);
  await until(()=>window.game.stage?.phase==='hall','hall');
  const run=(s)=>page.evaluate((s)=>{const g=game;for(let i=0;i<s*20;i++){g.time+=.05;g.env.time.value=g.time;g.stage.update(.05,g.time);}},s);
  const snap=async(n)=>{await step(.02);await shot(n);};
  const phase=()=>page.evaluate(()=>game.stage.phase), says=()=>page.evaluate(()=>document.querySelector('.battle .lesson')?.textContent);
  const at=async(dx=0,dz=0)=>page.evaluate(([dx,dz])=>{const s=game.stage,c=s.match.camp(0);const v=s.camera.position.clone().set(c.x+dx,s.ground.heightAt(c.x+dx,c.z+dz),c.z+dz).project(s.camera);return {x:(v.x*.5+.5)*innerWidth,y:(.5-v.y*.5)*innerHeight};},[dx,dz]);
  await run(1); await page.click('.roster .pic[data-id=charrow]'); await run(2); await snap('c-fly');
  await page.click('[data-do=lesson]'); await run(3); console.log(await says());
  await page.click('.deck .pic >> nth=0'); console.log(await says());
  let p=await at(1,2); await page.mouse.click(p.x,p.y); console.log(await says());
  await page.click('.deck .pic >> nth=1'); p=await at(-3,-1); await page.mouse.click(p.x,p.y); console.log(await says());
  console.log(await page.evaluate(()=>JSON.stringify(game.stage.plan)));
  p=await at(-3,-1); const before=await page.evaluate(()=>game.stage.plan.map(e=>[e.x,e.z]));
  const e=await page.evaluate(()=>{const s=game.stage,q=s.plan[1];const v=s.camera.position.clone().set(q.x,s.ground.heightAt(q.x,q.z),q.z).project(s.camera);return{x:(v.x*.5+.5)*innerWidth,y:(.5-v.y*.5)*innerHeight}});
  await page.mouse.move(e.x,e.y);await page.mouse.down();await page.mouse.move(e.x+90,e.y+10,{steps:3});await page.mouse.up();
  const after=await page.evaluate(()=>game.stage.plan.map(e=>[e.x,e.z])); assert.notDeepEqual(before,after);
  await run(.5); await snap('c-lesson');
  await page.keyboard.press('Digit1'); console.log(await says());
  await page.click('[data-do=ready]'); await run(6); console.log(await says());
  await page.keyboard.press('KeyF'); await run(.1); await page.mouse.click(640,300); console.log('horn',await page.evaluate(()=>game.stage.horn));
  await snap('c-horn');
  // keep playing with the computer's help
  const finish=async(kind)=>{ for(let i=0;i<60;i++){ const ph=await phase();
    if(ph==='place'){ if(kind==='lesson') console.log(' ',await says()); if(await page.isVisible('[data-do=auto]')) await page.click('[data-do=auto]'); await page.click('[data-do=ready]'); }
    else if(ph==='fight'){ if(await page.isVisible('[data-do=hurry]')) await page.click('[data-do=hurry]'); await run(12);} 
    else if(ph==='recap'){ const c=await page.$('.panel .card'); if(c) await c.click(); await page.click('[data-do=next]'); }
    else return; } };
  await finish('lesson'); await snap('c-end'); console.log(await phase(), await page.evaluate(()=>JSON.stringify({b:game.save.battle.lessonDone})));
  await page.click('[data-do=hall]'); await run(1); await page.click('[data-do=ranked]'); await finish('ranked'); await snap('c-ranked');
  console.log(await page.evaluate(()=>JSON.stringify(game.save.ranked)));
  if(await page.isVisible('[data-do=watch]')){ await page.click('[data-do=watch]'); for(let i=0;i<20&&await phase()!=='end';i++) await run(15); console.log('watched', await phase()); }
  await page.keyboard.press('Escape'); await snap('c-pause'); await page.keyboard.press('Escape');
  await page.click('[data-do=hall]'); await run(1); await page.click('[data-do=leave]'); await until(()=>game.stage===game.village&&game.fade===0,'village'); await snap('c-village');
  await page.click('text=Clan battles'); await until(()=>game.stage.phase==='hall','hall again');
});
