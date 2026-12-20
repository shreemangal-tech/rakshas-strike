import test from 'node:test';import assert from 'node:assert/strict';
import * as T from '../dist/vendor/three.module.js';
import {beginGesture,slideGesture,gestureCharge,releaseDecision,approachRadius,gaitAdvance} from '../dist/controls.js';
import {buildBow,updateBow,bowNock,aimBow,ARROW_LENGTH} from '../dist/archery.js';
import {waveLayout,updatePatrol,nearestVirtualHit} from '../dist/gameplay.js';
import {spriteFrame} from '../dist/monster3d.js';
test('real string grip follows vertical distance instead of charging just because time passed',()=>{
 const g=beginGesture(100,350,390,844,'string');
 assert.equal(gestureCharge(g,10),0);
 slideGesture(g,100,420);const f=gestureCharge(g,.1);assert.ok(f>.45&&f<.65);
 slideGesture(g,100,500);assert.equal(gestureCharge(g,.1),1);
 slideGesture(g,100,350);assert.equal(gestureCharge(g,.1),0);
 assert.equal(releaseDecision(gestureCharge(g,.1)).shoot,false);
});
test('hold full draw then slide left or right without losing tension',()=>{
 const g=beginGesture(150,360,390,844,'string');slideGesture(g,150,520);assert.equal(g.pull,1);
 slideGesture(g,270,520);assert.equal(g.pull,1);assert.ok(g.aim>.5);
 slideGesture(g,30,520);assert.equal(g.pull,1);assert.ok(g.aim<-.5);
 assert.equal(releaseDecision(gestureCharge(g,.2)).power,1);
});
test('bottom pad supports upward pull, hold and short accidental tap',()=>{
 const g=beginGesture(340,790,390,844,'pad');assert.equal(releaseDecision(gestureCharge(g,.03)).shoot,false);
 assert.equal(gestureCharge(g,1),1);slideGesture(g,340,625);assert.equal(gestureCharge(g,.05),1);
});
test('bow physically stretches cord, keeps arrow tail at string, and rotates to steering ray',()=>{
 const c=new T.PerspectiveCamera(65,390/844,.04,80);c.position.set(0,1.5,0);c.updateMatrixWorld();
 const b=buildBow(c);b.g.position.set(-.19,-.28,-1.28);b.g.scale.setScalar(.72);
 updateBow(b,0,true);const rest=b.arrow.getWorldPosition(new T.Vector3());
 const target=ndc=>new T.Vector3(ndc,0,.99).unproject(c);
 updateBow(b,1,true);const left=aimBow(b,c,target(-.5),1),right=aimBow(b,c,target(.5),1);
 assert.ok(left.x<right.x);assert.ok(left.angleTo(right)>.20);
 const tail=b.arrow.localToWorld(new T.Vector3(0,0,ARROW_LENGTH)),nock=b.g.localToWorld(bowNock(1));assert.ok(tail.distanceTo(nock)<1e-5);
 assert.ok(b.arrow.getWorldPosition(new T.Vector3()).distanceTo(rest)>.25);
 assert.ok(b.cords.every(c=>c.scale.y>.4));
});
test('turning tracked phone rotates drawn bow without moving the creature in world',()=>{
 const c=new T.PerspectiveCamera(65,1,.04,80),b=buildBow(c);b.g.position.set(-.3,-.25,-1.28);b.g.scale.setScalar(.7);
 const target=new T.Vector3(0,0,-5);updateBow(b,1,true);c.updateMatrixWorld();const d1=aimBow(b,c,c.localToWorld(new T.Vector3(0,0,-5)),1);
 c.rotation.y=.7;c.updateMatrixWorld();const d2=aimBow(b,c,c.localToWorld(new T.Vector3(0,0,-5)),1);assert.ok(d1.angleTo(d2)>.55);assert.deepEqual(target.toArray(),[0,0,-5]);
});
test('XR near floor placement still provides several metres of animated approach',()=>{
 assert.equal(approachRadius(1.2,'xr'),5.8);const r=waveLayout(1,1,0,1.2,'xr')[0];assert.ok(r.dist-r.minRadius>=3);
 let phase=0,elapsed=0,atRing=false;while(!atRing&&elapsed<15){const before=r.dist;atRing=updatePatrol(r,elapsed,.016,1);phase=gaitAdvance(phase,before-r.dist,.016,atRing);elapsed+=.016}
 assert.ok(elapsed>4&&elapsed<8);assert.ok(phase>Math.PI*6);assert.ok(gaitAdvance(phase,0,.2,true)>phase);
});
test('guard animation advances independently and uses only rendered frames',()=>{
 const frames=new Set(Array.from({length:90},(_,i)=>spriteFrame(i*.08,.28,0,0)));assert.ok(frames.size>=7);assert.ok([...frames].every(i=>i>=37&&i<45));
});
test('steered reticle ray selects left and right virtual targets without moving the camera',()=>{
 const c=new T.PerspectiveCamera(60,1,.04,60);
 const make=x=>{const g=new T.Group();g.position.set(x,0,-4);const m=new T.Mesh(new T.BoxGeometry(.5,.5,.5),new T.MeshBasicMaterial());g.add(m);const r={g,hp:3,radius:.8,hitMeshes:[m]};m.userData.robot=r;return r};
 const a=make(-1.155),b=make(1.155);assert.equal(nearestVirtualHit(c,[a,b],true,new T.Vector2(-.5,0)).robot,a);assert.equal(nearestVirtualHit(c,[a,b],true,new T.Vector2(.5,0)).robot,b);assert.deepEqual(c.position.toArray(),[0,0,0]);
});

test('mobile pad hold still charges smoothly even with small thumb jitter',()=>{
 const g=beginGesture(340,790,390,844,'pad');
 slideGesture(g,344,778); // 12px vertical thumb shift while holding DRAW
 assert.ok(g.moved);
 assert.equal(gestureCharge(g,.5),1);
 assert.equal(releaseDecision(gestureCharge(g,.5)).shoot,true);
});
