// One owner per draw. Pointer Events and the legacy touch fallback never run together.
export function bindBowInput({targets,eventTarget,enabled,start,move,release,cancel,pointerEvents=true}){
 let active=null;
 const listeners=[];
 const listen=(target,type,handler)=>{target.addEventListener(type,handler,{passive:false});listeners.push([target,type,handler])};
 const reset=()=>{
  const old=active;active=null;
  if(old&&pointerEvents){try{old.target.releasePointerCapture(old.id)}catch{}}
 };
 const begin=(target,id,x,y,event)=>{
  if(active||!enabled(target,event))return;
  event.preventDefault();
  if(!start(id,x,y))return;
  active={id,target};
  if(pointerEvents){try{target.setPointerCapture(id)}catch{}}
 };
 const update=(id,x,y,event)=>{
  if(active?.id!==id)return;
  event.preventDefault();move(x,y);
 };
 const end=(id,x,y,event,aborted=false)=>{
  if(active?.id!==id)return;
  event.preventDefault();
  // Clear ownership before releasing capture: lostpointercapture must not cancel a shot.
  reset();
  if(aborted)cancel();else{move(x,y);release()}
 };
 for(const target of targets){
  if(pointerEvents){
   listen(target,'pointerdown',e=>{if(e.button===0||e.pointerType==='touch')begin(target,e.pointerId,e.clientX,e.clientY,e)});
   listen(target,'lostpointercapture',e=>{if(active?.id===e.pointerId){reset();cancel()}});
  }else{
   listen(target,'touchstart',e=>{const t=e.changedTouches[0];if(t)begin(target,t.identifier,t.clientX,t.clientY,e)});
  }
 }
 if(pointerEvents){
  listen(eventTarget,'pointermove',e=>update(e.pointerId,e.clientX,e.clientY,e));
  listen(eventTarget,'pointerup',e=>end(e.pointerId,e.clientX,e.clientY,e));
  listen(eventTarget,'pointercancel',e=>end(e.pointerId,e.clientX,e.clientY,e,true));
 }else{
  const changed=(e,fn)=>{for(const t of e.changedTouches)fn(t.identifier,t.clientX,t.clientY,e)};
  listen(eventTarget,'touchmove',e=>changed(e,update));
  listen(eventTarget,'touchend',e=>changed(e,end));
  listen(eventTarget,'touchcancel',e=>changed(e,(id,x,y,event)=>end(id,x,y,event,true)));
 }
 return {reset,dispose(){reset();for(const [target,type,handler] of listeners)target.removeEventListener(type,handler)}};
}
