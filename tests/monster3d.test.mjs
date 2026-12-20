import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs';
import * as T from '../dist/vendor/three.module.js';
import {compileMonster,createMonster,poseMonster,tintMonster,dissolveHead,spriteFrame,chargeFraction} from '../dist/monster3d.js';
import {segmentHit} from '../dist/archery.js';
const raw=JSON.parse(fs.readFileSync(new URL('../dist/assets/rakshas3d.json',import.meta.url)));
const model=compileMonster(raw);
test('actual detailed original 3D geometry, finite vertices and independent joints',()=>{
 assert.ok(raw.meshes.reduce((n,m)=>n+m.p.length/3,0)>20000);
 const a=createMonster(new T.Scene(),'drone',model);assert.equal(a.joints.foreL.parent,a.joints.upperL);assert.equal(a.joints.shinL.parent,a.joints.thighL);assert.equal(a.joints.footR.parent,a.joints.shinR);
 for(const {geometry} of model.meshes){assert.ok(geometry.index.count>0);assert.ok(geometry.attributes.position.array.every(Number.isFinite));assert.ok(geometry.index.array.every(i=>i<geometry.attributes.position.count))}
});
test('3D monsters use the same geometry and size across types',()=>{
 const heights=['drone','boss','scout','guard'].map(k=>{const a=createMonster(new T.Scene(),k,model);return new T.Box3().setFromObject(a.g).getSize(new T.Vector3()).y});
 for(const h of heights){assert.ok(h>1.9&&h<2.1);assert.equal(h,heights[0])}
});
test('walk cycle rotates shoulders hips and knees independently, then settles at rest',()=>{
 const a=createMonster(new T.Scene(),'drone',model);poseMonster(a,Math.PI/2,1);
 assert.ok(a.joints.upperL.rotation.x*a.joints.upperR.rotation.x<0);assert.ok(a.joints.thighL.rotation.x*a.joints.thighR.rotation.x<0);assert.ok(a.joints.shinR.rotation.x<0);
 poseMonster(a,0,0,1);assert.ok(Math.abs(a.joints.upperR.rotation.x)>1);poseMonster(a,0,0);assert.ok(Math.abs(a.joints.thighL.rotation.x)<1e-9);
});
test('virtual monster body-zone hit agrees with actual 3D geometry',()=>{
 const a=createMonster(new T.Scene(),'drone',model);a.g.position.z=-4;const r={g:a.g,hp:3,hitMeshes:a.hitMeshes};for(const m of a.hitMeshes)m.userData.robot=r;
 const hit=(y)=>segmentHit(new T.Vector3(0,y,0),new T.Vector3(0,y,-8),[r]);
 assert.equal(hit(.91)?.zone,'head');assert.equal(hit(.35)?.zone,'body');assert.equal(hit(2),null);
});
test('draw control charges monotonically with time or peak pull',()=>{assert.equal(chargeFraction(0,0,.68),0);assert.equal(chargeFraction(.68,0,.68),1);assert.equal(chargeFraction(.1,.8,.68),.8);assert.ok(chargeFraction(.6,.4,.68)>.8)});
test('fallback atlas selects only valid animation frames and death does not alter body scale',()=>{
 for(let t=-100;t<100;t+=.1)assert.ok(spriteFrame(t,1,0,0)>=0&&spriteFrame(t,1,0,0)<24);
 assert.equal(spriteFrame(0,0,0,0),24);assert.equal(spriteFrame(0,0,.85,0),31);assert.equal(spriteFrame(0,0,0,.9),36);
 const a=createMonster(new T.Scene(),'boss',model);dissolveHead(a,1);assert.equal(a.joints.head.visible,false);assert.deepEqual(a.g.scale.toArray(),[1,1,1]);tintMonster(a,0,.3);assert.equal(a.materials[0].opacity,.3);
});
