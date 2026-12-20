import * as T from './vendor/three.module.js';
import {approachRadius} from './controls.js';
export const SHOT_INTERVAL=.19, RELOAD_SECONDS=1.15, DAMAGE_GRACE=1.05;
export const clamp=(x,min,max)=>Math.max(min,Math.min(max,x));
export function waveLayout(wave,count,heading,radius,mode){
 const shift=wave===1?0:Math.sin(wave*1.73)*.42;
 return Array.from({length:count},(_,i)=>{
  const lane=Math.floor(i/3),slot=i%3;
  const kind=wave>=5&&wave%5===0&&i===0?'boss':wave>=3&&i%4===3?'guard':wave>=2&&i%3===2?'scout':'drone';
  const offset=[0,-.64,.64][slot]+(lane%2===1?.31:0);
  const baseAngle=heading+shift+offset;
  const minRadius=2.45+lane*1.85+(wave%5===0?.28:0);
  return {kind,baseAngle,angle:baseAngle,dist:Math.max(approachRadius(radius,mode)+lane*1.55+(slot===0?0:.24),minRadius+2.8),minRadius,phase:(i+1)*1.61,speed:kind==='scout'?1.36:kind==='boss'?.74:kind==='guard'?.89:1};
 });
}
export function robotHealth(wave,kind){return Math.min(5,1+Math.floor((wave-1)/3))+(kind==='guard'?1:kind==='boss'?4:0)}
export function updatePatrol(r,time,dt,wave){
 r.dist=Math.max(r.minRadius,r.dist-(wave===1?.67:.69+Math.min(wave*.035,.35))*r.speed*dt);
 // Bounded world-space lanes prevent accumulated sideways drift and convergence.
 r.angle=r.baseAngle+Math.sin(time*(r.dist<=r.minRadius+.02?1.65:.95)+r.phase)*(wave===1?.07:.082);
 return r.dist<=r.minRadius+.02;
}
export function attackDamage(wave,kind){return Math.min(15,7+Math.floor(wave/2))+(kind==='boss'?3:0)}
export function armAttack(robot,time,atRing){if(atRing&&robot.attackAt==null)robot.attackAt=time+1.35;return robot.attackAt!=null&&robot.attackAt-time<=.65}
export function resolveAttack(robot,time,nextDamageTime,wave){
 if(robot.attackAt==null||time<robot.attackAt)return {damage:0,nextDamageTime};
 if(time<nextDamageTime){robot.attackAt=nextDamageTime+.15;return {damage:0,nextDamageTime}}
 robot.attackAt=time+2.8+((robot.phase%1)*.45);
 return {damage:attackDamage(wave,robot.kind),nextDamageTime:time+DAMAGE_GRACE};
}
export function stepTime(now,last,cap=.15){if(!Number.isFinite(now)||!Number.isFinite(last)||last<=0)return 0;return clamp((now-last)/1000,0,cap)}
const cast=new T.Raycaster(),reticle=new T.Vector2(0,0),sphere=new T.Sphere(),entryPoint=new T.Vector3(),centerPoint=new T.Vector3();
export function nearestVirtualHit(camera,robots,precise,ndc=reticle){
 camera.updateMatrixWorld(true);
 cast.setFromCamera(ndc,camera);cast.near=.04;cast.far=25;
 let hit=null;let nearest=cast.far;
 const candidates=[];
 for(const r of robots){
  if(r.hp<=0||!r.g.visible)continue;
  r.g.updateWorldMatrix(true,false);sphere.center.copy(r.g.getWorldPosition(centerPoint));sphere.radius=r.radius*1.45;
  const entry=cast.ray.intersectSphere(sphere,entryPoint);
  if(entry){if(precise)r.g.updateWorldMatrix(false,true);candidates.push(r)}
 }
 if(precise){
  const objects=candidates.flatMap(r=>r.hitMeshes);
  const hits=cast.intersectObjects(objects,false).filter(h=>!h.object.userData.alphaCheck||h.object.userData.alphaCheck(h.uv));
  if(hits.length){const a=hits[0];return {robot:a.object.userData.robot,point:a.point,distance:a.distance,zone:a.object.userData.zone||'body',part:a.object.userData.part||'torso'}}
 }else{
  // Canvas fallback draws a stylized silhouette. Use a conservative bounding volume.
  for(const r of candidates){sphere.center.copy(r.g.getWorldPosition(centerPoint));sphere.center.y+=r.scale*.08;sphere.radius=r.radius;const p=cast.ray.intersectSphere(sphere,entryPoint);
   if(p){const d=p.distanceTo(cast.ray.origin);if(d>=cast.near&&d<nearest){nearest=d;hit={robot:r,point:p.clone(),distance:d}}}
 }
 }
 return hit||{robot:null,point:cast.ray.at(14,new T.Vector3()),distance:14};
}
export function shouldResumeCamera(mode,stream){return mode==='camera'&&(!stream||!stream.getVideoTracks().some(t=>t.readyState==='live'&&!t.muted))}
export function adaptiveAim(current,target,dt){const angle=current.angleTo(target);const factor=angle>.12?1:1-Math.exp(-Math.min(dt,.12)*45);return current.slerp(target,factor).normalize()}
export function cameraFov(videoW,videoH,displayW,displayH){
 if(![videoW,videoH,displayW,displayH].every(x=>Number.isFinite(x)&&x>0)) return 62;
 // Approximate a 70-degree wider-axis camera and account for object-fit: cover cropping.
 const va=videoW/videoH,da=displayW/displayH;
 const tan=Math.tan(70*Math.PI/360)/Math.max(va,1);
 return clamp(2*Math.atan(tan*Math.min(1,va/da))*180/Math.PI,25,85);
}

// V27 Phase 2: Guard forged bronze Khetaka shield defense & shatter resolution.
// Headshots, leg shots, and stunned/staggered Guards bypass the shield.
// Indra Vajra, Brahmastra, or Kritika Perfect-Draw shots shatter the shield immediately!
export function resolveShieldHit(robot, zone = 'body', astraId = 'steel', perfect = false, staggered = false) {
 if (!robot || robot.kind !== 'guard' || !(robot.shieldHp > 0)) {
  return { blocked: false, shattered: false, remaining: 0 };
 }
 if (staggered || zone === 'head' || zone === 'leg') {
  return { blocked: false, shattered: false, remaining: robot.shieldHp };
 }
 const instantBreak = perfect || astraId === 'vajra' || astraId === 'brahma' || astraId === 'agni';
 if (instantBreak) {
  return { blocked: false, shattered: true, remaining: 0 };
 }
 const next = Math.max(0, robot.shieldHp - 1);
 return { blocked: next > 0, shattered: next === 0, remaining: next };
}

// V27 Phase 2: Multi-phase Obsidian King boss progression (1 = Royal, 2 = Wrath, 3 = Enraged).
export function bossPhaseForHp(hp, maxHp) {
 if (!Number.isFinite(hp) || !Number.isFinite(maxHp) || maxHp <= 0) return 1;
 const ratio = hp / maxHp;
 if (ratio <= 0.32) return 3;
 if (ratio <= 0.66) return 2;
 return 1;
}

export function pendingBossPhases(robot) {
 if (!robot || robot.kind !== 'boss' || !(robot.hp > 0)) return [];
 const current = robot.bossPhase || 1;
 const target = bossPhaseForHp(robot.hp, robot.maxHp);
 return Array.from({length: Math.max(0, target - current)}, (_, i) => current + i + 1);
}
