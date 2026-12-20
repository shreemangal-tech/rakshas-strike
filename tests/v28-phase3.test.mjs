import test from 'node:test';
import assert from 'node:assert/strict';
import {SoundEngine} from '../dist/audio.js';

test('V28 Phase 3: SoundEngine stepBattlePulse handles headless, idle, combat, boss, and slow-mo safely', () => {
  const sfx = new SoundEngine();
  // Headless (no AudioContext) never throws and returns false safely
  assert.equal(sfx.stepBattlePulse(0.016, 1, false), false);
  assert.equal(sfx.stepBattlePulse(0.5, 2, false), false);
  assert.equal(sfx.stepBattlePulse(0.5, 1, true), false);
  assert.equal(sfx.stepBattlePulse(0, 1, false), false);
  assert.equal(sfx.stepBattlePulse(-1, 1, false), false);
  assert.equal(sfx.stepBattlePulse(NaN, 1, false), false);
});

test('battle pulse schedules combat accents and uses a quieter heartbeat for slow motion',()=>{
 const engine=new SoundEngine(),events=[];
 engine.ctx={state:'running'};
 engine._tone=(...args)=>events.push(['tone',...args]);
 engine._noise=(...args)=>events.push(['noise',...args]);
 for(let i=0;i<32;i++)engine.stepBattlePulse(.25,2,false);
 assert.ok(events.some(e=>e[0]==='tone'));
 assert.ok(events.some(e=>e[0]==='noise'));
 assert.ok(events.every(e=>e.slice(1).filter(v=>typeof v==='number').every(Number.isFinite)));
 events.length=0;
 for(let i=0;i<40;i++)engine.stepBattlePulse(.25,1,true);
 assert.ok(events.length>0);
 assert.ok(events.every(e=>e[0]==='tone'&&e[1]===58));
 engine.enabled=false;events.length=0;
 assert.equal(engine.stepBattlePulse(1,2,false),false);
 assert.equal(events.length,0);
});
