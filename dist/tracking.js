import * as T from './vendor/three.module.js';
const up = new T.Vector3(0,1,0);
const cameraZ = new T.Vector3(0,0,1);
const deg = Math.PI/180;
export const manualAimAllowed = mode => mode === 'demo';
export function deviceQuaternion(alpha,beta,gamma,screenAngle=0) {
  if(![alpha,beta,gamma,screenAngle].every(Number.isFinite)) return null;
  return new T.Quaternion()
    .setFromEuler(new T.Euler(beta*deg,alpha*deg,-gamma*deg,'YXZ'))
    .multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(1,0,0),-Math.PI/2))
    .multiply(new T.Quaternion().setFromAxisAngle(cameraZ,-screenAngle*deg))
    .normalize();
}
export function headingFromQuaternion(q) {
  const f = new T.Vector3(0,0,-1).applyQuaternion(q);
  return Math.atan2(-f.x,-f.z);
}
// Align the initial heading, not pitch or roll, to preserve the gravity axis.
export function headingCalibration(q) {return new T.Quaternion().setFromAxisAngle(up,headingFromQuaternion(q))}
export function alignedQuaternion(base,q) {return base.clone().invert().multiply(q).normalize()}
export function worldRobotPose(origin,angle,radius,height) {
  return new T.Vector3(origin.x-Math.sin(angle)*radius,height,origin.z-Math.cos(angle)*radius);
}
export function targetCue(camera,targets) {
  if(!targets.length)return '';
  camera.updateMatrixWorld(true);
  const local=targets.map(p=>p.clone().applyMatrix4(camera.matrixWorldInverse));
  const projected=targets.map(p=>p.clone().project(camera));
  if(projected.some((p,i)=>local[i].z<0&&Math.abs(p.x)<.88&&Math.abs(p.y)<.88))return '';
  const i=local.map(p=>Math.abs(Math.atan2(p.x,-p.z))+Math.abs(Math.atan2(p.y,Math.hypot(p.x,p.z)))*.45).reduce((b,v,i,a)=>v<a[b]?i:b,0);
  const p=local[i], screen=projected[i];
  if(p.z>=0||Math.abs(screen.x)>Math.abs(screen.y))return p.x<0?'TURN LEFT':'TURN RIGHT';
  return p.y>0?'LOOK UP':'LOOK DOWN';
}

// V26 Phase 1: Computes screen-space radial angle (degrees, 0 = up, 90 = right, -90 = left, 180 = down)
// around the crosshair pointing toward an off-screen Rakshas in AR / 3D space.
export function offscreenRadarAngle(camera, targetWorldPos) {
 if (!camera || !targetWorldPos) return { offscreen: false, angleDeg: 0 };
 camera.updateMatrixWorld(true);
 const local = targetWorldPos.clone().applyMatrix4(camera.matrixWorldInverse);
 const proj = targetWorldPos.clone().project(camera);
 if (local.z < -0.2 && Math.abs(proj.x) < 0.86 && Math.abs(proj.y) < 0.86) {
  return { offscreen: false, angleDeg: 0 };
 }
 // A target behind the player needs a horizontal turn, rather than an upward cue.
 if(local.z>=-.05)return {offscreen:true,angleDeg:local.x<0?-90:90};
 const sx = proj.x;
 const sy = proj.y;
 const angleRad = Math.atan2(sx, sy);
 return { offscreen: true, angleDeg: (angleRad * 180) / Math.PI };
}

// V26 Phase 1: Extracts real-world room ambient color & luminance from a small RGBA camera sample buffer
// so AR Rakshas match the player's actual room lighting instead of looking pasted on.
export function estimateRoomLight(pixels) {
 if (!pixels || pixels.length < 4) {
  return { r: 0.82, g: 0.88, b: 0.98, luma: 0.55, intensity: 1.15 };
 }
 let rSum = 0, gSum = 0, bSum = 0, count = 0;
 for (let i = 0; i + 3 < pixels.length; i += 4) {
  rSum += pixels[i];
  gSum += pixels[i + 1];
  bSum += pixels[i + 2];
  count++;
 }
 if (!count) return { r: 0.82, g: 0.88, b: 0.98, luma: 0.55, intensity: 1.15 };
 const r = rSum / (count * 255);
 const g = gSum / (count * 255);
 const b = bSum / (count * 255);
 const luma = 0.299 * r + 0.587 * g + 0.114 * b;
 // Keep tinted colors balanced so dark rooms stay readable while warm/cool rooms tint naturally
 const boost = Math.max(0.45, Math.min(1.0, 0.42 + luma * 0.72));
 const maxC = Math.max(r, g, b, 0.001);
 return {
  r: Math.min(1, (r / maxC) * 0.55 + 0.45) * boost,
  g: Math.min(1, (g / maxC) * 0.55 + 0.45) * boost,
  b: Math.min(1, (b / maxC) * 0.55 + 0.45) * boost,
  luma,
  intensity: Math.max(0.85, Math.min(1.85, 0.82 + luma * 0.95))
 };
}
