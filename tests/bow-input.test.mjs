import test from 'node:test';
import assert from 'node:assert/strict';
import {bindBowInput} from '../dist/bow-input.js';

class Surface extends EventTarget {
 captured=new Set();
 setPointerCapture(id){this.captured.add(id)}
 releasePointerCapture(id){this.captured.delete(id);emit(this,'lostpointercapture',{pointerId:id})}
}
function emit(target,type,props={}){
 const e=new Event(type,{cancelable:true});Object.assign(e,props);target.dispatchEvent(e);return e;
}
function setup(pointerEvents=true){
 const field=new Surface(),button=new Surface(),win=new Surface(),calls=[];
 let allowed=true;
 const input=bindBowInput({targets:[field,button],eventTarget:win,pointerEvents,
  enabled:()=>allowed,start:(id,x,y)=>{calls.push(['start',id,x,y]);return true},
  move:(x,y)=>calls.push(['move',x,y]),release:()=>calls.push(['release']),cancel:()=>calls.push(['cancel'])});
 const pointer=(target,type,id=1,x=120,y=240,extra={})=>emit(target,type,{pointerId:id,clientX:x,clientY:y,button:0,pointerType:'touch',...extra});
 return {field,button,win,calls,input,pointer,disable:()=>allowed=false};
}
test('hold, drag both axes, then release outside the draw button fires exactly once',()=>{
 const s=setup();s.pointer(s.button,'pointerdown');assert.ok(s.button.captured.has(1));
 s.pointer(s.win,'pointermove',1,180,190);s.pointer(s.win,'pointerup',1,200,170);
 s.pointer(s.button,'lostpointercapture');
 assert.deepEqual(s.calls,[['start',1,120,240],['move',180,190],['move',200,170],['release']]);
 assert.equal(s.button.captured.size,0);
});
test('pressing the playfield uses the same gesture as the draw button',()=>{
 const s=setup();s.pointer(s.field,'pointerdown');s.pointer(s.win,'pointerup');
 assert.deepEqual(s.calls,[['start',1,120,240],['move',120,240],['release']]);
});
test('another finger cannot move, release, or cancel the current draw',()=>{
 const s=setup();s.pointer(s.button,'pointerdown');s.pointer(s.field,'pointerdown',2);
 for(const type of ['pointermove','pointerup','pointercancel'])s.pointer(s.win,type,2);
 assert.deepEqual(s.calls,[['start',1,120,240]]);
 s.pointer(s.win,'pointerup');assert.equal(s.calls.at(-1)[0],'release');
});
test('pointer cancellation aborts without firing and allows the next shot',()=>{
 const s=setup();s.pointer(s.button,'pointerdown');s.pointer(s.win,'pointercancel');
 s.pointer(s.win,'pointerup');assert.deepEqual(s.calls,[['start',1,120,240],['cancel']]);
 s.pointer(s.field,'pointerdown',2);s.pointer(s.win,'pointerup',2);assert.equal(s.calls.at(-1)[0],'release');
});
test('unexpected loss of capture cancels rather than leaving a stuck bow',()=>{
 const s=setup();s.pointer(s.button,'pointerdown');s.pointer(s.button,'lostpointercapture');s.pointer(s.win,'pointerup');
 assert.deepEqual(s.calls,[['start',1,120,240],['cancel']]);
});
test('pause/reset drops a held or buffered press; its later release cannot fire',()=>{
 const s=setup();s.pointer(s.button,'pointerdown');s.input.reset();s.pointer(s.win,'pointerup');
 assert.deepEqual(s.calls,[['start',1,120,240]]);
});
test('buffered input still receives release while waiting for reload/cooldown',()=>{
 const s=setup();s.pointer(s.button,'pointerdown');s.pointer(s.win,'pointerup');
 assert.equal(s.calls.filter(c=>c[0]==='release').length,1);
 s.pointer(s.button,'pointerdown');assert.equal(s.calls.filter(c=>c[0]==='start').length,2);
});
test('Pointer Events browsers ignore compatibility touch events',()=>{
 const s=setup();s.pointer(s.button,'pointerdown');
 emit(s.button,'touchstart',{changedTouches:[{identifier:7,clientX:10,clientY:10}]});
 emit(s.win,'touchend',{changedTouches:[{identifier:7,clientX:10,clientY:10}]});
 assert.equal(s.calls.length,1);s.pointer(s.win,'pointerup');assert.equal(s.calls.at(-1)[0],'release');
});
test('legacy touch fallback tracks only the owning finger and fires once',()=>{
 const s=setup(false),touch=(target,type,id,x=120,y=240)=>emit(target,type,{changedTouches:[{identifier:id,clientX:x,clientY:y}]});
 touch(s.field,'touchstart',5);touch(s.win,'touchend',8);touch(s.win,'touchmove',5,170,180);touch(s.win,'touchend',5,170,180);
 assert.deepEqual(s.calls,[['start',5,120,240],['move',170,180],['move',170,180],['release']]);
});
test('disabled gameplay and right mouse buttons do not start a primary draw',()=>{
 const s=setup();s.pointer(s.field,'pointerdown',1,0,0,{pointerType:'mouse',button:2});
 s.disable();s.pointer(s.button,'pointerdown');assert.deepEqual(s.calls,[]);
});
