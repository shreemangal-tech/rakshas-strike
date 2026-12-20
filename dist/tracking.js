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
