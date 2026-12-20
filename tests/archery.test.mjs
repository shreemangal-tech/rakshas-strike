import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../dist/vendor/three.module.js';
import {arrowPower,arrowDamage,arrowSpeed,DRAW_SECONDS,buildRakshas,buildBow,updateBow,buildArrow,segmentHit} from '../dist/archery.js';
test('draw power is bounded and stronger full draw grants more damage and speed',()=>{
 assert.equal(arrowPower(0),.2);assert.equal(arrowPower(DRAW_SECONDS),1);assert.equal(arrowPower(99),1);assert.equal(arrowPower(-2),.2);assert.equal(arrowDamage(.2),1);assert.equal(arrowDamage(.65),2);assert.equal(arrowDamage(1),3);assert.ok(arrowSpeed(1)>arrowSpeed(.2));
});
test('every archetype has exactly the same world height and stable scale',()=>{
 const heights=['drone','scout','guard','boss'].map(kind=>{const r=buildRakshas(new T.Scene(),kind);const box=new T.Box3().setFromObject(r.g);return box.max.y-box.min.y});
 for(const h of heights){assert.ok(Math.abs(h-heights[0])<.00001);assert.ok(h>1.8&&h<2.2)}
});
test('bow draw moves string without resizing the bow and nocked arrow hides on refill',()=>{
 const c=new T.PerspectiveCamera();const b=buildBow(c),before=b.string.geometry.attributes.position.getZ(1);updateBow(b,1,true);assert.ok(b.string.geometry.attributes.position.getZ(1)>before);assert.deepEqual(b.g.scale.toArray(),[1,1,1]);updateBow(b,0,false);assert.equal(b.arrow.visible,false)
});
test('projectile segment collides with nearest visible virtual enemy even on a long frame',()=>{
 const mk=z=>{const g=new T.Group();g.position.z=z;const m=new T.Mesh(new T.BoxGeometry(.5,.5,.5),new T.MeshBasicMaterial());g.add(m);const r={g,hp:2,hitMeshes:[m]};m.userData.robot=r;return r};
 const near=mk(-3),far=mk(-5);const start=new T.Vector3(),end=new T.Vector3(0,0,-7);assert.equal(segmentHit(start,end,[far,near]).robot,near);near.hp=0;assert.equal(segmentHit(start,end,[near,far]).robot,far);far.g.visible=false;assert.equal(segmentHit(start,end,[near,far]),null)
});
test('arrow uses negative local Z forward, is independent of camera',()=>{const scene=new T.Scene(),a=buildArrow(scene);assert.equal(a.parent,scene);const b=new T.Box3().setFromObject(a);assert.ok(b.min.z<.01&&b.max.z>.60)});
import {makeRig,poseRig,breakHead,PARTS,UNIT} from '../dist/rakshas-rig.js';
import {dragFraction,zoneDamage,flexPoint,bowNock} from '../dist/archery.js';
test('pull gesture is reversible, bounded, has dead zone and full draw',()=>{
 assert.equal(dragFraction(0,0,90),0);assert.equal(dragFraction(4,4,90),0);assert.ok(dragFraction(50,0,90)>.4);assert.equal(dragFraction(200,0,90),1);assert.ok(dragFraction(70,0,90)>dragFraction(30,0,90));
});
test('bow limbs flex and string tips remain aligned with bent bow',()=>{
 const b=buildBow(new T.PerspectiveCamera());updateBow(b,1,true);const a=b.string.geometry.attributes.position;assert.ok(a.getZ(1)>.45);assert.ok(a.getY(0)<.65);assert.ok(Math.abs(a.getZ(0)-b.tips[0].mesh.position.z)<1e-5);assert.ok(Math.abs(a.getZ(1)-bowNock(1).z)<1e-5);updateBow(b,0,true);assert.ok(Math.abs(a.getY(0)-.65)<1e-5)
});
test('head receives distinct critical damage; limb and torso use base damage',()=>{assert.ok(zoneDamage(.7,'head')>zoneDamage(.7,'body'));assert.equal(zoneDamage(1,'arm'),3);assert.equal(zoneDamage(1,'leg'),3)});
test('articulated rig exposes ten independent regions and opposite limb cycles',()=>{
 const r=makeRig(new T.Group(),null,()=>true);assert.equal(r.pieces.length,10);poseRig(r,Math.PI/2,1,0);assert.ok(r.joints.leftUpper.rotation.x>0);assert.ok(r.joints.rightUpper.rotation.x<0);assert.ok(r.joints.leftThigh.rotation.x<0);assert.ok(r.joints.rightThigh.rotation.x>0);assert.ok(r.joints.leftShin.rotation.x>0);assert.ok(r.joints.leftFore.rotation.x<r.joints.rightFore.rotation.x);
 poseRig(r,3*Math.PI/2,1,0);assert.ok(r.joints.leftUpper.rotation.x<0);assert.ok(r.joints.rightShin.rotation.x>0);assert.deepEqual(r.root.scale.toArray(),[1,1,1]);assert.equal(r.joints.leftFore.parent,r.joints.leftUpper)
});
test('head separation is independent of the body; no world-size change',()=>{
 const r=makeRig(new T.Group(),null,()=>true);const body=r.joints.torso.position.clone(),head=r.joints.head.position.clone();breakHead(r,.45);assert.ok(r.joints.head.position.distanceTo(head)>.1);assert.ok(r.joints.torso.position.equals(body));breakHead(r,1);assert.equal(r.joints.head.visible,false);assert.equal(r.joints.torso.visible,true);
});
test('swept arrow hit preserves zone and respects transparent mask',()=>{
 const scene=new T.Scene();const g=new T.Group();scene.add(g);g.position.z=-4;const rig=makeRig(g,null,()=>true);const r={g,hp:5,hitMeshes:rig.pieces.map(p=>p.mesh)};for(const m of r.hitMeshes)m.userData.robot=r;g.updateMatrixWorld(true);const head=rig.joints.head.getWorldPosition(new T.Vector3());head.y+=.19;const start=new T.Vector3(head.x,head.y,0),end=new T.Vector3(head.x,head.y,-6);const hit=segmentHit(start,end,[r]);assert.equal(hit.zone,'head');assert.equal(hit.object.userData.part,'head');for(const m of r.hitMeshes)m.userData.alphaCheck=()=>false;assert.equal(segmentHit(start,end,[r]),null)
});
import {largestMask} from '../dist/rakshas-rig.js';
test('rig cutout cleans disconnected islands while retaining connected limb',()=>{const w=20,h=20,data=new Uint8ClampedArray(w*h*4);for(let y=3;y<12;y++)for(let x=3;x<9;x++)data[(y*w+x)*4+3]=255;data[(18*w+18)*4+3]=255;const m=largestMask(data,w,h);assert.equal(m[5*w+5],1);assert.equal(m[18*w+18],0)})
