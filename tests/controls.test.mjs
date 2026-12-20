import test from 'node:test';import assert from 'node:assert/strict';
import * as T from '../dist/vendor/three.module.js';
import {drawProgress,pullProgress,releaseDecision,MIN_DRAW,DRAW_TIME,smooth,turnDelta,nextChargeState} from '../dist/controls.js';
import {buildBow,updateBow,bowNock,ARROW_LENGTH,segmentHit} from '../dist/archery.js';
import {waveCount} from '../dist/mechanics.js';
test('short accidental taps do not fire; a deliberate pull or timed hold does',()=>{
 assert.equal(releaseDecision(drawProgress(.03)).shoot,false);
 assert.ok(releaseDecision(MIN_DRAW).shoot);
 assert.equal(releaseDecision(drawProgress(DRAW_TIME)).power,1);
 assert.equal(releaseDecision(drawProgress(0,1)).power,1);
});
test('only intentional downward movement contributes to pull, side drift does not',()=>{
 assert.equal(pullProgress(20,50,200,49,60),0);assert.equal(pullProgress(20,50,20,55,60),0);
 assert.ok(pullProgress(20,50,20,95,60)>.5);assert.equal(pullProgress(20,50,20,300,60),1);
});
test('same nock location drives bowstring and exact tail of arrow at every draw level',()=>{
 const b=buildBow(new T.PerspectiveCamera());for(let i=0;i<=20;i++){const f=i/20;updateBow(b,f,true);const n=bowNock(f),p=b.string.geometry.attributes.position;
 assert.ok(n.distanceTo(new T.Vector3(p.getX(1),p.getY(1),p.getZ(1)))<1e-6);
 assert.ok(b.arrow.position.clone().add(new T.Vector3(0,0,ARROW_LENGTH)).distanceTo(n)<1e-6);}
});
test('nocking, cancel, tracking and refill are exclusive input states',()=>{
 const q={held:false,ammo:8,reloading:false,ready:true,tracking:true,cooldown:false};
 assert.equal(nextChargeState(q),'ready');assert.equal(nextChargeState({...q,held:true}),'drawing');
 assert.equal(nextChargeState({...q,ready:false}),'nocking');assert.equal(nextChargeState({...q,tracking:false,held:true}),'tracking');
 assert.equal(nextChargeState({...q,ammo:0,reloading:true}),'reloading');assert.equal(nextChargeState({...q,ammo:0}),'empty')
});
test('touch aiming scales to viewport dimensions',()=>{
 const small=turnDelta(40,80,400,800,70),large=turnDelta(80,160,800,1600,70);
 assert.ok(Math.abs(small.yaw-large.yaw)<1e-9);assert.ok(Math.abs(small.pitch-large.pitch)<1e-9);assert.ok(small.pitch<0&&small.yaw<0);
});
test('first wave is single practice target and waves gradually increase',()=>{assert.deepEqual([1,2,3,4,8,9,10].map(waveCount),[1,2,3,4,8,9,9])});
test('draw interpolation is monotonic and settles without overshoot',()=>{let x=0;for(let i=0;i<30;i++){const q=smooth(x,1,.016,20);assert.ok(q>=x&&q<=1);x=q}assert.ok(x>.99)});
