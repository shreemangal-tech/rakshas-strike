// Input and presentation share a single draw state. Pure functions make touch edge cases testable.
export const DRAW_TIME=.45, MIN_DRAW=.14, REFIT_TIME=.24, GRAVITY=1.25;
export const clamp01=v=>Math.max(0,Math.min(1,v));
export function pullProgress(startX,startY,x,y,range){
 // Intentional downward/backward pull, not arbitrary sideways movement.
 const dy=y-startY;if(dy<=9)return 0;
 return clamp01((dy-9)/Math.max(range,42));
}
export function drawProgress(elapsedSeconds,peakPull=0){return clamp01(Math.max(elapsedSeconds/DRAW_TIME,peakPull))}
export function releaseDecision(progress){return progress>=MIN_DRAW?{shoot:true,power:.24+.76*progress}:{shoot:false,power:0}}
export function smooth(value,target,dt,speed){return value+(target-value)*(1-Math.exp(-Math.max(0,dt)*speed))}
export function turnDelta(dx,dy,width,height,verticalFov){
 const h=Math.max(1,height),v=verticalFov*Math.PI/180;
 return {yaw:-dx*(2*Math.atan(Math.tan(v/2)*width/h))/Math.max(1,width),pitch:-dy*v/h}
}
export function nextChargeState({held,ammo,reloading,ready,tracking,cooldown}){
 return !tracking?'tracking':reloading?'reloading':!ammo?'empty':held?'drawing':!ready||cooldown?'nocking':'ready';
}

// One physical drag, with vertical draw distance and horizontal steering
// deliberately separated. Drag is reversible; hold is an accessible alternative.
export function beginGesture(x,y,width,height,kind='string'){
 const range=Math.max(52,Math.min(124,height*.16));
 return {kind,x,y,width:Math.max(1,width),height:Math.max(1,height),range,pull:0,aim:0,moved:false};
}
export function slideGesture(g,x,y){
 const dx=x-g.x,dy=y-g.y;
 if(Math.abs(dy)>8)g.moved=true;
 // Bottom thumb pad accepts upward pull as well as downward pull. The
 // string handle is always pulled downward from the visible nock.
 const travel=g.kind==='pad'?Math.abs(dy):Math.max(0,dy);
 g.pull=clamp01((travel-5)/g.range);
 g.aim=Math.max(-.72,Math.min(.72,dx/Math.max(80,g.width)*1.8));
 return g;
}
export function gestureCharge(g,seconds){
 if(!g)return drawProgress(seconds);
 return g.kind==='string'?g.pull:drawProgress(seconds,g.pull);
}
export function approachRadius(radius,mode){
 // Keep a meaningful approach even when WebXR finds floor very close by.
 return mode==='xr'?Math.max(5.8,radius):Math.max(5.5,radius);
}
export function gaitAdvance(cycle,distance,dt,inCombat=false){
 // 0.86 metres per complete left/right cycle; idle guard motion isn't frozen.
 return cycle+Math.max(0,distance)/.86*Math.PI*2+(inCombat?Math.max(0,dt)*1.7:0);
}

// V26 Phase 1: Perfect-Draw ("KRITIKA") golden release window right as full draw completes.
export const PERFECT_DRAW_START = .42;
export const PERFECT_DRAW_END = .74;
export function isPerfectDraw(elapsedSeconds, drawSpeedMult = 1) {
 if (!Number.isFinite(elapsedSeconds) || elapsedSeconds < 0) return false;
 const t = elapsedSeconds * Math.max(.5, drawSpeedMult || 1);
 return t >= PERFECT_DRAW_START && t <= PERFECT_DRAW_END;
}
