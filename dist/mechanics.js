export const MAX_AMMO=8;
export const waveCount = wave => Math.min(Math.max(1,wave),9);
export const waveHealth = wave => 1+Math.floor((wave-1)/3);
export const pointsFor = wave => 100+25*(wave-1);
export function newRun(){return {health:100,ammo:MAX_AMMO,wave:1,score:0,hits:0,shots:0,kills:0,reloading:false}}
export function consumeShot(s){if(s.reloading||s.ammo<=0||s.health<=0)return false;s.ammo--;s.shots++;return true}
export function recordHit(s,destroyed){s.hits++;if(destroyed){s.kills++;s.score+=pointsFor(s.wave)}}
export function damage(s,n){s.health=Math.max(0,s.health-Math.max(0,n));return s.health===0}
export function finishReload(s){s.ammo=MAX_AMMO;s.reloading=false}
export function accuracy(s){return s.shots?Math.round(s.hits/s.shots*100):0}
