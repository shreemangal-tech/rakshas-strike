import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs';
import * as T from '../dist/vendor/three.module.js';
import {compileMonster,createMonster,poseMonster,tintMonster,dissolveHead,spriteFrame,chargeFraction,buildRakshasWeapon,poseDeath,groundDeath} from '../dist/monster3d.js';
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

test('buildRakshasWeapon creates original PBR forged weapons for every archetype',()=>{
 for(const kind of ['drone','scout','guard','boss']){
  const a=createMonster(new T.Scene(),kind,model);
  const w=buildRakshasWeapon(kind,a);
  assert.ok(w.mainWeapon,'main weapon exists for '+kind);
  assert.ok(w.weaponFlare,'weapon flare exists for '+kind);
  assert.ok(w.geometries.length>=4,'detailed multi-part geometry for '+kind);
  assert.ok(w.materials.some(m=>m.isMeshPhysicalMaterial&&m.metalness>=.8),'forged PBR metallic material for '+kind);
  if(kind==='guard')assert.ok(w.offWeapon,'guard carries embossed Khetaka shield');
  assert.equal(new Set(w.geometries).size,w.geometries.length,'weapon geometries have unique disposal ownership');
  for(const geo of w.geometries)assert.ok(geo.attributes.position.array.every(Number.isFinite),'weapon vertices are finite');
 }
});
test('poseDeath animates multi-stage articulated collapse without altering body scale',()=>{
 const a=createMonster(new T.Scene(),'drone',model);
 const p1=poseDeath(a,.12,'body',1);
 const p2=poseDeath(a,.42,'body',1);
 const p3=poseDeath(a,.75,'body',1);
 assert.equal(p1.slammed,false);
 assert.equal(p3.slammed,true);
 assert.ok(p3.dropY<p2.dropY&&p2.dropY<p1.dropY,'body drops progressively to floor');
 assert.ok(Math.abs(a.joints.shinL.rotation.x)>.5,'knees buckle on collapse');
 assert.ok(Math.abs(a.joints.upperR.rotation.z)>.4,'arms splay during death');
 assert.deepEqual(a.g.scale.toArray(),[1,1,1]);
});

test('death collapse stays above the arena floor at normal and boss scale, ignoring HUD geometry',()=>{
 const bounds=new T.Box3(),body=new T.Box3();
 for(const kind of ['drone','scout','guard','boss']){
  const a=createMonster(new T.Scene(),kind,model),scale=kind==='boss'?1.18:1;
  a.g.scale.setScalar(scale);
  const hud=new T.Mesh(new T.PlaneGeometry(1,1),new T.MeshBasicMaterial());
  hud.position.y=-20;a.g.add(hud);
  for(const floor of [0,1.2])for(const zone of ['body','head'])for(const seed of [-1,1])for(let step=0;step<=20;step++){
   const t=step/20,pose=poseDeath(a,t,zone,seed);
   a.g.position.y=floor+.74*scale+pose.dropY*scale;
   const lift=groundDeath(a,floor);body.makeEmpty();
   for(const mesh of a.hitMeshes)body.union(bounds.copy(mesh.geometry.boundingBox).applyMatrix4(mesh.matrixWorld));
   assert.ok(body.min.y>=floor+.009999,'body does not sink at '+kind+' '+t);
   assert.ok(lift<1.5,'HUD planes must not lift the body');
   assert.deepEqual(a.g.scale.toArray(),[scale,scale,scale]);
  }
  hud.geometry.dispose();hud.material.dispose();
 }
});

test('dropping each forged weapon preserves its world pose under a scaled actor',()=>{
 for(const kind of ['drone','scout','guard','boss']){
  const scene=new T.Scene(),a=createMonster(scene,kind,model),w=buildRakshasWeapon(kind,a);
  a.g.position.set(2,.9,-5);a.g.rotation.y=.7;a.g.scale.setScalar(1.18);
  poseMonster(a,1.2,.8,.4);scene.updateMatrixWorld(true);
  for(const obj of [w.mainWeapon,w.offWeapon].filter(Boolean)){
   const before=obj.matrixWorld.clone();scene.attach(obj);obj.updateWorldMatrix(true,true);
   assert.ok(before.elements.every((v,i)=>Math.abs(v-obj.matrixWorld.elements[i])<1e-8));
   assert.equal(obj.parent,scene);
  }
 }
});
