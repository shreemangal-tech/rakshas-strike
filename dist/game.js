import * as T from './vendor/three.module.js';
import {ARROW_LENGTH,DRAW_SECONDS,arrowPower,arrowSpeed,zoneDamage,ZONE_LABELS,dragFraction,bowNock,flexPoint,buildRakshas,buildBow,updateBow,buildArrow,styleArrowAstra,segmentHit,segmentHitsBolt,ballisticDirection,aimBow} from './archery.js?v=17';
import {loadMonster,createMonster,poseMonster,tintMonster,dissolveHead,spriteFrame,chargeFraction} from './monster3d.js?v=17';
import {deviceQuaternion,headingCalibration,alignedQuaternion,headingFromQuaternion,worldRobotPose,manualAimAllowed,targetCue} from './tracking.js';
import {SHOT_INTERVAL,RELOAD_SECONDS,waveLayout,robotHealth,updatePatrol,armAttack,resolveAttack,stepTime,nearestVirtualHit,shouldResumeCamera,adaptiveAim,cameraFov} from './gameplay.js?v=17';
import {DRAW_TIME,MIN_DRAW,REFIT_TIME,GRAVITY,pullProgress,drawProgress,releaseDecision,smooth,turnDelta,nextChargeState,beginGesture,slideGesture,gestureCharge,gaitAdvance} from './controls.js?v=20';
import {MAX_AMMO,waveCount,waveHealth,newRun,consumeShot,recordHit,damage,finishReload,accuracy} from './mechanics.js';
import {SoundEngine} from './audio.js?v=18';
import {ASTRAS,MAX_ASTRA_ENERGY,getAstra,canInvokeAstra,spendAstraEnergy,gainAstraEnergy} from './astras.js?v=17';
import {defaultModifiers,applyBoon,pickBoons,detectElementalCombo} from './boons.js?v=17';
import {createVolumetricFireMaterial,createStormSkyMaterial} from './shaders.js?v=17';
import {SelectiveBloomPipeline} from './bloom.js?v=17';

const $=id=>document.getElementById(id);
const dom=Object.fromEntries([
 'camera','viewport','home','hud','modal','modalTitle','modalKicker','modalBody','modalActions','closeModal',
 'healthText','healthBar','wave','remaining','score','ammo','ammoMax','reloadState','reload','fire','aim','aimChargeRing',
 'hitmark','banner','bannerTitle','bannerSub','danger','modeTag','hint','lookArea','toast','homeBest','homeError',
 'startCamera','startXR','startDemo','pauseBtn','placement','placeArena','estimatedFloor','cancelXR','placeTitle',
 'placeHelp','xrAvailability','targetCue','trackingNotice','reloadProgress','attackNotice','combo','versionLabel',
 'startStatus','drawMeter','drawText','fireLabel','impactText','drawHandle','aimZone','cancelDraw','recenterBtn',
 'drawZone','threatLeft','threatRight','quickGuide','bossBar','bossFill','bossHpText','floatingLayer','fpsLockBtn','astraDock','astraBar','energyFill','energyText','astraActiveName','mantraBanner','astraVignette','dhyanaBtn','dhyanaFill','dhyanaVignette','boonModal','boonCards','skipBoon'
].map(id=>[id,$(id)]));

const settings={sound:true,vibration:true,autoReload:true,graphics:'auto',sensitivity:1.0};
try{
 const saved=JSON.parse(localStorage.getItem('rs-settings')||'{}');
 for(const key of ['sound','vibration','autoReload'])if(typeof saved?.[key]==='boolean')settings[key]=saved[key];
 if(['auto','high','performance'].includes(saved?.graphics))settings.graphics=saved.graphics;
 if(Number.isFinite(saved?.sensitivity)&&saved.sensitivity>=.5&&saved.sensitivity<=2)settings.sensitivity=saved.sensitivity;
}catch{}
function persistSettings(){try{localStorage.setItem('rs-settings',JSON.stringify(settings))}catch{}}

const sfx=new SoundEngine();
sfx.setEnabled(settings.sound);
function sound(kind,power=1){sfx.play(kind,power)}
function unlockSound(){sfx.unlock()}

let best=0;try{const stored=Number(localStorage.getItem('rs-archery-best'));best=Number.isFinite(stored)&&stored>=0?Math.floor(stored):0}catch{}dom.homeBest.textContent=best;

let renderer,canvasFallback=false,scene,view,world,blaster,flash,keyLight,lightningLight=null,astraFlyLight=null,combatFlashLight=null,combatFlashPower=0,arShadowFloor,brazierLights=[],brazierFireMat=null,emberPoints=null,horizonMesh=null,bloom=null,bloomAutoOff=false,stormSky=null,skyFlash=0,sparkPool=null;
let effects=[],robots=[],stream=null,mode='demo',running=false,paused=false,starting=false,ended=false,run=newRun(),time=0,last=0,reloadAt=0,nextWave=0,hitUntil=0,bannerUntil=0,damageUntil=0,recoil=0,shotAt=-1,toastTimer=0;
let yaw=0,pitch=0,drag=null,orientation=null,orientationBase=null,cameraTouchFallback=false;
let orientationStamp=0,xrSession=null,xrHitSource=null,xrHitPoint=null,xrPlacer=null,xrPlacementStarted=0,trackingReady=true;
let heldFire=false,heldPointer=null,nextDamageTime=0,streak=0,bestStreak=0,qualityScale=1.25,qualityAt=0,avgFrame=.016,rawOrientation=null,activeReference=null,referenceReset=false,streamInterrupted=false,resumeBusy=false,graphicsLost=false,runGeneration=0;
let activeTouchId=null,pendingShot=null,aimX=0,drawSource=null,xrPlacementPending=false,xrNativeSource=null,lastPointerAt=0;
let bow,drawAt=0,arrows=[],fallen=[],embedded=[],enemyBolts=[],impactUntil=0,drawCue=false,gesture=null,impactAnchor=null,visualDraw=0,lastAim=null,aimAt=-1,drawReleaseAt=-1,nextFootstep=0;
let baseFov=61,currentFov=61,fovPunch=0,shakePower=0,astraEnergy=MAX_ASTRA_ENERGY,selectedAstra='steel',dhyanaFocus=100,dhyanaActive=false,hitStopUntil=0,mods=defaultModifiers(),activeBoons=null,boonOpenAt=0;
let wantDraw=null,rightDrag=null,multiKillCount=0,multiKillAt=0,lastReloadPct=-1,lastDhyanaPct=-1,lastDrawPct=-1,lastDangerOp='';
const _v1=new T.Vector3(),_v2=new T.Vector3(),_v3=new T.Vector3(),_q1=new T.Quaternion(),_c1=new T.Color(),_c2=new T.Color(),_c3=new T.Color();
const keysHeld=new Set();
const isDesktopFine=()=>window.matchMedia?.('(hover: hover) and (pointer: fine)')?.matches;
const isCompactTouch=()=>!isDesktopFine()||window.innerWidth<=768;
const isPointerLocked=()=>document.pointerLockElement===dom.lookArea;

const atlas=new Image();atlas.src="./assets/rakshas-animation.webp?v=8";
const bowAtlas=new Image();bowAtlas.src='./assets/bow-animation.webp?v=8';
const arenaArt=new Image();arenaArt.src='./assets/arena.webp';
let arenaTexture=null,envRT=null;
let monsterData=null;
const monsterReady=loadMonster().then(data=>{monsterData=data;return data}).catch(error=>{console.error(error);return null});
let arenaOrigin=new T.Vector3(),arenaHeading=0,arenaFloor=0,arenaDistance=5.5;
const app=$('app');
let modalType='';
const Y=new T.Vector3(0,1,0);
const mats={};
const material=(key,color,metalness=.2,roughness=.5,emissive=0,emissiveIntensity=0)=>mats[key]??(mats[key]=new T.MeshStandardMaterial({color,metalness,roughness,emissive,emissiveIntensity}));
const geo={};
const geometry=(type,args)=>{let key=type+args.join(',');return geo[key]??(geo[key]=new T[type](...args))};

function mesh(parent,type,args,mat,x=0,y=0,z=0,rx=0,ry=0,rz=0){
 const m=new T.Mesh(geometry(type,args),mat);
 m.position.set(x,y,z);m.rotation.set(rx,ry,rz);parent.add(m);return m;
}
function group(parent,x=0,y=0,z=0){const g=new T.Group();g.position.set(x,y,z);parent.add(g);return g}

// Procedural weathered stone slab texture for grounded 3D temple courtyard
function makeStoneFloorTexture(){
 const c=document.createElement('canvas');c.width=c.height=512;
 const ctx=c.getContext('2d');
 ctx.fillStyle='#24211d';ctx.fillRect(0,0,512,512);
 const rows=8,cols=6,rw=512/cols,rh=512/rows;
 for(let r=0;r<rows;r++){
  const offset=(r%2)*(rw*.5);
  for(let col=-1;col<=cols;col++){
   const x=col*rw+offset,y=r*rh;
   const shade=36+((r*17+col*31)&15);
   const warm=((r*7+col*13)%9)-4;
   ctx.fillStyle=`rgb(${shade+6+warm},${shade+3+warm},${shade-2})`;
   ctx.fillRect(x+2,y+2,rw-4,rh-4);
   for(let s=0;s<28;s++){
    const sx=x+4+((s*37+r*19)%Math.floor(rw-8)),sy=y+4+((s*29+col*23)%Math.floor(rh-8));
    ctx.fillStyle=s%3===0?'rgba(14,12,10,0.28)':'rgba(128,112,92,0.12)';
    ctx.fillRect(sx,sy,2+(s%3),2);
   }
   if((r*5+col*3)%7===0){
    ctx.fillStyle='rgba(44,64,42,0.28)';
    ctx.fillRect(x+2,y+2,rw-4,6);
   }
  }
 }
 const tex=new T.CanvasTexture(c);
 tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.repeat.set(14,14);
 tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=8;
 return tex;
}

function makeGlowSprite(){
 const c=document.createElement('canvas');c.width=c.height=64;
 const ctx=c.getContext('2d');
 const g=ctx.createRadialGradient(32,32,2,32,32,30);
 g.addColorStop(0,'rgba(255,232,165,1)');
 g.addColorStop(.35,'rgba(255,148,54,0.65)');
 g.addColorStop(1,'rgba(255,90,20,0)');
 ctx.fillStyle=g;ctx.fillRect(0,0,64,64);
 const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;return t;
}
function makeHorizonAlphaMap(){
 const c=document.createElement('canvas');c.width=8;c.height=128;
 const ctx=c.getContext('2d');
 const g=ctx.createLinearGradient(0,0,0,128);
 g.addColorStop(0,'#000000');
 g.addColorStop(.42,'#888888');
 g.addColorStop(.72,'#ffffff');
 g.addColorStop(1,'#ffffff');
 ctx.fillStyle=g;ctx.fillRect(0,0,8,128);
 return new T.CanvasTexture(c);
}

function applyGraphicsSettings(){
 if(!renderer||canvasFallback)return;
 const hi=settings.graphics==='high',perf=settings.graphics==='performance';
 qualityScale=hi?Math.min(window.devicePixelRatio||1,2):perf?.85:Math.min(window.devicePixelRatio||1,1.35);
 renderer.setPixelRatio(qualityScale);
 renderer.shadowMap.enabled=!perf;
 if(keyLight)keyLight.castShadow=!perf;
 resize();
}

function init(){
 if(renderer)return true;
 try{
  renderer=new T.WebGLRenderer({alpha:true,antialias:true,powerPreference:'high-performance'});
  renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,qualityScale));
  renderer.setClearColor(0x000000,0);
  renderer.outputColorSpace=T.SRGBColorSpace;
  renderer.toneMapping=T.ACESFilmicToneMapping;
  renderer.toneMappingExposure=1.18;
  renderer.shadowMap.enabled=settings.graphics!=='performance';
  renderer.shadowMap.type=T.PCFSoftShadowMap;
  dom.viewport.appendChild(renderer.domElement);
 }catch(e){
  canvasFallback=true;
  const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');
  if(!ctx){dom.homeError.textContent='Graphics are unavailable in this browser.';dom.homeError.hidden=false;return false}
  dom.viewport.appendChild(canvas);
  renderer={domElement:canvas,setSize(w,h){canvas.width=w;canvas.height=h},render(){renderCanvas(ctx,canvas)},clear(){ctx.clearRect(0,0,canvas.width,canvas.height)}};
 }

 scene=new T.Scene();
 view=new T.PerspectiveCamera(62,1,.04,95);
 view.position.set(0,1.5,0);
 scene.add(view);

 // Moonlit twilight hemisphere + crisp directional shadow key + cool moon rim + warm player torch fill
 scene.add(new T.HemisphereLight(0xd2e2fa,0x3a2a1e,1.1));
 keyLight=new T.DirectionalLight(0xffe2be,2.55);
 keyLight.position.set(-5,11,6);
 keyLight.castShadow=settings.graphics!=='performance';
 keyLight.shadow.mapSize.set(1024,1024);
 keyLight.shadow.camera.near=1;keyLight.shadow.camera.far=32;
 keyLight.shadow.camera.left=-12;keyLight.shadow.camera.right=12;
 keyLight.shadow.camera.top=12;keyLight.shadow.camera.bottom=-12;
 keyLight.shadow.bias=-0.0005;keyLight.shadow.normalBias=0.025;
 scene.add(keyLight);scene.add(keyLight.target);

 const rim=new T.DirectionalLight(0x88b4e8,1.25);
 rim.position.set(6,4,-8);
 scene.add(rim);
 lightningLight=new T.DirectionalLight(0xd8e8ff,0);
 lightningLight.position.set(0,18,-4);
 scene.add(lightningLight);
 // Persistent pooled dynamic combat lights (prevents WebGL PBR shader recompilation hitches!)
 astraFlyLight=new T.PointLight(0xff7a20,0,10,1.6);
 scene.add(astraFlyLight);
 combatFlashLight=new T.PointLight(0xff6418,0,12,1.5);
 scene.add(combatFlashLight);

 // Warm player-side torch fill so approaching Rakshas muscles, normal-mapped skin & bronze armor gleam
 const playerTorch=new T.PointLight(0xffb468,4.2,13,1.5);
 playerTorch.position.set(0.35,0.2,0.4);
 view.add(playerTorch);

 // Transparent shadow-catcher floor for AR & Motion Camera modes
 arShadowFloor=new T.Mesh(new T.PlaneGeometry(40,40),new T.ShadowMaterial({opacity:0.42}));
 arShadowFloor.rotation.x=-Math.PI/2;
 arShadowFloor.receiveShadow=true;
 arShadowFloor.visible=false;
 scene.add(arShadowFloor);

 world=group(scene);
 makeWorld();
 makeBlaster();
 if(!canvasFallback){
  try{bloom=new SelectiveBloomPipeline(renderer,window.innerWidth||800,window.innerHeight||600,{strength:.64,threshold:.76,blurDivisor:3,samples:2})}catch{bloom=null}
  initSparkPool();
 }

 if(!canvasFallback){
  const pmrem=new T.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  new T.TextureLoader().load('./assets/arena.webp',t=>{
   t.colorSpace=T.SRGBColorSpace;
   t.mapping=T.EquirectangularReflectionMapping;
   arenaTexture=t;
   try{
    envRT=pmrem.fromEquirectangular(t);
    scene.environment=envRT.texture;
   }catch{}
   pmrem.dispose();
   if(horizonMesh){
    t.wrapS=T.RepeatWrapping;t.repeat.set(2,1);
    horizonMesh.material.map=t;
    horizonMesh.material.needsUpdate=true;
   }
  });
 }

 applyGraphicsSettings();
 window.addEventListener('resize',resize);
 if(!canvasFallback){
  renderer.domElement.addEventListener('webglcontextlost',e=>{
   e.preventDefault();graphicsLost=true;setTrackingReady(false);stopHeldFire();
   if(xrSession)xrSession.end().catch(()=>{});
   else if(running){pause();dom.modalBody.innerHTML='<p>Graphics context lost. Return to menu or wait for graphics to recover.</p>'}
  });
  renderer.domElement.addEventListener('webglcontextrestored',()=>{
   graphicsLost=false;if(mode==='demo'&&!ended)setTrackingReady(true);
   if(running)toast('Graphics restored. Resume when ready.');
  });
 }
 return true;
}

function resize(){
 if(!renderer||xrSession)return;
 const w=window.innerWidth,h=window.innerHeight;
 view.aspect=w/h;
 baseFov=h>w?74:61;
 if(mode==='camera'&&dom.camera.videoWidth)baseFov=cameraFov(dom.camera.videoWidth,dom.camera.videoHeight,w,h);
 currentFov=baseFov;
 view.fov=currentFov;
 view.updateProjectionMatrix();
 renderer.setSize(w,h,false);
 if(bloom&&!canvasFallback){const pr=renderer.getPixelRatio?.()||1;bloom.resize(Math.floor(w*pr),Math.floor(h*pr))}
}

function makeWorld(){
 const stoneTex=!canvasFallback?makeStoneFloorTexture():null;
 const floorMat=new T.MeshStandardMaterial({
  color:0x6f685f,roughness:.88,metalness:.06,
  map:stoneTex,bumpMap:stoneTex,bumpScale:.035,envMapIntensity:.7
 });
 const floor=new T.Mesh(new T.PlaneGeometry(80,80),floorMat);
 floor.rotation.x=-Math.PI/2;floor.receiveShadow=true;world.add(floor);

 const horizonMat=new T.MeshBasicMaterial({color:0xb8a898,side:T.BackSide,fog:true,transparent:!canvasFallback,alphaMap:!canvasFallback?makeHorizonAlphaMap():null,depthWrite:false});
 horizonMesh=new T.Mesh(new T.CylinderGeometry(34,34,18,48,1,true),horizonMat);
 horizonMesh.position.y=6.5;
 horizonMesh.renderOrder=-5;
 world.add(horizonMesh);
 if(!canvasFallback){
  stormSky=new T.Mesh(new T.SphereGeometry(44,32,20),createStormSkyMaterial());
  stormSky.renderOrder=-10;
  world.add(stormSky);
  brazierFireMat=createVolumetricFireMaterial({intensity:1.75,opacity:.96});
 }

 const stone=material('stone',0x443d35,.06,.90),moss=material('moss',0x364435,.04,.94),trim=material('trim',0x7a6244,.25,.72),fireMat=material('fire',0xffb148,.1,.35,0xff5900,3.2);
 brazierLights=[];
 for(let i=0;i<14;i++){
  const a=i*Math.PI/7,p=group(world,Math.sin(a)*12.5,0,Math.cos(a)*12.5);p.rotation.y=a;
  const base=mesh(p,'BoxGeometry',[1.45,.36,1.45],stone,0,.18,0);base.castShadow=true;base.receiveShadow=true;
  for(let j=0;j<5;j++){
   const block=mesh(p,'BoxGeometry',[.86,.60,.88],j%3===0?moss:stone,0,.56+j*.58,0,0,j*.035,0);
   block.castShadow=true;block.receiveShadow=true;
  }
  const cap=mesh(p,'BoxGeometry',[1.2,.22,1.16],trim,0,3.42,0);cap.castShadow=true;
  if(i%2===0){
   mesh(p,'CylinderGeometry',[.30,.15,.19,10],trim,0,3.58,0);
   let flame;
   if(brazierFireMat){
    flame=group(p,0,3.96,0);
    for(let k=0;k<2;k++){const pl=new T.Mesh(geometry('PlaneGeometry',[.68,.95]),brazierFireMat);pl.rotation.y=k*Math.PI/2;flame.add(pl)}
   }else flame=mesh(p,'ConeGeometry',[.20,.58,7],fireMat,0,3.84,0);
   if(brazierLights.length<4&&(i===0||i===4||i===8||i===12)){
    const light=new T.PointLight(0xff8c36,16,18,1.7);
    light.position.set(0,4.15,0);
    p.add(light);
    brazierLights.push({light,flame,phase:i*1.7});
   }
  }
 }

 for(let i=0;i<3;i++){
  const r=3.6+i*2.5;
  mesh(world,'RingGeometry',[r,r+.055,96],new T.MeshBasicMaterial({color:0xa88f64,side:T.DoubleSide,transparent:true,opacity:.32}),0,.016,0,-Math.PI/2);
 }
 for(let i=0;i<26;i++){
  const a=i*Math.PI/13,r=9.2+(i%3)*2.2;
  const rock=mesh(world,'DodecahedronGeometry',[.46+(i%3)*.12,0],i%2?moss:stone,Math.cos(a)*r,.22,Math.sin(a)*r,0,i,0);
  rock.castShadow=true;rock.receiveShadow=true;
 }

 if(!canvasFallback){
  const count=120,pos=new Float32Array(count*3),vel=new Float32Array(count);
  for(let i=0;i<count;i++){
   const ang=Math.random()*Math.PI*2,rad=2+Math.random()*14;
   pos[i*3]=Math.cos(ang)*rad;pos[i*3+1]=.3+Math.random()*5.5;pos[i*3+2]=Math.sin(ang)*rad;
   vel[i]=.18+Math.random()*.36;
  }
  const pg=new T.BufferGeometry();pg.setAttribute('position',new T.BufferAttribute(pos,3));
  const pm=new T.PointsMaterial({map:makeGlowSprite(),size:.14,transparent:true,opacity:.75,depthWrite:false,blending:T.AdditiveBlending,color:0xffc573});
  emberPoints=new T.Points(pg,pm);emberPoints.userData.vel=vel;world.add(emberPoints);
 }
}

function makeBlaster(){bow=buildBow(view);blaster=bow.g;blaster.scale.setScalar(.70);flash=group(blaster,0,.018,-.5);flash.visible=false}

function robotModel(wave,slot){
 const {kind}=slot,actor=createMonster(scene,kind,monsterData),{g,hitMeshes}=actor;
 const scale=1;g.scale.setScalar(scale);
 const shadow=mesh(g,'CircleGeometry',[.50,32],new T.MeshBasicMaterial({color:0x000000,transparent:true,opacity:.38,depthWrite:false}),0,-.72,0,-Math.PI/2);shadow.scale.y=.78;
 const bar=group(g,0,1.35,0);
 const frame=mesh(bar,'PlaneGeometry',[.72,.075],new T.MeshBasicMaterial({color:0xc89b5a,transparent:true,opacity:.65,depthTest:false}),0,0,-.002);frame.renderOrder=4;
 const bg=mesh(bar,'PlaneGeometry',[.68,.052],new T.MeshBasicMaterial({color:0x17100a,depthTest:false}));bg.renderOrder=5;
 const fill=mesh(bar,'PlaneGeometry',[.66,.034],new T.MeshBasicMaterial({color:kind==='boss'?0xff6b2b:0xffa852,depthTest:false}),0,0,.003);fill.renderOrder=6;
 const chargeRing=mesh(g,'RingGeometry',[.47,.54,36],new T.MeshBasicMaterial({color:kind==='boss'?0xff471a:0xff7641,side:T.DoubleSide,transparent:true,opacity:0,depthWrite:false}),0,-.70,0,-Math.PI/2);chargeRing.visible=false;
 const wpnMats=[];
 const darkIron=new T.MeshStandardMaterial({color:0x2b2422,metalness:.82,roughness:.36});
 const wpnColor=kind==='scout'?0x6eff3a:kind==='guard'?0xa266ff:kind==='boss'?0xff3d0e:0xff6a1c;
 const wpnGlow=new T.MeshBasicMaterial({color:wpnColor,transparent:true,opacity:.92,blending:T.AdditiveBlending});
 wpnMats.push(darkIron,wpnGlow);
 const flareMat=new T.MeshBasicMaterial({color:wpnColor,transparent:true,opacity:0,depthWrite:false,blending:T.AdditiveBlending});
 wpnMats.push(flareMat);
 const weaponFlare=new T.Mesh(geometry('OctahedronGeometry',[.14,1]),flareMat);
 weaponFlare.visible=false;
 if(kind==='scout'&&actor.joints.handL){
  // Asura Archer: Dark curved Rakshas Bow + glowing string in left hand
  const rBow=group(actor.joints.handL,0,.04,.08);
  mesh(rBow,'TorusGeometry',[.34,.022,6,18,Math.PI*1.15],darkIron,0,0,0,0,0,-Math.PI*.57);
  mesh(rBow,'CylinderGeometry',[.006,.006,.64,6],wpnGlow,-.16,0,0);
  weaponFlare.position.set(0,.02,.22);actor.joints.handR?.add(weaponFlare);
 }else if(kind==='guard'&&actor.joints.handR){
  // Armored Guard: Obsidian Hex-Shield on left arm + Violet Trishul in right hand
  if(actor.joints.handL){
   const sh=group(actor.joints.handL,-.08,.04,.08);
   mesh(sh,'CylinderGeometry',[.32,.28,.05,6],darkIron,0,0,0,Math.PI/2,0,0);
   mesh(sh,'TorusGeometry',[.26,.022,6,6],wpnGlow,0,0,.03);
  }
  const tri=group(actor.joints.handR,0,.06,.12);
  mesh(tri,'CylinderGeometry',[.02,.024,1.15,8],darkIron,0,.18,0,Math.PI*.14,0,0);
  mesh(tri,'ConeGeometry',[.055,.26,5],wpnGlow,0,.78,.12,Math.PI*.14,0,0);
  mesh(tri,'ConeGeometry',[.036,.18,4],wpnGlow,-.10,.70,.10,Math.PI*.14,0,.28);
  mesh(tri,'ConeGeometry',[.036,.18,4],wpnGlow,.10,.70,.10,Math.PI*.14,0,-.28);
  weaponFlare.position.set(0,.78,.12);tri.add(weaponFlare);
 }else if(kind==='boss'&&actor.joints.handR){
  // Obsidian King: Colossal Flaming Maha-Trishul
  const tri=group(actor.joints.handR,0,.08,.14);
  mesh(tri,'CylinderGeometry',[.032,.036,1.45,8],darkIron,0,.25,0,Math.PI*.12,0,0);
  mesh(tri,'ConeGeometry',[.08,.36,5],wpnGlow,0,1.02,.14,Math.PI*.12,0,0);
  mesh(tri,'ConeGeometry',[.052,.25,4],wpnGlow,-.16,.90,.12,Math.PI*.12,0,.32);
  mesh(tri,'ConeGeometry',[.052,.25,4],wpnGlow,.16,.90,.12,Math.PI*.12,0,-.32);
  weaponFlare.position.set(0,1.02,.14);tri.add(weaponFlare);
 }else if(actor.joints.handR){
  // Rakshas Warrior: Blazing Curved Asura Fire-Blade
  const bld=group(actor.joints.handR,0,.04,.12);
  mesh(bld,'CylinderGeometry',[.02,.022,.26,6],darkIron,0,0,0,Math.PI*.35,0,0);
  mesh(bld,'ConeGeometry',[.055,.68,4],wpnGlow,0,.34,.22,Math.PI*.35,0,0);
  weaponFlare.position.set(0,.52,.32);bld.add(weaponFlare);
 }
 const hp=wave===1?3:Math.max(3,robotHealth(wave,kind)*3);
 const r={...slot,g,actor,shadow,bar,fill,chargeRing,weaponFlare,scale,hp,maxHp:hp,attackAt:null,flash:0,radius:1.35,hitMeshes,limpUntil:0,staggerUntil:0,burnUntil:0,burnTick:0,stunUntil:0,galeUntil:0,hitPart:'',walkCycle:slot.phase,poseState:{cycle:0,walk:0,attack:0,hit:0},ownedMaterials:[shadow.material,frame.material,bg.material,fill.material,chargeRing.material,...wpnMats,...actor.materials]};
 for(const m of hitMeshes)m.userData.robot=r;
 return r;
}

function discardRobot(r){
 removeBurnFx(r);
 scene.remove(r.g);
 for(const m of r.ownedMaterials||[])m.dispose();
 for(const o of r.hitMeshes)delete o.userData.robot;
 for(let i=embedded.length-1;i>=0;i--){if(embedded[i].robot===r){embedded[i].obj.removeFromParent();embedded.splice(i,1)}}
}
function discardEffect(e){scene.remove(e.obj);if(!e.sharedGeometry)e.obj.geometry?.dispose();e.obj.material?.dispose();if(e.mats)for(const m of e.mats)m.dispose()}
function clearRobots(){
 for(const r of robots)discardRobot(r);robots=[];
 for(const e of effects)discardEffect(e);effects=[];
 for(const a of arrows)discardArrow(a);arrows=[];
 for(const r of fallen)discardRobot(r);fallen=[];
 for(const a of embedded)a.obj.removeFromParent();embedded=[];
 for(const b of enemyBolts)discardEnemyBolt(b);enemyBolts=[];
 impactAnchor=null;
 clearSparkPool();
 dom.floatingLayer.replaceChildren();
}

function spawnWave(){
 nextWave=0;const n=waveCount(run.wave);
 for(const slot of waveLayout(run.wave,n,arenaHeading,arenaDistance,mode)){
  const r=robotModel(run.wave,slot);
  r.g.position.copy(worldRobotPose(arenaOrigin,r.angle,r.dist,arenaFloor+r.scale*.74));
  r.g.rotation.y=Math.atan2(arenaOrigin.x-r.g.position.x,arenaOrigin.z-r.g.position.z);
  robots.push(r);
 }
 const boss=robots.some(r=>r.kind==='boss');
 banner(boss?'BOSS WAVE '+run.wave:'WAVE '+run.wave,boss?'Obsidian King approaches · Aim for the head':run.wave===1?'First Hunt · Draw & release to strike':'Defeat '+n+' rakshas',run.wave===1?2.1:2.2);
 dom.quickGuide.hidden=run.wave!==1||isCompactTouch();
 updateHud();
}

function updateBossHud(){
 const boss=robots.find(r=>r.kind==='boss'&&r.hp>0);
 dom.bossBar.hidden=!boss;
 if(boss){
  const pct=Math.max(0,Math.min(100,(boss.hp/boss.maxHp)*100));
  dom.bossFill.style.width=pct+'%';
  dom.bossHpText.textContent=boss.hp+' / '+boss.maxHp;
 }
}

function updateHud(){
 dom.healthText.textContent=run.health;
 dom.healthBar.style.width=Math.min(100,(run.health/mods.maxHealth)*100)+'%';
 dom.healthBar.style.background=run.health<=30?'linear-gradient(90deg,#9c1919,#ff4f5a)':'';
 dom.wave.textContent=run.wave;
 dom.remaining.textContent=robots.length+' rakshas left';
 dom.score.textContent=String(run.score).padStart(4,'0');
 dom.ammo.textContent=String(run.ammo).padStart(2,'0');
 if(dom.ammoMax)dom.ammoMax.textContent='/ '+String(MAX_AMMO+mods.bonusAmmo).padStart(2,'0');
 dom.reloadState.textContent=run.reloading?'REFILLING…':run.ammo===0?'EMPTY · REFILL':'ARROWS';
 dom.combo.hidden=streak<2;
 dom.combo.textContent=streak+' HIT STREAK';
 dom.fire.disabled=!trackingReady||run.reloading||run.ammo<=0;
 dom.reload.disabled=run.reloading||run.ammo>=MAX_AMMO+mods.bonusAmmo;
 updateBossHud();
 updateAstraHud();
}

function activeAstra(){
 return canInvokeAstra(astraEnergy,selectedAstra)?getAstra(selectedAstra):getAstra('steel');
}

function updateAstraHud(){
 if(!dom.energyFill)return;
 const pct=Math.max(0,Math.min(100,(astraEnergy/MAX_ASTRA_ENERGY)*100));
 dom.energyFill.style.width=pct+'%';
 dom.energyText.textContent=Math.floor(astraEnergy);
 const cur=activeAstra();
 dom.astraActiveName.textContent=cur.mantra;
 dom.astraDock.style.setProperty('--astra-color',cur.cssColor);
 dom.aim.style.setProperty('--astra-color',cur.cssColor);
 dom.aim.dataset.astra=cur.id;
 for(const btn of dom.astraBar.querySelectorAll('.astra-btn')){
  const id=btn.dataset.astra,a=getAstra(id),ok=canInvokeAstra(astraEnergy,id);
  btn.classList.toggle('active',id===selectedAstra);
  btn.classList.toggle('locked',!ok);
 }
}

function selectAstra(id,silent=false){
 const a=getAstra(id);
 if(!canInvokeAstra(astraEnergy,a.id)){
  if(!silent)toast(a.name+' needs '+a.cost+' Tapasya (you have '+Math.floor(astraEnergy)+')');
  return false;
 }
 selectedAstra=a.id;
 if(!silent){
  sound('astra_select');
  vibrate(8);
  toast(a.icon+' '+a.name+' invoked — '+a.desc);
 }
 updateAstraHud();
 return true;
}

function cycleAstra(step){
 const idx=ASTRAS.findIndex(a=>a.id===selectedAstra);
 for(let tries=1;tries<=ASTRAS.length;tries++){
  const next=ASTRAS[(idx+step*tries+ASTRAS.length*2)%ASTRAS.length];
  if(canInvokeAstra(astraEnergy,next.id)){selectAstra(next.id);return}
 }
}

function banner(title,sub,seconds=1.8){dom.bannerTitle.textContent=title;dom.bannerSub.textContent=sub;dom.banner.hidden=false;bannerUntil=time+seconds}
function toast(text){dom.toast.textContent=text;dom.toast.hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>dom.toast.hidden=true,2200)}
function saveBest(){if(run.score>best){best=run.score;try{localStorage.setItem('rs-archery-best',String(best))}catch{}dom.homeBest.textContent=best}}
function vibrate(n){if(settings.vibration&&navigator.vibrate)navigator.vibrate(n)}
function rayHit(x=aimX){return nearestVirtualHit(view,robots,true,new T.Vector2(x,0))}

function spawnFloatingText(worldPos,text,cls=''){
 const camP=worldPos.clone().applyMatrix4(view.matrixWorldInverse);
 if(camP.z>=-.05)return;
 const v=worldPos.clone().project(view);
 if(Math.abs(v.x)>1.1||Math.abs(v.y)>1.1)return;
 const el=document.createElement('div');
 el.className='float-dmg'+(cls?' '+cls:'');
 el.textContent=text;
 el.style.left=Math.min(88,Math.max(12,(v.x+1)*50))+'%';
 el.style.top=Math.min(84,Math.max(14,(1-v.y)*50))+'%';
 dom.floatingLayer.appendChild(el);
 setTimeout(()=>el.remove(),880);
}

const SPARK_POOL_SIZE=320;
const _spDummy=new T.Object3D(),_spCol=new T.Color();
function initSparkPool(){
 if(sparkPool||canvasFallback)return;
 const geo=new T.OctahedronGeometry(.034,0);
 const mat=new T.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:.92,depthWrite:false,blending:T.AdditiveBlending});
 const mesh=new T.InstancedMesh(geo,mat,SPARK_POOL_SIZE);
 mesh.frustumCulled=false;mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
 const items=[];
 _spDummy.scale.setScalar(0);_spDummy.updateMatrix();
 for(let i=0;i<SPARK_POOL_SIZE;i++){
  mesh.setMatrixAt(i,_spDummy.matrix);
  mesh.setColorAt(i,_spCol.setHex(0xffb959));
  items.push({active:false,life:0,max:.48,pos:new T.Vector3(),vel:new T.Vector3(),size:1,gravity:5});
 }
 mesh.instanceMatrix.needsUpdate=true;if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true;
 scene.add(mesh);
 sparkPool={mesh,items,cursor:0};
}
function clearSparkPool(){
 if(!sparkPool)return;
 _spDummy.scale.setScalar(0);_spDummy.updateMatrix();
 for(let i=0;i<sparkPool.items.length;i++){sparkPool.items[i].active=false;sparkPool.mesh.setMatrixAt(i,_spDummy.matrix)}
 sparkPool.mesh.instanceMatrix.needsUpdate=true;
}
function spawnPooledSpark(pos,color,vel,life=.44,size=1,gravity=5){
 if(!sparkPool)return false;
 const idx=sparkPool.cursor;
 sparkPool.cursor=(sparkPool.cursor+1)%SPARK_POOL_SIZE;
 const it=sparkPool.items[idx];
 it.active=true;it.life=life;it.max=life;it.pos.copy(pos);it.vel.copy(vel);it.size=size;it.gravity=gravity;
 _spCol.setHex(color).multiplyScalar(1.45);sparkPool.mesh.setColorAt(idx,_spCol);
 if(sparkPool.mesh.instanceColor)sparkPool.mesh.instanceColor.needsUpdate=true;
 return true;
}
function updateSparkPool(dt){
 if(!sparkPool)return;
 let dirty=false;
 for(let i=0;i<sparkPool.items.length;i++){
  const it=sparkPool.items[i];
  if(!it.active)continue;
  dirty=true;
  it.life-=dt;
  if(it.life<=0){
   it.active=false;_spDummy.scale.setScalar(0);_spDummy.updateMatrix();sparkPool.mesh.setMatrixAt(i,_spDummy.matrix);
  }else{
   it.pos.addScaledVector(it.vel,dt);it.vel.y-=dt*it.gravity;
   const s=it.size*Math.max(.08,it.life/it.max);
   _spDummy.position.copy(it.pos);_spDummy.scale.setScalar(s);_spDummy.rotation.set(it.life*9,it.life*13,0);_spDummy.updateMatrix();
   sparkPool.mesh.setMatrixAt(i,_spDummy.matrix);
  }
 }
 if(dirty)sparkPool.mesh.instanceMatrix.needsUpdate=true;
}
function renderFrame(){
 if(bloom&&!bloomAutoOff&&mode==='demo'&&!canvasFallback&&settings.graphics!=='performance')bloom.render(scene,view);
 else renderer.render(scene,view);
}
function pulseCombatLight(pos,color,intensity=7.5){
 if(!combatFlashLight||canvasFallback)return;
 combatFlashLight.position.copy(pos);combatFlashLight.color.setHex(color);combatFlashPower=Math.max(combatFlashPower,intensity);
}
function noteMultiKill(){
 if(time-multiKillAt<=2.0)multiKillCount++;else multiKillCount=1;
 multiKillAt=time;
 if(multiKillCount===2){run.score+=40;banner('DOUBLE BANISH!','+40 bonus · keep the streak alive',1.35);fovPunch=Math.max(fovPunch,2.2)}
 else if(multiKillCount===3){run.score+=90;banner('TRIPLE BANISH!','+90 bonus · unstoppable archer',1.45);fovPunch=Math.max(fovPunch,3.0)}
 else if(multiKillCount>=4){run.score+=150;banner('DIVYA RAMPAGE!','×'+multiKillCount+' multi-kill · +150 bonus',1.6);fovPunch=Math.max(fovPunch,3.8)}
}
function makeBurst(pos,color=0xffb959,count=16,spread=4.2){
 if(sparkPool){
  for(let i=0;i<count;i++){
   spawnPooledSpark(pos,color,new T.Vector3((Math.random()-.5)*spread,Math.random()*3.2+.4,(Math.random()-.5)*spread),.42+Math.random()*.14,.6+Math.random()*.85,5.2);
  }
  return;
 }
 for(let i=0;i<count;i++){
  const m=new T.Mesh(geometry('OctahedronGeometry',[.032,0]),new T.MeshBasicMaterial({color,transparent:true}));
  m.position.copy(pos);m.scale.setScalar(.55+Math.random()*.7);scene.add(m);
  effects.push({obj:m,sharedGeometry:true,life:.48,vel:new T.Vector3((Math.random()-.5)*spread,Math.random()*3.2+.4,(Math.random()-.5)*spread),max:.48});
 }
}

function makeDustPuff(pos){
 const m=new T.Mesh(geometry('RingGeometry',[.08,.18,16]),new T.MeshBasicMaterial({color:0x8c7b66,transparent:true,opacity:.35,side:T.DoubleSide,depthWrite:false}));
 m.position.set(pos.x,arenaFloor+.03,pos.z);m.rotation.x=-Math.PI/2;scene.add(m);
 effects.push({obj:m,sharedGeometry:true,life:.42,max:.42,dust:true});
}

function discardEnemyBolt(b){
 scene.remove(b.obj);
 if(b.mats)for(const m of b.mats)m.dispose();
 else b.obj.material?.dispose();
}
function spawnEnemyProjectile(from,to,kind,amount,delay=0){
 const grp=new T.Group();
 const isArrow=kind==='scout',isGuard=kind==='guard',isBoss=kind==='boss';
 const coreCol=isArrow?0x68ff38:isGuard?0xa874ff:isBoss?0xff3810:0xff6818;
 const ringCol=isArrow?0xbaff78:isGuard?0xd8b8ff:isBoss?0xffd048:0xffbe52;
 const shaftMat=new T.MeshBasicMaterial({color:0x1c1412});
 const tipMat=new T.MeshBasicMaterial({color:coreCol,transparent:true,opacity:.98});
 const haloMat=new T.MeshBasicMaterial({color:ringCol,transparent:true,opacity:.85,side:T.DoubleSide,depthWrite:false,blending:T.AdditiveBlending});
 const dir=to.clone().sub(from).normalize();
 if(isArrow){
  // Cursed Rakshas Arrow (sleek dark shaft + glowing crimson/emerald broadhead + parry halo)
  mesh(grp,'CylinderGeometry',[.012,.014,.72,6],shaftMat,0,0,.36,Math.PI/2,0,0);
  mesh(grp,'ConeGeometry',[.052,.22,4],tipMat,0,0,-.06,-Math.PI/2,0,0);
  mesh(grp,'TorusGeometry',[.14,.018,6,18],haloMat,0,0,0);
 }else{
  // Flaming Asura Fire-Spear / Dark-Lightning Trident / Boss Hellfire Meteor
  const sc=isBoss?1.35:1.0;
  mesh(grp,'ConeGeometry',[.075*sc,.34*sc,5],tipMat,0,0,-.08,-Math.PI/2,0,0);
  mesh(grp,'CylinderGeometry',[.018*sc,.022*sc,.65*sc,6],shaftMat,0,0,.34*sc,Math.PI/2,0,0);
  mesh(grp,'TorusGeometry',[.18*sc,.022*sc,6,20],haloMat,0,0,0);
 }
 grp.position.copy(from);
 grp.quaternion.setFromUnitVectors(FORWARD,dir);
 scene.add(grp);
 const dist=from.distanceTo(to);
 // Readable 0.90s–1.40s flight time so gamers can visually track & shoot projectiles out of mid-air to PARRY!
 const duration=(isArrow?.88:isBoss?1.18:1.02)+Math.min(.42,dist*.045);
 enemyBolts.push({obj:grp,mats:[shaftMat,tipMat,haloMat],color:coreCol,from:from.clone(),to:to.clone(),start:time+delay,duration,amount,sparkAt:0,spin:0});
}
function sendEnemyBolt(r,amount){
 const from=r.weaponFlare?.getWorldPosition(new T.Vector3())||r.actor.joints.handR.getWorldPosition(new T.Vector3());
 const to=view.position.clone();
 to.y-=.06;
 const burstCol=r.kind==='scout'?0x78ff42:r.kind==='guard'?0xa874ff:0xff6a1c;
 if(r.kind==='boss'){
  // Obsidian King fires a staggered 3-spear Hellfire Volley!
  const right=new T.Vector3(1,0,0).applyQuaternion(view.quaternion);
  spawnEnemyProjectile(from,to,'boss',Math.max(4,Math.round(amount*.6)),0);
  spawnEnemyProjectile(from.clone().addScaledVector(right,.45),to.clone().addScaledVector(right,.18),'boss',Math.max(4,Math.round(amount*.5)),.16);
  spawnEnemyProjectile(from.clone().addScaledVector(right,-.45),to.clone().addScaledVector(right,-.18),'boss',Math.max(4,Math.round(amount*.5)),.32);
  sound('shot_agni',1);
 }else{
  spawnEnemyProjectile(from,to,r.kind,amount,0);
  sound(r.kind==='scout'?'shot':'shot_agni',.75);
 }
 makeBurst(from,burstCol,14,3.2);
 pulseCombatLight(from,burstCol,6.5);
}

function advanceEnemyBolts(){
 for(let i=enemyBolts.length-1;i>=0;i--){
  const b=enemyBolts[i];
  if(time<b.start){b.obj.visible=false;continue}
  b.obj.visible=true;
  const t=Math.min(1,(time-b.start)/b.duration);
  b.obj.position.copy(b.from).lerp(b.to,t);
  b.obj.position.y+=Math.sin(t*Math.PI)*.24;
  b.obj.scale.setScalar(.85+.35*Math.sin(t*Math.PI));
  b.obj.rotateZ(.22);
  if(time>b.sparkAt&&t<.92){
   b.sparkAt=time+.035;
   spawnPooledSpark(b.obj.position,b.color||0xffaa44,new T.Vector3((Math.random()-.5)*1.1,(Math.random()-.2)*1.1,(Math.random()-.5)*1.1),.24,.8,2.2);
  }
  if(t>=1){
   discardEnemyBolt(b);enemyBolts.splice(i,1);
   if(view.position.distanceTo(b.to)<.65){
    damageUntil=time+.30;shakePower=Math.max(shakePower,.036);
    sound('hurt');vibrate([30,25,30]);streak=0;
    if(damage(run,b.amount)){endGame();return true}
    updateHud();
   }
  }
 }
 return false;
}

function drawFraction(){return heldFire?gestureCharge(gesture,((performance.now()-drawAt)/1000)*mods.drawSpeedMult):0}
function drawPower(){const d=releaseDecision(drawFraction());return d.shoot?d.power:0}

function startDraw(pointer=null,x=0,y=0,kind='pad',source='pointer'){
 if(!running||paused||ended||!trackingReady||heldFire)return false;
 if(pendingShot||run.reloading||run.ammo<=0||time-shotAt<REFIT_TIME){
  if(run.ammo>0||run.reloading)wantDraw={pointer,x,y,kind,source};
  return false;
 }
 wantDraw=null;
 unlockSound();heldFire=true;heldPointer=pointer;drawSource=source;drawAt=performance.now();
 gesture=pointer===null||source==='xr'||source==='mouse-right'||source==='fps-left'?null:beginGesture(x,y,window.innerWidth,window.innerHeight,kind);aimX=0;
 drawCue=false;dom.quickGuide.hidden=true;dom.cancelDraw.hidden=false;sound('draw');vibrate(7);
 const curAstra=activeAstra();
 if(curAstra.id!=='steel'){
  sfx.startAstraDraw(curAstra.id);
  if(dom.mantraBanner&&curAstra.invocation){
   dom.mantraBanner.textContent=curAstra.invocation;
   dom.mantraBanner.style.setProperty('--astra-color',curAstra.cssColor);
   dom.mantraBanner.hidden=false;
  }
  if(dom.astraVignette){
   dom.astraVignette.style.setProperty('--astra-glow',curAstra.cssColor+'55');
   dom.astraVignette.classList.add('active');
  }
 }
 dom.fire.classList.add('drawing');dom.drawHandle.classList.add('drawing');dom.fireLabel.textContent='RELEASE';
 return true;
}

function moveDraw(x,y){
 if(!gesture)return;
 slideGesture(gesture,x,y);aimX=gesture.aim;lastAim=null;updateAimDisplay();
 const f=drawFraction();dom.drawMeter.style.width=Math.round(f*100)+'%';
}

function updateAimDisplay(){
 const left=(aimX+1)*50;
 dom.aim.style.left=left+'%';
 dom.aimZone.style.left=left+'%';
}

function updateCrosshairCharge(fraction){
 const spread=Math.round((1-fraction)*6);
 dom.aim.style.setProperty('--spread',spread+'px');
 dom.aim.classList.toggle('charged',heldFire&&fraction>=.94);
 if(dom.aimChargeRing){
  const circ=113.1;
  dom.aimChargeRing.style.strokeDashoffset=String(circ*(1-fraction));
 }
}

function updateBowLayout(fraction,reloadBob=0){
 const depth=1.28;
 const projY=mode==='xr'&&view.projectionMatrix.elements[5]>0.1?view.projectionMatrix.elements[5]:0;
 const halfH=projY?(depth/projY):(Math.tan(view.fov*Math.PI/360)*depth),halfW=halfH*view.aspect;
 const steadiness=1-fraction*.72;
 const swayX=Math.sin(time*1.35)*.006*steadiness;
 const swayY=Math.sin(time*2.7)*.004*steadiness;
 blaster.position.set(-halfW*(view.aspect<1?.48:.33)+aimX*halfW*.18+swayX,-halfH*(.48-.12*fraction)-reloadBob+swayY,-depth+recoil*.13);
 blaster.scale.setScalar(Math.min(.76,halfH*.91));
}

function fallbackBowLayout(w,h,f){const size=Math.min(h,w*1.42),x=(w-size)/2-(w-size)*.15+(w<h?w*.12:0)+aimX*w*.22,y=h-size+recoil*h*.08;return {size,x,y,angle:-aimX*.26}}

function updateStringHandle(ready){
 const show=ready&&trackingReady&&!run.reloading&&run.ammo>0&&!paused&&!ended&&!isPointerLocked()&&!isCompactTouch();
 dom.drawHandle.hidden=!show;if(!show)return;
 let x,y;
 if(canvasFallback){
  const w=window.innerWidth,h=window.innerHeight,l=fallbackBowLayout(w,h,visualDraw);
  const px=(.305-.18*visualDraw)*l.size-.5*l.size,py=(.735+.028*visualDraw)*l.size-.5*l.size;
  const c=Math.cos(l.angle),s=Math.sin(l.angle);
  x=l.x+l.size*.5+c*px-s*py;y=l.y+l.size*.5+s*px+c*py;
 }else{
  const nock=blaster.localToWorld(bowNock(bow.lastPower));
  const p=nock.project(view);
  x=(p.x+1)*window.innerWidth*.5;y=(1-p.y)*window.innerHeight*.5;
 }
 x=Math.max(35,Math.min(window.innerWidth-35,x));
 y=Math.max(window.innerHeight*.51,Math.min(window.innerHeight-146,y));
 dom.drawHandle.style.left=x+'px';dom.drawHandle.style.top=y+'px';
 dom.drawHandle.classList.toggle('charged',drawFraction()>=.98);
 const label=dom.drawHandle.querySelector('b'),value=heldFire?(drawFraction()>=.98?'RELEASE':'PULL DOWN'):'STRING';
 if(label.textContent!==value)label.textContent=value;
}

const FORWARD=new T.Vector3(0,0,-1);
function poseBowCharge(fraction,target=null,ready=true){
 const charge=Math.max(0,Math.min(1,fraction));
 const astra=activeAstra();
 updateBow(bow,charge,ready&&!run.reloading&&run.ammo>0,recoil);
 styleArrowAstra(bow.arrow,astra,charge,time);
 if(bow.astraLight){
  const lit=ready&&!run.reloading&&run.ammo>0&&astra.id!=='steel'&&!canvasFallback;
  bow.astraLight.color.setHex(astra.color);
  const flick=astra.id==='agni'?.82+Math.sin(time*38)*.18:1;
  bow.astraLight.intensity=lit?(1.8+charge*3.8)*flick:0;
 }
 aimBow(bow,view,target?.point||rayHit().point,charge,GRAVITY,astra.speedMult);
}

function ensureBurnFx(r){
 if(r.burnFx||canvasFallback)return;
 const grp=new T.Group();
 const flames=[];
 const offsets=[
  [0,.36,0,.84,1.24],
  [-.26,.54,.12,.56,.86],
  [.26,.54,.12,.56,.86],
  [0,.92,.06,.60,.90],
  [0,.08,.18,.66,.94]
 ];
 for(const [ox,oy,oz,w,h] of offsets){
  const fm=createVolumetricFireMaterial({intensity:1.55,opacity:.94});
  const m=new T.Mesh(geometry('PlaneGeometry',[w,h]),fm);
  m.position.set(ox,oy,oz);
  grp.add(m);
  flames.push({mesh:m,mat:fm,baseY:oy,phase:Math.random()*6.28});
 }
 r.g.add(grp);
 r.burnFx={grp,flames};
}

function removeBurnFx(r){
 if(!r?.burnFx)return;
 r.burnFx.grp.removeFromParent();
 for(const f of r.burnFx.flames)f.mat.dispose();
 r.burnFx=null;
}

function spawnCycloneFunnel(pos){
 const grp=new T.Group();
 grp.position.set(pos.x,arenaFloor+.08,pos.z);
 const rings=[];
 for(let i=0;i<5;i++){
  const rad=.35+i*.28;
  const mat=new T.MeshBasicMaterial({color:i%2?0x4bf3d4:0xa8fff4,transparent:true,opacity:.82-i*.1,side:T.DoubleSide,depthWrite:false,blending:T.AdditiveBlending});
  const ring=new T.Mesh(geometry('TorusGeometry',[rad,.045,8,28]),mat);
  ring.position.y=i*.42;
  ring.rotation.x=Math.PI/2+(i%2?.18:-.18);
  grp.add(ring);
  rings.push(mat);
 }
 scene.add(grp);
 effects.push({obj:grp,sharedGeometry:true,life:.68,max:.68,cyclone:true,mats:rings});
}

function spawnFirestorm(pos){
 const grp=new T.Group();
 grp.position.set(pos.x,arenaFloor+.08,pos.z);
 const rings=[];
 for(let i=0;i<6;i++){
  const rad=.42+i*.34;
  const mat=new T.MeshBasicMaterial({color:i%2?0xff5a14:0xffd24c,transparent:true,opacity:.92-i*.09,side:T.DoubleSide,depthWrite:false,blending:T.AdditiveBlending});
  const ring=new T.Mesh(geometry('TorusGeometry',[rad,.075,8,28]),mat);
  ring.position.y=i*.48;
  ring.rotation.x=Math.PI/2+(i%2?.22:-.22);
  grp.add(ring);
  rings.push(mat);
 }
 scene.add(grp);
 effects.push({obj:grp,sharedGeometry:true,life:.95,max:.95,cyclone:true,mats:rings});
 spawnShockwave(pos,0xff5a14,18,.62,true);
 spawnShockwave(pos,0xffe478,12,.45,false);
}

function triggerHitStop(ms=55){
 hitStopUntil=Math.max(hitStopUntil,performance.now()+ms);
}

function setDhyana(on){
 const want=!!on&&running&&!paused&&!ended&&!activeBoons&&dhyanaFocus>8;
 if(want===dhyanaActive)return;
 dhyanaActive=want;
 sound(want?'dhyana_on':'dhyana_off');
 if(dom.dhyanaBtn)dom.dhyanaBtn.classList.toggle('active',want);
 if(dom.dhyanaVignette)dom.dhyanaVignette.classList.toggle('active',want);
}

function scheduleWaveClear(){
 if(nextWave||boonOpenAt||activeBoons)return;
 const isBossWave=run.wave%5===0;
 nextWave=time+(isBossWave?2.8:1.65);
 if(isBossWave)boonOpenAt=time+1.0;
 sound('waveclear');
 astraEnergy=gainAstraEnergy(astraEnergy,(isBossWave?40:30)*mods.energyGainMult);
 run.health=Math.min(mods.maxHealth,run.health+(isBossWave?25:15));
 banner(isBossWave?'OBSIDIAN KING VANQUISHED!':'WAVE '+run.wave+' CLEARED',isBossWave?'Divine Blessing unlocked · +25 health':'+15 health · +30 Tapasya · Next assault incoming',isBossWave?2.2:1.5);
}
function skipBoon(){
 if(!activeBoons)return;
 activeBoons=null;dom.boonModal.hidden=true;paused=false;last=0;
 run.wave++;nextWave=0;boonOpenAt=0;spawnWave();updateHud();
}

function openBoonPicker(){
 if(activeBoons||ended||!running)return;
 stopHeldFire();setDhyana(false);
 if(document.pointerLockElement)document.exitPointerLock?.();
 activeBoons=pickBoons(3);
 dom.boonCards.replaceChildren();
 activeBoons.forEach((b,idx)=>{
  const card=document.createElement('button');
  card.className='boon-card';
  card.style.setProperty('--boon-color',b.color);
  card.style.setProperty('--boon-glow',b.color+'55');
  card.innerHTML='<kbd>'+(idx+1)+'</kbd><span class="b-icon">'+b.icon+'</span><span class="b-deity">'+b.deity+'</span><strong>'+b.name+'</strong><p>'+b.desc+'</p>';
  card.addEventListener('click',()=>chooseBoon(idx));
  dom.boonCards.appendChild(card);
 });
 dom.boonModal.hidden=false;
 paused=true;
}

function chooseBoon(idx){
 if(!activeBoons||!activeBoons[idx])return;
 const chosen=activeBoons[idx];
 applyBoon(mods,chosen.id,run);
 activeBoons=null;
 dom.boonModal.hidden=true;
 paused=false;last=0;
 sound('boon_pick');
 toast(chosen.icon+' '+chosen.name+' blessed your bow!');
 run.wave++;
 nextWave=0;boonOpenAt=0;
 spawnWave();
 updateHud();
}

function spawnShockwave(pos,color,maxScale=9,dur=.48,horizontal=true){
 const m=new T.Mesh(geometry('RingGeometry',[.14,.28,36]),new T.MeshBasicMaterial({color,transparent:true,opacity:.95,side:T.DoubleSide,depthWrite:false,blending:T.AdditiveBlending}));
 m.position.copy(pos);
 if(horizontal){m.position.y=Math.max(arenaFloor+.08,pos.y-.25);m.rotation.x=-Math.PI/2}
 else m.quaternion.copy(view.quaternion);
 scene.add(m);
 effects.push({obj:m,sharedGeometry:true,life:dur,max:dur,shock:maxScale,billboard:!horizontal});
}

function spawnLightningArc(from,to,color=0xa4b8ff){
 const pts=[],segs=7;
 for(let i=0;i<=segs;i++){
  const t=i/segs,p=from.clone().lerp(to,t);
  if(i>0&&i<segs){
   p.x+=(Math.random()-.5)*.45;p.y+=(Math.random()-.5)*.45;p.z+=(Math.random()-.5)*.45;
  }
  pts.push(p);
 }
 const g=new T.BufferGeometry().setFromPoints(pts);
 const m=new T.Line(g,new T.LineBasicMaterial({color,transparent:true,opacity:1,blending:T.AdditiveBlending}));
 scene.add(m);
 effects.push({obj:m,sharedGeometry:false,life:.32,max:.32});
}

function spawnSolarPillar(pos){
 const pillar=new T.Mesh(geometry('CylinderGeometry',[.85,1.45,14,20,1,true]),new T.MeshBasicMaterial({color:0xffe985,transparent:true,opacity:.82,side:T.DoubleSide,depthWrite:false,blending:T.AdditiveBlending}));
 pillar.position.set(pos.x,arenaFloor+7,pos.z);
 scene.add(pillar);
 effects.push({obj:pillar,sharedGeometry:true,life:.72,max:.72,pillar:true});
 spawnShockwave(pos,0xfff2a6,18,.68,true);
 spawnShockwave(pos,0xffb833,12,.52,false);
}

function damageRobotExtra(r,amount,point,label,cls,color){
 if(!r||r.hp<=0)return;
 const dealt=Math.min(amount,r.hp);
 r.hp=Math.max(0,r.hp-amount);r.flash=.36;
 r.fill.scale.x=Math.max(.01,r.hp/r.maxHp);r.fill.position.x=-.33*(1-r.hp/r.maxHp);
 makeBurst(point,color,12,3.6);
 spawnFloatingText(point,label+' -'+dealt,cls);
 if(r.hp<=0){
  recordHit(run,true);
  astraEnergy=gainAstraEnergy(astraEnergy,14);
  sound('kill');makeBurst(point,color,24,5.4);
  r.bar.visible=false;r.chargeRing.visible=false;r.deathAt=time;r.deathZone='body';
  fallen.push(r);robots=robots.filter(x=>x!==r);noteMultiKill();saveBest();
  if(!robots.length)scheduleWaveClear();
 }
}

function triggerAstraEffect(astra,point,primaryRobot,preState=null){
 if(!astra||astra.id==='steel')return;
 sfx.playSpatial('impact_'+astra.id,point,1);
 const combo=detectElementalCombo(astra.id,preState);
 if(combo){
  run.score+=combo.score;saveBest();
  triggerHitStop(70);
  shakePower=Math.max(shakePower,.042);fovPunch=Math.max(fovPunch,3.5);pulseCombatLight(point,0xff8828,9.5);
  sfx.playSpatial('combo_blast',point,1);
  spawnFloatingText(point.clone().add(new T.Vector3(0,.45,0)),combo.icon+' '+combo.name+' +'+combo.score,'combo-blast');
  banner(combo.icon+' '+combo.name,'Elemental Astra Synergy · +'+combo.score+' score',1.6);
  if(combo.id==='firestorm'){
   spawnFirestorm(point);
   makeBurst(point,0xff6418,38,7.8);
   for(const r of [...robots]){
    const rp=r.g.position.clone().add(new T.Vector3(0,.35,0));
    if(rp.distanceTo(point)<=combo.radius){
     r.burnUntil=Math.max(r.burnUntil,time+4.5+mods.burnBonusSec);
     r.burnTick=Math.min(r.burnTick||Infinity,time+.45);
     ensureBurnFx(r);
     damageRobotExtra(r,combo.bonusDamage,rp,'🔥🌪 FIRESTORM','combo-blast',0xff6a18);
    }
   }
  }else if(combo.id==='overload'){
   spawnShockwave(point,0xd088ff,15,.54,true);
   spawnShockwave(point,0xff7a28,11,.42,false);
   makeBurst(point,0xd898ff,34,7.2);
   for(const r of [...robots]){
    const rp=r.g.position.clone().add(new T.Vector3(0,.35,0));
    if(rp.distanceTo(point)<=combo.radius){
     r.stunUntil=Math.max(r.stunUntil,time+1.6);
     damageRobotExtra(r,combo.bonusDamage,rp,'⚡🔥 OVERLOAD','combo-blast',0xd088ff);
    }
   }
  }else if(combo.id==='tempest'){
   spawnShockwave(point,0x70f8ff,16,.52,true);
   const extra=robots.filter(r=>r!==primaryRobot&&r.hp>0).map(r=>({r,pos:r.g.position.clone().add(new T.Vector3(0,.42,0)),d:r.g.position.distanceTo(point)})).filter(x=>x.d<=combo.radius).sort((a,b)=>a.d-b.d).slice(0,5);
   let prev=point.clone();
   for(const c of extra){
    spawnLightningArc(prev,c.pos,0x80f8ff);
    c.r.stunUntil=Math.max(c.r.stunUntil,time+2.0);
    damageRobotExtra(c.r,combo.bonusDamage,c.pos,'🌪⚡ TEMPEST','vayu',0x70f8ff);
    prev=c.pos;
   }
  }
 }
 if(astra.id==='agni'){
  shakePower=Math.max(shakePower,.024);pulseCombatLight(point,0xff5a14,8.0);
  spawnShockwave(point,0xff5a1f,12,.52,true);
  spawnShockwave(point,0xffb444,7,.38,false);
  makeBurst(point,0xff641c,30,6.4);
  makeBurst(point,0xffd15c,16,4.2);
  for(const r of [...robots]){
   const rp=r.g.position.clone().add(new T.Vector3(0,.35,0));
   const d=rp.distanceTo(point);
   if(d<=astra.aoeRadius*mods.aoeMult){
    r.burnUntil=Math.max(r.burnUntil,time+astra.burnDuration+mods.burnBonusSec);
    r.burnTick=Math.min(r.burnTick||Infinity,time+.55);
    ensureBurnFx(r);
    if(r!==primaryRobot)damageRobotExtra(r,2,rp,'🔥 AGNI','agni',0xff6a24);
   }
  }
 }else if(astra.id==='vayu'){
  shakePower=Math.max(shakePower,.022);pulseCombatLight(point,0x4bf3d4,6.5);
  spawnCycloneFunnel(point);
  spawnShockwave(point,0x4bf3d4,14,.46,true);
  spawnShockwave(point,0xa8fff4,8,.34,false);
  makeBurst(point,0x5cf7de,26,6.8);
  for(const r of [...robots]){
   const rp=r.g.position.clone().add(new T.Vector3(0,.35,0));
   if(rp.distanceTo(point)<=astra.aoeRadius){
    r.dist=Math.min(13.5,r.dist+astra.knockback);
    r.staggerUntil=Math.max(r.staggerUntil,time+1.1);r.galeUntil=Math.max(r.galeUntil,time+3.5);
    r.attackAt=null;
    if(r!==primaryRobot)damageRobotExtra(r,1,rp,'🌪 GALE','vayu',0x4bf3d4);
   }
  }
 }else if(astra.id==='vajra'){
  shakePower=Math.max(shakePower,.022);skyFlash=Math.max(skyFlash,.95);pulseCombatLight(point,0x94a8ff,8.5);
  spawnShockwave(point,0x8b7dff,9,.40,false);
  makeBurst(point,0xa6c4ff,26,5.8);
  if(primaryRobot&&primaryRobot.hp>0){primaryRobot.stunUntil=Math.max(primaryRobot.stunUntil,time+astra.stunDuration);primaryRobot.attackAt=null}
  const candidates=robots.filter(r=>r!==primaryRobot&&r.hp>0).map(r=>({r,pos:r.g.position.clone().add(new T.Vector3(0,.42,0)),d:r.g.position.distanceTo(point)})).filter(x=>x.d<=astra.chainRange+mods.extraChainRange).sort((a,b)=>a.d-b.d).slice(0,astra.chainMax+mods.extraChains);
  let prev=point.clone();
  for(const c of candidates){
   spawnLightningArc(prev,c.pos,0xb2c8ff);
   spawnLightningArc(prev,c.pos,0x7d6bff);
   c.r.stunUntil=Math.max(c.r.stunUntil,time+astra.stunDuration);
   c.r.attackAt=null;
   damageRobotExtra(c.r,2,c.pos,'⚡ VAJRA','vajra',0x9a8cff);
   prev=c.pos;
  }
 }else if(astra.id==='brahma'){
  shakePower=Math.max(shakePower,.048);fovPunch=Math.max(fovPunch,4.8);skyFlash=1.2;pulseCombatLight(point,0xffe878,12.0);triggerHitStop(75);
  spawnSolarPillar(point);
  makeBurst(point,0xfff3a8,42,8.5);
  makeBurst(point,0xffa424,24,6.2);
  // Brahmastra annihilates all active enemy bolts in the arena
  for(let i=enemyBolts.length-1;i>=0;i--){
   const b=enemyBolts[i];
   makeBurst(b.obj.position,0xffe878,12,3.4);
   discardEnemyBolt(b);enemyBolts.splice(i,1);
  }
  for(const r of [...robots]){
   const rp=r.g.position.clone().add(new T.Vector3(0,.35,0));
   if(rp.distanceTo(point)<=astra.aoeRadius*mods.aoeMult){
    r.dist=Math.min(13.5,r.dist+astra.knockback);
    r.stunUntil=Math.max(r.stunUntil,time+astra.stunDuration);
    r.burnUntil=Math.max(r.burnUntil,time+astra.burnDuration+mods.burnBonusSec);
    r.burnTick=Math.min(r.burnTick||Infinity,time+.55);
    ensureBurnFx(r);
    r.attackAt=null;
    if(r!==primaryRobot)damageRobotExtra(r,5,rp,'☀ BRAHMA','brahma',0xffe878);
   }
  }
 }
}

function fire(power=.24,targetPoint=null){
 if(!running||paused||ended||!trackingReady||time-shotAt<REFIT_TIME||!consumeShot(run))return false;
 const spend=spendAstraEnergy(astraEnergy,selectedAstra);
 astraEnergy=spend.energy;
 const astra=spend.astra;
 if(spend.fellBack){selectedAstra='steel'}
 const start=bow.arrow.getWorldPosition(new T.Vector3());
 const direction=targetPoint
  ? ballisticDirection(start,targetPoint,power,GRAVITY,astra.speedMult)
  : FORWARD.clone().applyQuaternion(bow.arrow.getWorldQuaternion(new T.Quaternion())).normalize();
 shotAt=time;drawReleaseAt=time;recoil=astra.id==='brahma'?.24:.16;visualDraw=0;
 shakePower=Math.max(shakePower,(.007+power*.006)+(astra.id==='brahma'?.022:astra.id!=='steel'?.008:0));
 sound(astra.id==='steel'?'shot':'shot_'+astra.id,power);
 vibrate([10,12,Math.round(10+power*12)]);
 const obj=buildArrow(scene);obj.position.copy(start);obj.scale.setScalar(blaster.scale.x);obj.quaternion.setFromUnitVectors(FORWARD,direction);
 styleArrowAstra(obj,astra,1,time);
 const isElem=astra.id!=='steel';
 const trailMat=new T.MeshBasicMaterial({color:isElem?astra.trailColor:(power>=.94?0xffd27a:0xe0bc8c),transparent:true,opacity:isElem?.88:(power>=.94?.72:.42),depthWrite:false,blending:isElem?T.AdditiveBlending:T.NormalBlending});
 const trail=new T.Mesh(geometry('CylinderGeometry',[isElem?.006:.002,isElem?.024:.011,1,6]),trailMat);
 trail.position.copy(start);scene.add(trail);
 arrows.push({obj,trail,astra,velocity:direction.multiplyScalar(arrowSpeed(power)*astra.speedMult),life:2.4,power,spin:0,sparkAt:0,hitSet:new Set()});
 if(run.ammo===0&&settings.autoReload)reload();
 updateHud();
 return true;
}

function releaseDraw(){
 if(!heldFire)return;
 const f=drawFraction(),decision=releaseDecision(f),offset=aimX;
 clearDrawUI();
 if(!decision.shoot){dom.drawText.textContent=isCompactTouch()?'HOLD LONGER TO SHOOT':'PULL FARTHER';return}
 pendingShot={fraction:f,power:decision.power,aim:offset};
}

function commitPendingShot(){
 if(!pendingShot)return false;
 const shot=pendingShot;pendingShot=null;
 if(!trackingReady||paused||ended)return false;
 aimX=shot.aim;updateAimDisplay();updateBowLayout(shot.fraction);
 const hit=rayHit(shot.aim);
 poseBowCharge(shot.fraction,hit,true);
 const fired=fire(shot.power,hit.point);
 aimX=0;updateAimDisplay();lastAim=null;return fired;
}

function addImpactRing(point,color){
 const m=new T.Mesh(geometry('RingGeometry',[.05,.075,32]),new T.MeshBasicMaterial({color,transparent:true,opacity:1,side:T.DoubleSide,depthWrite:false,depthTest:false}));
 m.position.copy(point);m.quaternion.copy(view.quaternion);m.renderOrder=50;scene.add(m);
 effects.push({obj:m,sharedGeometry:true,life:.36,max:.36,ring:true});
}

function impact(hit,power,astra=getAstra('steel')){
 const {robot:r,point,zone='body',part='torso',object}=hit;if(!r||r.hp<=0)return;
 const isElem=astra&&astra.id!=='steel';
 const preState={burning:time<r.burnUntil,stunned:time<r.stunUntil,gale:time<r.galeUntil};
 const critical=zone==='head';
 const amount=zoneDamage(power,zone)+(astra?.bonusDamage||0)+mods.bonusDamage+(critical?mods.bonusCritDamage:0),dealt=Math.min(amount,r.hp);
 if(critical){triggerHitStop(55);fovPunch=Math.max(fovPunch,2.2)}
 r.hp=Math.max(0,r.hp-amount);r.flash=.34;r.hitPart=part;
 if(zone==='leg')r.limpUntil=time+1.35;
 if(zone==='arm')r.staggerUntil=time+.68;
 if(critical){r.staggerUntil=time+.88;shakePower=Math.max(shakePower,.015)}
 const wasWinding=r.attackAt!==null&&r.attackAt-time<=.75&&r.attackAt>time;
 if(wasWinding&&(critical||zone==='arm'||isElem||power>=.65)){
  r.attackAt=null;r.staggerUntil=Math.max(r.staggerUntil,time+.95);
  run.score+=25;astraEnergy=gainAstraEnergy(astraEnergy,12*mods.energyGainMult);
  spawnFloatingText(point.clone().add(new T.Vector3(0,.32,0)),'⚡ INTERRUPTED +25','interrupt');
 }else if(r.attackAt!==null&&(zone==='arm'||critical||isElem))r.attackAt=Math.max(r.attackAt,time+.85);
 r.fill.scale.x=Math.max(.01,r.hp/r.maxHp);r.fill.position.x=-.33*(1-r.hp/r.maxHp);
 const color=isElem?astra.color:(critical?0xffe4a0:zone==='body'?0xffad47:0x99ddff);
 recordHit(run,r.hp<=0);streak++;bestStreak=Math.max(bestStreak,streak);
 if(!isElem)astraEnergy=gainAstraEnergy(astraEnergy,(critical?16:10)*mods.energyGainMult);
 makeBurst(point,color,critical?24:14,critical?5.2:3.8);
 addImpactRing(point,color);
 if(critical)makeBurst(point.clone().add(new T.Vector3(0,.06,0)),0xffd66a,12,3.4);
 const popLabel=isElem?(astra.icon+' '+astra.shortName+' -'+dealt+(critical?' CRIT!':'')):(critical?'-'+dealt+' CRIT!':'-'+dealt);
 spawnFloatingText(point,popLabel,isElem?astra.id:(critical?'crit':''));
 hitUntil=time+.34;impactUntil=time+.90;
 impactAnchor={object:object||r.g,local:(object||r.g).worldToLocal(point.clone()),fallback:point.clone(),robot:r};
 dom.impactText.textContent=(isElem?astra.shortName+' · ':'')+ZONE_LABELS[zone]+' · '+dealt+(zone==='leg'&&r.hp?' · SLOWED':zone==='arm'&&r.hp?' · STAGGER':'');
 dom.impactText.dataset.zone=zone;dom.hitmark.dataset.zone=zone;dom.hitmark.hidden=false;
 sound(critical?'critical':zone==='body'?'hit':'limb');
 vibrate(critical?[16,24,24]:20);
 if(r.hp<=0){
  astraEnergy=gainAstraEnergy(astraEnergy,14);
  sound('kill');
  makeBurst(point,isElem?astra.color:0xff7b29,28,5.6);
  r.bar.visible=false;r.chargeRing.visible=false;r.deathAt=time;r.deathZone=zone;
  fallen.push(r);robots=robots.filter(x=>x!==r);noteMultiKill();saveBest();
  if(!robots.length)scheduleWaveClear();
 }
 if(isElem)triggerAstraEffect(astra,point,r,preState);
 updateHud();
}

function anchorFeedback(){
 if(!impactAnchor||time>=impactUntil){dom.impactText.hidden=true;dom.hitmark.hidden=true;return}
 const a=impactAnchor,p=(a.robot.g.parent&&a.object?.parent?a.object.localToWorld(a.local.clone()):a.fallback.clone());
 const cameraPoint=p.clone().applyMatrix4(view.matrixWorldInverse),v=p.clone().project(view),visible=cameraPoint.z<-.05&&Math.abs(v.x)<1.13&&Math.abs(v.y)<1.13;
 dom.impactText.hidden=!visible;dom.hitmark.hidden=!visible||time>=hitUntil;
 if(visible){
  const x=(v.x+1)*50,y=(1-v.y)*50;
  dom.impactText.style.left=Math.min(84,Math.max(16,x))+'%';
  dom.impactText.style.top=Math.min(88,Math.max(13,y-4))+'%';
  dom.hitmark.style.left=x+'%';dom.hitmark.style.top=y+'%';
 }
}

function discardArrow(a){scene.remove(a.obj);scene.remove(a.trail);a.trail.material.dispose()}

function advanceArrows(dt){
 for(let i=arrows.length-1;i>=0;i--){
  const a=arrows[i],astra=a.astra||getAstra('steel'),isElem=astra.id!=='steel';
  const start=a.obj.position.clone(),end=start.clone().addScaledVector(a.velocity,dt);
  end.y-=.5*GRAVITY*dt*dt;
  a.life-=dt;

  const boltHit=segmentHitsBolt(start,end,enemyBolts,Math.max(.52,astra.boltClearRadius||.52));
  if(boltHit){
   const b=enemyBolts[boltHit.index];
   discardEnemyBolt(b);enemyBolts.splice(boltHit.index,1);
   run.score+=50;streak++;bestStreak=Math.max(bestStreak,streak);saveBest();
   astraEnergy=gainAstraEnergy(astraEnergy,22);
   triggerHitStop(48);shakePower=Math.max(shakePower,.016);fovPunch=Math.max(fovPunch,2.5);pulseCombatLight(boltHit.point,0x7cf4ff,7.0);
   sound('parry');vibrate([12,16,18]);
   makeBurst(boltHit.point,isElem?astra.color:0x7cf4ff,22,5.0);addImpactRing(boltHit.point,isElem?astra.color:0x9cf8ff);
   spawnFloatingText(boltHit.point,astra.id==='vayu'?'🌪 VAYU PARRY +50':'PARRY +50',astra.id==='vayu'?'vayu':'parry');
   if(!astra.pierce){discardArrow(a);arrows.splice(i,1);updateHud();continue}
   updateHud();
  }

  const eligible=astra.pierce?robots.filter(r=>!a.hitSet.has(r)):robots;
  const hit=segmentHit(start,end,eligible,true);
  if(hit){
   const dir=a.velocity.clone().normalize();
   if(astra.pierce){
    a.hitSet.add(hit.robot);
    impact(hit,a.power,astra);
   }else{
    a.obj.position.copy(hit.point).addScaledVector(dir,.10);
    a.obj.updateMatrixWorld(true);
    if(hit.object){
     hit.object.attach(a.obj);
     embedded.push({obj:a.obj,robot:hit.robot,until:time+1.6});
     while(embedded.length>24)embedded.shift().obj.removeFromParent();
    }else a.obj.removeFromParent();
    impact(hit,a.power,astra);
    scene.remove(a.trail);a.trail.material.dispose();arrows.splice(i,1);continue;
   }
  }

  a.obj.position.copy(end);
  a.velocity.y-=dt*GRAVITY;
  const dir=a.velocity.clone().normalize();
  const len=Math.min(2.2,(isElem?.65:.34)+a.power*(isElem?1.45:1.15));
  a.trail.position.copy(end).addScaledVector(dir,-len*.5);
  a.trail.scale.set(1,len,1);
  a.trail.quaternion.setFromUnitVectors(Y,dir);
  a.spin=(a.spin||0)+dt*(isElem?22:14);
  const q=new T.Quaternion().setFromUnitVectors(FORWARD,dir);
  q.multiply(new T.Quaternion().setFromAxisAngle(FORWARD,a.spin));
  a.obj.quaternion.copy(q);
  if(isElem)styleArrowAstra(a.obj,astra,1,time);

  if(isElem&&time>a.sparkAt){
   a.sparkAt=time+.028;
   if(!spawnPooledSpark(end,astra.color,new T.Vector3((Math.random()-.5)*1.4,(Math.random()-.2)*1.5,(Math.random()-.5)*1.4),.26,astra.id==='brahma'?1.35:.92,3.2)){
    const pMesh=new T.Mesh(geometry('OctahedronGeometry',[astra.id==='brahma'?.044:.030,0]),new T.MeshBasicMaterial({color:astra.color,transparent:true,opacity:.9,blending:T.AdditiveBlending}));
    pMesh.position.copy(end);scene.add(pMesh);
    effects.push({obj:pMesh,sharedGeometry:true,life:.26,max:.26,vel:new T.Vector3((Math.random()-.5)*1.4,(Math.random()-.2)*1.5,(Math.random()-.5)*1.4)});
   }
  }

  const hitFloor=end.y<arenaFloor-.06;
  if(a.life<=0||hitFloor||end.distanceTo(view.position)>34){
   if(hitFloor&&(astra.id==='agni'||astra.id==='brahma')){
    triggerAstraEffect(astra,new T.Vector3(end.x,arenaFloor+.1,end.z),null);
    updateHud();
   }
   discardArrow(a);arrows.splice(i,1);if(!a.hitSet.size){streak=0;updateHud()}
  }
 }
}

function reload(){
 const cap=MAX_AMMO+mods.bonusAmmo;
 if(!running||paused||ended||!trackingReady||run.reloading||run.ammo>=cap)return;
 stopHeldFire();run.reloading=true;reloadAt=time+RELOAD_SECONDS/mods.reloadSpeedMult;sound('reload');updateHud();
}

function clearDrawUI(){
 heldFire=false;heldPointer=null;gesture=null;activeTouchId=null;drawSource=null;xrNativeSource=null;
 aimX=0;updateAimDisplay();updateCrosshairCharge(0);drawCue=false;
 sfx.stopAstraDraw();
 if(dom.mantraBanner)dom.mantraBanner.hidden=true;
 if(dom.astraVignette)dom.astraVignette.classList.remove('active');
 dom.drawHandle.classList.remove('drawing','charged');
 dom.fire.classList.remove('drawing','charged');
 dom.cancelDraw.hidden=true;dom.fireLabel.textContent='DRAW';
 dom.drawMeter.style.width='0%';dom.drawText.textContent=isCompactTouch()?'HOLD DRAW · RELEASE':'GRAB STRING · PULL DOWN';
}

function stopHeldFire(){
 clearDrawUI();
 setDhyana(false);
 wantDraw=null;
 rightDrag=null;
 pendingShot=null;
}

function updateOrientation(dt){
 if(mode==='xr')return;
 if(mode==='camera'&&!cameraTouchFallback&&orientation&&orientationBase){
  const q=alignedQuaternion(orientationBase,orientation);adaptiveAim(view.quaternion,q,dt);return;
 }
 if(manualAimAllowed(mode)||(mode==='camera'&&cameraTouchFallback)){
  const turnSpeed=1.75*settings.sensitivity;
  if(keysHeld.has('ArrowLeft')||keysHeld.has('KeyA'))yaw+=turnSpeed*dt;
  if(keysHeld.has('ArrowRight')||keysHeld.has('KeyD'))yaw-=turnSpeed*dt;
  if(keysHeld.has('ArrowUp')||keysHeld.has('KeyW'))pitch=Math.min(1.05,pitch+turnSpeed*.78*dt);
  if(keysHeld.has('ArrowDown')||keysHeld.has('KeyS'))pitch=Math.max(-1.05,pitch-turnSpeed*.78*dt);
  const sx=shakePower>0?(Math.random()-.5)*shakePower:0;
  const sy=shakePower>0?(Math.random()-.5)*shakePower:0;
  view.rotation.set(pitch+sy,yaw+sx,0,'YXZ');
 }
}

function refreshOrientation(){if(!rawOrientation)return;const q=deviceQuaternion(...rawOrientation,screen.orientation?.angle??window.orientation??0);if(q){orientation=q;orientationStamp=performance.now()}}
function onOrientation(e){const raw=[e.alpha,e.beta,e.gamma];if(raw.every(Number.isFinite)){rawOrientation=raw;refreshOrientation()}}
screen.orientation?.addEventListener?.('change',refreshOrientation);window.addEventListener('orientationchange',refreshOrientation);
window.addEventListener('deviceorientation',onOrientation,true);
function orientationAvailable(){return orientation&&performance.now()-orientationStamp<5000}

async function requestMotion(){
 if(typeof DeviceOrientationEvent==='undefined')return false;
 if(typeof DeviceOrientationEvent.requestPermission==='function'){
  try{if(await DeviceOrientationEvent.requestPermission()!=='granted')return false}catch{return false}
 }
 const limit=performance.now()+1400;
 while(!orientationAvailable()&&performance.now()<limit)await new Promise(r=>setTimeout(r,70));
 return orientationAvailable();
}

function setTrackingReady(ready){
 if(trackingReady===ready)return;
 trackingReady=ready;if(!ready){stopHeldFire();dom.drawHandle.hidden=true}
 dom.trackingNotice.hidden=ready||!running;dom.trackingNotice.textContent='Tracking paused · move phone slowly';
 if(running)updateHud();
}

function updateTargetCue(){
 const cue=targetCue(view,robots.filter(r=>r.g.visible).map(r=>r.g.position.clone().add(new T.Vector3(0,.35,0))));
 dom.targetCue.textContent=cue;dom.targetCue.hidden=!cue;
}

function updateThreats(){
 let left=0,right=0;
 for(const r of robots){
  _v1.copy(r.g.position);_v1.y+=.36;
  _v2.copy(_v1).applyMatrix4(view.matrixWorldInverse);
  _v1.project(view);
  if(_v2.z<0&&Math.abs(_v1.x)<=.95&&Math.abs(_v1.y)<=.95)continue;
  if(_v2.x<0)left++;else right++;
 }
 dom.threatLeft.hidden=left===0;dom.threatRight.hidden=right===0;
 dom.threatLeft.textContent=left?'‹ '+left:'';dom.threatRight.textContent=right?right+' ›':'';
}

function setMenuBusy(busy,message='Starting…'){
 dom.startCamera.disabled=dom.startDemo.disabled=busy;
 dom.startXR.disabled=busy||dom.startXR.dataset.unsupported==='true';
 dom.startStatus.hidden=!busy;dom.startStatus.textContent=busy?message:'';
}

function checkXR(){
 if(!navigator.xr?.isSessionSupported){dom.startXR.dataset.unsupported='true';dom.startXR.disabled=true;dom.xrAvailability.textContent='Not supported here · use Motion camera';return}
 navigator.xr.isSessionSupported('immersive-ar').then(ok=>{
  dom.startXR.dataset.unsupported=String(!ok);dom.startXR.disabled=starting||!ok;
  dom.xrAvailability.textContent=ok?'Real-world 3D tracking · place arena':'Not supported here · use Motion camera';
 }).catch(()=>{dom.startXR.dataset.unsupported='true';dom.startXR.disabled=true;dom.xrAvailability.textContent='Unavailable · use Motion camera'});
}

async function startSpatial(){
 if(starting||xrSession)return;
 if(graphicsLost){dom.homeError.textContent='Graphics temporarily unavailable. Reload the page or wait.';dom.homeError.hidden=false;return}
 starting=true;dom.homeError.hidden=true;setMenuBusy(true,'Opening spatial AR…');unlockSound();
 try{
  if(!init()||canvasFallback)throw Error('Spatial AR needs a WebGL 2 capable browser. Try Motion camera.');
  if(!navigator.xr)throw Error('Spatial AR is unsupported. Try Motion camera.');
  const session=await navigator.xr.requestSession('immersive-ar',{requiredFeatures:['local','dom-overlay'],optionalFeatures:['hit-test'],domOverlay:{root:app}});
  xrSession=session;mode='xr';xrHitPoint=null;xrPlacementPending=false;running=false;paused=false;ended=false;trackingReady=false;last=0;
  session.addEventListener('end',()=>queueMicrotask(()=>{if(xrSession===session)onXREnd()}),{once:true});
  session.addEventListener('visibilitychange',()=>{if(session.visibilityState==='hidden'){setTrackingReady(false);if(running&&!paused)pause()}});
  session.addEventListener('selectstart',e=>{
   if(!running||paused||ended||performance.now()-lastPointerAt<180||e.inputSource?.targetRayMode!=='screen')return;
   if(startDraw('xr',0,0,'pad','xr'))xrNativeSource=e.inputSource;
  });
  session.addEventListener('selectend',e=>{if(drawSource==='xr'&&xrNativeSource===e.inputSource)releaseDraw()});
  session.addEventListener('inputsourceschange',e=>{if(drawSource==='xr'&&[...e.removed].includes(xrNativeSource))stopHeldFire()});
  app.classList.add('xr-active');dom.home.hidden=true;dom.hud.hidden=true;dom.placement.hidden=false;dom.placeArena.disabled=true;
  dom.estimatedFloor.hidden=false;dom.estimatedFloor.disabled=true;dom.placeTitle.textContent='Find clear floor space';dom.placeHelp.textContent='Point at an open floor area 2–5 metres away. Move the phone slowly until the marker appears.';
  closeModal(false);scene.background=null;scene.fog=null;world.visible=false;arShadowFloor.visible=false;blaster.visible=false;
  if(!xrPlacer)xrPlacer=mesh(scene,'RingGeometry',[.26,.32,48],new T.MeshBasicMaterial({color:0xf3c77a,side:T.DoubleSide,transparent:true,opacity:.88}),0,0,0,-Math.PI/2);
  xrPlacer.visible=false;xrPlacementStarted=performance.now();
  renderer.xr.enabled=true;renderer.xr.setFramebufferScaleFactor(.86);renderer.xr.setReferenceSpaceType('local');referenceReset=false;
  renderer.xr.cameraAutoUpdate=false;
  await renderer.xr.setSession(session);
  if(xrSession!==session)return;
  activeReference=renderer.xr.getReferenceSpace();if(!activeReference)throw Error('Spatial tracking reference unavailable');activeReference.addEventListener('reset',onReferenceReset);
  renderer.setAnimationLoop((now,frame)=>{if(xrSession&&frame)tick(now,frame)});
  try{const viewer=await session.requestReferenceSpace('viewer');const source=await session.requestHitTestSource({space:viewer});if(xrSession===session)xrHitSource=source;else source.cancel()}catch{dom.estimatedFloor.hidden=false;dom.placeHelp.textContent='Surface scanning is unavailable. Hold the phone at chest height and use the estimated floor.'}
 }catch(e){if(xrSession){try{await xrSession.end()}catch{onXREnd()}}dom.homeError.textContent=e.message||'Spatial AR did not start. Try Motion camera.';dom.homeError.hidden=false}
 finally{starting=false;setMenuBusy(false)}
}

function onXREnd(){
 activeReference?.removeEventListener('reset',onReferenceReset);activeReference=null;referenceReset=false;stopHeldFire();sfx.stopAmbience();
 try{xrHitSource?.cancel()}catch{}xrHitSource=null;xrSession=null;xrHitPoint=null;
 if(renderer?.xr){renderer.setAnimationLoop(null);renderer.xr.enabled=false;renderer.xr.cameraAutoUpdate=true}
 app.classList.remove('xr-active');if(xrPlacer)xrPlacer.visible=false;dom.placement.hidden=true;
 mode='demo';running=false;paused=false;ended=false;xrPlacementPending=false;activeBoons=null;boonOpenAt=0;if(dom.boonModal)dom.boonModal.hidden=true;saveBest();clearRobots();dom.hud.hidden=true;dom.home.hidden=false;closeModal(false);blaster.visible=true;view.position.set(0,1.5,0);resize();renderer?.clear();
}

function onReferenceReset(){
 referenceReset=true;setTrackingReady(false);
 if(running){paused=true;openModal('tracking','AR tracking reset','<p>The phone lost its original world position. Restart spatial setup to avoid shifting the rakshas.</p>',[['Main menu',home]],false)}
 else{xrHitPoint=null;dom.placeArena.disabled=true;dom.estimatedFloor.hidden=true;dom.placeTitle.textContent='Tracking reset';dom.placeHelp.textContent='Return to the menu and start Spatial AR again.'}
}

function trackXR(frame){
 const ref=renderer.xr.getReferenceSpace();if(!ref||referenceReset||xrSession?.visibilityState==='hidden')return false;
 const pose=frame.getViewerPose(ref);
 const allowEstFallback=!dom.placement.hidden&&performance.now()-xrPlacementStarted>2000;
 if(!pose||pose.emulatedPosition===true){
  if(allowEstFallback){
   setTrackingReady(true);dom.estimatedFloor.hidden=false;dom.estimatedFloor.disabled=xrPlacementPending;
   dom.placeArena.disabled=true;xrHitPoint=null;if(xrPlacer)xrPlacer.visible=false;
   dom.placeTitle.textContent='Floor scan slow';dom.placeHelp.textContent='Tap Use estimated floor instead to start right away, or scan a well-lit floor.';
   return true;
  }
  setTrackingReady(false);dom.placeArena.disabled=true;dom.estimatedFloor.disabled=true;xrHitPoint=null;if(xrPlacer)xrPlacer.visible=false;
  if(!dom.placement.hidden){dom.placeTitle.textContent='Finding tracking';dom.placeHelp.textContent='Move the phone gently while looking at a well-lit floor.'}
  return false;
 }
 renderer.xr.updateCamera(view);view.updateMatrixWorld(true);
 view.aspect=view.projectionMatrix.elements[5]/view.projectionMatrix.elements[0];
 setTrackingReady(true);dom.estimatedFloor.disabled=false;
 if(!dom.placement.hidden){
  xrHitPoint=null;
  if(xrHitSource){
   try{
    for(const hit of frame.getHitTestResults(xrHitSource)){
     const p=hit.getPose(ref);if(!p)continue;
     const t=p.transform.position,q=p.transform.orientation,normal=new T.Vector3(0,1,0).applyQuaternion(new T.Quaternion(q.x,q.y,q.z,q.w));
     const point=new T.Vector3(t.x,t.y,t.z),d=Math.hypot(point.x-view.position.x,point.z-view.position.z);
     if(normal.y>.62&&point.y<view.position.y-.18&&d>.60&&d<8){xrHitPoint=point;break}
    }
   }catch{xrHitSource=null;dom.estimatedFloor.hidden=false}
  }
  xrPlacer.visible=!!xrHitPoint;if(xrHitPoint){xrPlacer.position.copy(xrHitPoint);xrPlacer.position.y+=.012}
  dom.placeArena.disabled=xrPlacementPending||!xrHitPoint;dom.estimatedFloor.disabled=xrPlacementPending;
  if(!xrPlacementPending){
   dom.placeTitle.textContent=xrHitPoint?'Floor ready':'Find clear floor space';
   dom.placeHelp.textContent=xrHitPoint?'Tap Place arena. The rakshas will approach from beyond the marker.':'Scan a clear floor, or use the estimated floor to begin immediately.';
  }
  dom.estimatedFloor.hidden=false;
 }
 return true;
}

async function placeXR(estimated=false){
 if(!xrSession||referenceReset||!trackingReady||xrPlacementPending||(!estimated&&!xrHitPoint))return;
 const session=xrSession,p=view.position.clone(),q=view.quaternion.clone(),point=xrHitPoint?.clone();
 xrPlacementPending=true;dom.placeArena.disabled=dom.estimatedFloor.disabled=true;dom.placeTitle.textContent='Preparing hunt';
 try{
  if(!await monsterReady)throw Error('Character could not load. Return to the menu and retry.');
  if(xrSession!==session||running||referenceReset)return;
  arenaOrigin.set(p.x,0,p.z);arenaFloor=estimated?p.y-1.35:point.y;
  arenaHeading=estimated?headingFromQuaternion(q):Math.atan2(p.x-point.x,p.z-point.z);
  arenaDistance=estimated?5.8:Math.max(5.8,Math.hypot(point.x-p.x,point.z-p.z));
  xrPlacer.visible=false;dom.placement.hidden=true;blaster.visible=true;beginRun(true);
 }catch(e){dom.placeTitle.textContent='Could not start hunt';dom.placeHelp.textContent=e.message}
 finally{xrPlacementPending=false}
}

dom.placeArena.onclick=()=>placeXR(false);dom.estimatedFloor.onclick=()=>placeXR(true);dom.cancelXR.onclick=()=>xrSession?.end();
app.addEventListener('beforexrselect',e=>{if(e.target?.closest?.('button,#drawZone,#lookArea,.modal'))e.preventDefault()});
checkXR();

function renderCanvas(ctx,canvas){
 const w=canvas.width,h=canvas.height;ctx.clearRect(0,0,w,h);view.updateMatrixWorld(true);
 const project=p=>{const q=p.clone().applyMatrix4(view.matrixWorldInverse);if(q.z>=-.05)return null;const v=p.clone().project(view);return {x:(v.x+1)*w/2,y:(1-v.y)*h/2,z:-q.z,scale:h/(2*Math.tan(view.fov*Math.PI/360)*-q.z)}};
 const line=(a,b,c,width=1)=>{ctx.strokeStyle=c;ctx.lineWidth=width;ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke()};
 const poly=(pts,fill)=>{ctx.beginPath();pts.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.closePath();ctx.fillStyle=fill;ctx.fill()};
 const ellipse=(x,y,rx,ry,c)=>{ctx.beginPath();ctx.ellipse(x,y,rx,ry,0,0,Math.PI*2);ctx.fillStyle=c;ctx.fill()};
 if(mode==='demo'){
  if(arenaArt.complete&&arenaArt.naturalWidth){
   const iw=arenaArt.naturalWidth,ih=arenaArt.naturalHeight,sh=h*1.32,sw=sh*iw/ih;
   const localYaw=headingFromQuaternion(view.quaternion),ox=((localYaw/Math.PI*sw*.5)%sw+sw)%sw,oy=(h-sh)*.5+Math.max(-h*.13,Math.min(h*.13,pitch*h*.43));
   ctx.save();ctx.fillStyle='#191815';ctx.fillRect(0,0,w,h);
   let x=(w-sw)/2-ox;while(x>0)x-=sw;let index=0;
   for(;x<w;x+=sw){ctx.save();if(index%2===0)ctx.drawImage(arenaArt,x,oy,sw,sh);else{ctx.translate(x+sw,oy);ctx.scale(-1,1);ctx.drawImage(arenaArt,0,0,sw,sh)}ctx.restore();index++}
   ctx.restore();
  }else{const bg=ctx.createLinearGradient(0,0,0,h);bg.addColorStop(0,'#171e29');bg.addColorStop(.50,'#463b2f');bg.addColorStop(1,'#221b14');ctx.fillStyle=bg;ctx.fillRect(0,0,w,h)}
 }
 for(const {r,p} of [...robots,...fallen].map(r=>({r,p:project(r.deathAt!==undefined?r.g.position:new T.Vector3(r.g.position.x,arenaFloor+.74,r.g.position.z))})).filter(x=>x.p).sort((a,b)=>b.p.z-a.p.z)){
  const k=p.scale;if(p.x<-k*2||p.x>w+k*2)continue;ctx.save();ctx.translate(p.x,p.y);ctx.scale(k,k);
  if(r.deathAt!==undefined){const q=Math.min(1,(time-r.deathAt)/.55);ctx.rotate(q*1.25);ctx.globalAlpha=1-q*.55}
  ellipse(0,.74,.49,.09,'#0006');
  const {cycle,walk,attack,hit}=r.poseState;
  if(atlas.complete&&atlas.naturalWidth){
   const frame=spriteFrame(cycle,walk,attack,hit);
   ctx.save();
   ctx.filter=(r.kind==='scout'?'hue-rotate(22deg)':r.kind==='guard'?'hue-rotate(230deg)':r.kind==='boss'?'saturate(1.25)':'none');
   ctx.drawImage(atlas,(frame%7)*384,Math.floor(frame/7)*512,384,512,-.95625,-1.575,1.9125,2.55);ctx.restore();
  }
  if(r.hp>0){
   if(r.bar.visible){ctx.fillStyle='#251b17';ctx.fillRect(-.30,-1.43,.60,.037);ctx.fillStyle='#ffae63';ctx.fillRect(-.29,-1.42,.58*r.hp/r.maxHp,.022)}
   if(r.chargeRing.visible){ctx.strokeStyle='#ff743c';ctx.lineWidth=.022;ctx.beginPath();ctx.ellipse(0,.74,.52,.12,0,0,Math.PI*2);ctx.stroke()}
  }
  ctx.restore();
 }
 for(const a of arrows){const tip=project(a.obj.position);const tail=project(a.obj.position.clone().addScaledVector(a.velocity.clone().normalize(),-ARROW_LENGTH));if(tip&&tail){line(tail,tip,'#dfb376',3);ctx.shadowBlur=9;ctx.shadowColor='#ffc779';line(tail,tip,'#ffdda0',1);ctx.shadowBlur=0}}
 for(const a of embedded){const tip=project(a.obj.getWorldPosition(new T.Vector3())),tail=project(a.obj.localToWorld(new T.Vector3(0,0,.64)));if(tip&&tail){line(tail,tip,'#4a2b14',4);line(tail,tip,'#e7bc80',2)}}
 for(const e of effects){const p=project(e.obj.position);if(p){ctx.globalAlpha=Math.min(1,e.life/e.max);const color='#'+e.obj.material.color.getHexString();if(e.ring){ctx.strokeStyle=color;ctx.lineWidth=2;ctx.beginPath();ctx.arc(p.x,p.y,Math.max(3,p.scale*.07*e.obj.scale.x),0,2*Math.PI);ctx.stroke()}else ellipse(p.x,p.y,Math.max(1,p.scale*.021),Math.max(1,p.scale*.021),color);ctx.globalAlpha=1}}
 for(const b of enemyBolts){const p=project(b.obj.position);if(p){ctx.save();ctx.shadowBlur=18;ctx.shadowColor='#ff4f18';ellipse(p.x,p.y,Math.max(3,p.scale*.11),Math.max(3,p.scale*.11),'#ff7936');ellipse(p.x,p.y,Math.max(1,p.scale*.045),Math.max(1,p.scale*.045),'#fff0ae');ctx.restore()}}
 if(bowAtlas.complete&&bowAtlas.naturalWidth){
  const nocking=run.reloading||run.ammo<=0||time-shotAt<REFIT_TIME,frame=nocking?13:Math.min(12,Math.round(visualDraw*12));
  const l=fallbackBowLayout(w,h,visualDraw);
  ctx.save();ctx.translate(l.x+l.size*.5,l.y+l.size*.5+(run.reloading?h*.10:0));ctx.rotate(l.angle);
  ctx.drawImage(bowAtlas,(frame%4)*512,Math.floor(frame/4)*512,512,512,-l.size*.5,-l.size*.5,l.size,l.size);ctx.restore();
 }
}

function tick(now,frame=null){
 const realDt=stepTime(now,last);last=now;if(!renderer||graphicsLost)return;
 if(mode==='xr'){if(!frame||!xrSession)return;if(!trackXR(frame))return;if(!running||paused||ended){renderer.render(scene,view);return}}
 else if(!running||paused||ended)return;
 if(mode==='camera'&&!streamInterrupted){setTrackingReady(cameraTouchFallback||!!orientation)}
 if(!trackingReady)return;
 _v1.set(0,0,-1).applyQuaternion(view.quaternion);
 _v2.set(0,1,0).applyQuaternion(view.quaternion);
 sfx.updateListener(view.position,_v1,_v2);
 if(dhyanaActive){
  dhyanaFocus=Math.max(0,dhyanaFocus-realDt*30*mods.dhyanaDrainMult);
  if(dhyanaFocus<=0)setDhyana(false);
 }else if(dhyanaFocus<100){
  dhyanaFocus=Math.min(100,dhyanaFocus+realDt*15);
 }
 const dhPct=Math.round(dhyanaFocus);
 if(dom.dhyanaFill&&dhPct!==lastDhyanaPct){lastDhyanaPct=dhPct;dom.dhyanaFill.style.width=dhPct+'%'}
 if(dom.dhyanaBtn)dom.dhyanaBtn.classList.toggle('recharging',dhyanaFocus<=8&&!dhyanaActive);
 const hitFrozen=performance.now()<hitStopUntil;
 const dt=hitFrozen?0:(dhyanaActive?realDt*.35:realDt);
 time+=dt;
 if(boonOpenAt&&time>=boonOpenAt&&!robots.length&&!activeBoons){boonOpenAt=0;renderFrame();openBoonPicker();return}
 shakePower=Math.max(0,shakePower-dt*.14);
 updateOrientation(realDt);

 if(!canvasFallback&&mode!=='xr'&&settings.graphics==='auto'&&realDt>0){
  avgFrame=avgFrame*.96+realDt*.04;
  if(time>qualityAt+2.5){
   qualityAt=time;
   if(avgFrame>.030&&!bloomAutoOff){bloomAutoOff=true}
   else if(avgFrame<.019&&bloomAutoOff){bloomAutoOff=false}
   const scale=avgFrame>.036?Math.max(.80,qualityScale-.15):avgFrame<.021?Math.min(1.35,qualityScale+.1):qualityScale;
   if(Math.abs(scale-qualityScale)>.04){qualityScale=scale;renderer.setPixelRatio(Math.min(devicePixelRatio||1,qualityScale));resize()}
  }
 }

 if(mode==='demo'&&world.visible){
  if(brazierFireMat?.uniforms)brazierFireMat.uniforms.uTime.value=time;
  for(const b of brazierLights){
   const flick=1+.18*Math.sin(time*11+b.phase)+.10*Math.sin(time*23+b.phase*1.7);
   b.light.intensity=15*flick;
   b.flame.scale.set(1,flick,1);
  }
  if(emberPoints){
   const pos=emberPoints.geometry.attributes.position,vel=emberPoints.userData.vel;
   for(let i=0;i<vel.length;i++){
    let y=pos.getY(i)+vel[i]*dt;
    let x=pos.getX(i)+Math.sin(time*.8+i)*.12*dt;
    if(y>6.2)y=.25;
    pos.setXYZ(i,x,y,pos.getZ(i));
   }
   pos.needsUpdate=true;
  }
 }

 if(run.reloading&&time>=reloadAt){finishReload(run);run.ammo=MAX_AMMO+mods.bonusAmmo;updateHud()}
 if(nextWave&&time>=nextWave){run.wave++;spawnWave()}
 const reloadDur=RELOAD_SECONDS/mods.reloadSpeedMult;
 const relPct=run.reloading?Math.round((1-Math.max(0,reloadAt-time)/reloadDur)*100):0;
 if(relPct!==lastReloadPct){lastReloadPct=relPct;dom.reloadProgress.style.width=relPct+'%'}
 const bp=run.reloading?Math.sin(Math.max(0,reloadAt-time)/reloadDur*Math.PI)*.20:0;
 recoil=Math.max(0,recoil-dt*.65);
 fovPunch=Math.max(0,fovPunch-realDt*16);
 const readyToNock=time-shotAt>=REFIT_TIME;
 if(wantDraw&&!heldFire&&!pendingShot&&!run.reloading&&run.ammo>0&&readyToNock){
  const wd=wantDraw;wantDraw=null;startDraw(wd.pointer,wd.x,wd.y,wd.kind,wd.source);
 }
 const fraction=drawFraction();
 visualDraw=heldFire?fraction:smooth(visualDraw,0,dt||.016,28);

 // Hold zoom FOV steady until any pendingShot has committed so aim never shifts on release
 if(mode==='demo'&&!pendingShot){
  const targetFov=baseFov-(heldFire?visualDraw*6.5:0)+fovPunch;
  if(Math.abs(currentFov-targetFov)>.02){
   currentFov=smooth(currentFov,targetFov,realDt||.016,14);
   view.fov=currentFov;view.updateProjectionMatrix();
  }
 }

 const chargePercent=Math.round(fraction*100);
 updateBowLayout(visualDraw,bp);
 updateCrosshairCharge(heldFire?fraction:0);
 const state=nextChargeState({held:heldFire,ammo:run.ammo,reloading:run.reloading,ready:readyToNock,tracking:trackingReady,cooldown:!readyToNock});
 if(chargePercent!==lastDrawPct){lastDrawPct=chargePercent;dom.drawMeter.style.width=chargePercent+'%'}
 const drawText=state==='drawing'?(chargePercent>=99?'FULL DRAW · AIM & RELEASE':chargePercent+'% DRAWN'):state==='nocking'?'NOCKING ARROW':state==='reloading'?'REFILLING ARROWS':state==='empty'?'REFILL TO SHOOT':isPointerLocked()?'HOLD LEFT-CLICK TO DRAW':(isCompactTouch()?'HOLD DRAW · RELEASE':'GRAB STRING · PULL DOWN');
 if(dom.drawText.textContent!==drawText)dom.drawText.textContent=drawText;
 const fireLabel=state==='drawing'?'RELEASE':state==='nocking'?'NOCKING':'DRAW';
 if(dom.fireLabel.textContent!==fireLabel)dom.fireLabel.textContent=fireLabel;
 dom.fire.classList.toggle('charged',heldFire&&chargePercent>=99);
 dom.fire.classList.toggle('nocking',state==='nocking');
 dom.fire.style.setProperty('--draw',chargePercent+'%');
 const curDrawAstra=activeAstra();
 if(heldFire&&curDrawAstra.id!=='steel'){
  sfx.updateAstraDraw(fraction);
 }
 if(mode==='demo'&&scene.background&&scene.fog){
  const stormBlend=heldFire&&curDrawAstra.id!=='steel'?(.25+visualDraw*.75):0;
  _c1.setHex(0x111722).lerp(_c2.setHex(curDrawAstra.skyHex),stormBlend);
  scene.background.lerp(_c1,Math.min(1,dt*5));
  _c1.setHex(0x141b24).lerp(_c2.setHex(curDrawAstra.fogHex),stormBlend);
  scene.fog.color.lerp(_c1,Math.min(1,dt*5));
  if(stormSky?.material?.uniforms){
   const u=stormSky.material.uniforms;
   u.uTime.value=time;
   u.uStorm.value+=(stormBlend-u.uStorm.value)*Math.min(1,dt*4.5);
   if(heldFire&&(curDrawAstra.id==='vajra'||curDrawAstra.id==='brahma')&&Math.random()<dt*2.4)skyFlash=Math.max(skyFlash,.55+Math.random()*.35);
   skyFlash=Math.max(0,skyFlash-realDt*2.8);
   u.uFlash.value=skyFlash;
   u.uStormColor.value.lerp(_c2.setHex(curDrawAstra.skyHex||0x28120c),Math.min(1,dt*4));
   u.uCloudTint.value.lerp(_c3.setHex(curDrawAstra.id!=='steel'?curDrawAstra.color:0x526584),Math.min(1,dt*4));
   stormSky.position.set(view.position.x,0,view.position.z);
  }
  if(lightningLight){
   lightningLight.intensity=skyFlash*4.6;
   lightningLight.color.setHex(curDrawAstra.id!=='steel'?curDrawAstra.color:0xd8e8ff);
  }
 }
 if(heldFire&&chargePercent>=99&&!drawCue){
  drawCue=true;
  if(curDrawAstra.id!=='steel'){
   sound('thunder_crack');
   skyFlash=1.0;
   shakePower=Math.max(shakePower,.012);
   vibrate([16,18,22]);
  }else{
   sound('ready');
   vibrate(12);
  }
 }

 if(astraEnergy<MAX_ASTRA_ENERGY){
  const prevE=Math.floor(astraEnergy);
  astraEnergy=gainAstraEnergy(astraEnergy,dt*2.4);
  if(Math.floor(astraEnergy)!==prevE)updateAstraHud();
 }

 let charging=false;
 for(const r of [...robots]){
  if(r.hp<=0)continue;
  const g=r.g,p=g.position;
  const stunned=time<r.stunUntil,burning=time<r.burnUntil;
  if(burning){
   ensureBurnFx(r);
   if(r.burnFx){
    const burnFade=Math.min(1,(r.burnUntil-time)/.65);
    _q1.copy(g.quaternion).invert().multiply(view.quaternion);
    for(const f of r.burnFx.flames){
     f.mesh.quaternion.copy(_q1);
     const flick=.82+Math.sin(time*28+f.phase)*.22+Math.cos(time*17+f.phase)*.10;
     f.mesh.scale.set(flick*burnFade,(flick*1.12)*burnFade,1);
     f.mesh.position.y=f.baseY+Math.sin(time*22+f.phase)*.04;
     if(f.mat.uniforms){f.mat.uniforms.uTime.value=time+f.phase;f.mat.uniforms.uOpacity.value=.92*burnFade}
     else f.mat.opacity=.88*burnFade;
    }
    if(combatFlashPower<3.2)pulseCombatLight(_v3.set(p.x,p.y+.55,p.z),0xff5a14,3.4*burnFade);
   }
   if(Math.random()<dt*14){
    const ep=new T.Vector3(p.x+(Math.random()-.5)*.55,p.y+(Math.random()-.1)*.95,p.z+(Math.random()-.5)*.55);
    const ev=new T.Vector3((Math.random()-.5)*.7,2.4+Math.random()*1.8,(Math.random()-.5)*.7);
    if(!spawnPooledSpark(ep,Math.random()<.5?0xff4c12:0xffcf48,ev,.38,1.15,1.6)){
     const fm=new T.Mesh(geometry('OctahedronGeometry',[.038,0]),new T.MeshBasicMaterial({color:0xff7c24,transparent:true,opacity:.9,blending:T.AdditiveBlending}));
     fm.position.copy(ep);scene.add(fm);effects.push({obj:fm,sharedGeometry:true,life:.36,max:.36,vel:ev});
    }
   }
   if(time>=r.burnTick){
    r.burnTick=time+.75;
    sfx.playSpatial('burn_crackle',p,1);
    damageRobotExtra(r,1,p.clone().add(new T.Vector3(0,.55,0)),'🔥 BURNING','agni',0xff5a18);
    if(r.hp<=0){makeBurst(p.clone().add(new T.Vector3(0,.4,0)),0xff641c,32,6.2);updateHud();continue}
   }
  }else if(r.burnFx){
   removeBurnFx(r);
  }
  if(stunned&&Math.random()<dt*12){
   const a1=p.clone().add(new T.Vector3((Math.random()-.5)*.6,(Math.random())*1.1,(Math.random()-.5)*.6));
   const a2=p.clone().add(new T.Vector3((Math.random()-.5)*.6,(Math.random())*1.1,(Math.random()-.5)*.6));
   spawnLightningArc(a1,a2,0x9cb8ff);
  }
  const slowed=time<r.limpUntil,staggered=time<r.staggerUntil;
  const moveScale=stunned?0:staggered?.13:slowed?.45:1;
  r.motionClock=(r.motionClock||0)+dt*moveScale;
  const prevDist=r.dist,prevAngle=r.angle;
  const atRing=updatePatrol(r,r.motionClock,dt*moveScale,run.wave);
  const moved=Math.hypot(prevDist-r.dist,(prevAngle-r.angle)*r.dist);
  const targetWalk=atRing?.28*moveScale:moveScale;
  r.walkBlend=(r.walkBlend??targetWalk)+(targetWalk-(r.walkBlend??targetWalk))*(1-Math.exp(-dt*11));
  const walk=r.walkBlend;
  r.walkCycle=gaitAdvance(r.walkCycle,moved,dt,atRing);
  const footPhase=Math.floor(r.walkCycle/Math.PI);
  if(r.footPhase!==footPhase&&walk>.55&&time>=nextFootstep){
   nextFootstep=time+.16;
   sfx.playSpatial('footstep',p,Math.min(1,3.2/Math.max(2,r.dist)));
   if(mode==='demo'&&!canvasFallback)makeDustPuff(p);
  }
  r.footPhase=footPhase;
  const bob=Math.abs(Math.sin(r.walkCycle))*.055*walk;
  p.copy(worldRobotPose(arenaOrigin,r.angle,r.dist,arenaFloor+.74+bob));
  r.shadow.position.y=-.74-bob;r.chargeRing.position.y=-.72-bob;
  const engageDist=r.kind==='scout'?9.6:r.kind==='boss'?9.2:8.2;
  const inCombatRange=atRing||r.dist<=engageDist;
  const warning=armAttack(r,time,inCombatRange&&(run.wave!==1||run.shots>0||time>2.2));
  if(warning&&!r.wasCharging){sfx.playSpatial('growl',p,1);r.wasCharging=true}
  if(!warning)r.wasCharging=false;
  charging||=warning;
  r.chargeRing.visible=warning||r.kind==='boss';
  if(r.weaponFlare){
   r.weaponFlare.visible=warning;
   if(warning){
    const wf=.85+.45*Math.sin(time*28);
    r.weaponFlare.scale.setScalar(wf);
    r.weaponFlare.material.opacity=.92;
   }
  }
  r.chargeRing.material.opacity=warning?.68+.24*Math.sin(time*18):r.kind==='boss'?.26+.12*Math.sin(time*4):0;
  const attack=resolveAttack(r,time,nextDamageTime,run.wave);nextDamageTime=attack.nextDamageTime;
  if(attack.damage)r.strikeUntil=time+.35;
  g.rotation.y=Math.atan2(view.position.x-p.x,view.position.z-p.z);
  const cycle=r.walkCycle,wind=warning?Math.max(0,Math.min(1,1-(r.attackAt-time)/.65)):0;
  const strike=time<(r.strikeUntil||0)?Math.max(0,(r.strikeUntil-time)/.35):0;
  const attackPose=Math.max(wind*wind*(3-2*wind),strike*strike);
  const hit=Math.min(1,r.flash/.34);
  r.poseState={cycle,walk,attack:attackPose,hit};
  poseMonster(r.actor,cycle,walk,attackPose,hit,r.hitPart,slowed?1:0);
  const burnPulse=burning?(.68+.32*Math.sin(time*24)):0;
  const stunPulse=stunned?(.65+.35*Math.sin(time*38)):0;
  tintMonster(r.actor,hit,1,wind,{burn:burnPulse,stun:stunPulse});
  const fL=r.actor.joints.footL.localToWorld(_v1.set(0,-.11,.035)).y;
  const fR=r.actor.joints.footR.localToWorld(_v2.set(0,-.11,.035)).y;
  const footY=fL<fR?fL:fR;
  const correction=Math.max(-.25,Math.min(.18,arenaFloor-footY));
  p.y+=correction;r.shadow.position.y=-.74-bob-correction;r.chargeRing.position.y=-.72-bob-correction;
  if(attack.damage)sendEnemyBolt(r,attack.damage);
  r.bar.visible=r.hp<r.maxHp||warning||lastAim?.robot===r;
  r.bar.quaternion.copy(_q1.copy(g.quaternion).invert().multiply(view.quaternion));
  r.flash=Math.max(0,r.flash-dt);
  g.visible=mode!=='xr'||Math.hypot(p.x-view.position.x,p.z-view.position.z)>.48;
 }
 dom.attackNotice.hidden=!charging;

 for(let i=effects.length-1;i>=0;i--){
  const e=effects[i];e.life-=dt;
  if(e.life<=0){discardEffect(e);effects.splice(i,1)}
  else{
   if(e.vel){e.obj.position.addScaledVector(e.vel,dt);e.vel.y-=dt*5}
   if(e.obj.material)e.obj.material.opacity=(e.life/e.max)*(e.dust?.35:1);
   if(e.ring){e.obj.quaternion.copy(view.quaternion);e.obj.scale.setScalar(1+(1-e.life/e.max)*6)}
   if(e.shock){if(e.billboard)e.obj.quaternion.copy(view.quaternion);e.obj.scale.setScalar(1+(1-e.life/e.max)*e.shock)}
   if(e.pillar){const f=1-e.life/e.max;e.obj.scale.set(1+f*1.8,1,1+f*1.8);e.obj.rotation.y+=dt*4}
   if(e.cyclone){
    const f=1-e.life/e.max;
    e.obj.rotation.y+=dt*14;
    e.obj.scale.set(1+f*2.2,1+f*1.4,1+f*2.2);
    if(e.mats)for(const m of e.mats)m.opacity=(e.life/e.max)*.8;
   }
   if(e.dust){e.obj.scale.setScalar(1+(1-e.life/e.max)*3.2);e.obj.position.y+=dt*.18}
  }
 }
 updateSparkPool(dt);
 if(advanceEnemyBolts())return;
 advanceArrows(dt);
 for(let i=embedded.length-1;i>=0;i--){if(time>=embedded[i].until){embedded[i].obj.removeFromParent();embedded.splice(i,1)}}
 for(let i=fallen.length-1;i>=0;i--){
  const r=fallen[i],t=Math.min(1,(time-r.deathAt)/.85);
  r.g.rotation.x=-1.35*t*t;r.g.rotation.z=.20*t;r.g.position.y=arenaFloor+.74-.42*t*t;
  if(r.deathZone==='head')dissolveHead(r.actor,t);
  if(t>.48)tintMonster(r.actor,0,Math.max(0,(1-t)/.52));
  if(t>=1){discardRobot(r);fallen.splice(i,1)}
 }

 view.updateMatrixWorld(true);anchorFeedback();updateTargetCue();updateThreats();
 const fired=commitPendingShot();
 if(!lastAim||time-aimAt>.033){lastAim=rayHit();aimAt=time}
 const aimHit=lastAim;
 if(!fired){poseBowCharge(visualDraw,aimHit,readyToNock)}
 else{updateBowLayout(0);poseBowCharge(0,aimHit,false)}
 updateStringHandle(!fired&&readyToNock);
 dom.aim.classList.toggle('lock',!!aimHit.robot&&aimHit.robot.hp>0);
 dom.aimZone.hidden=!aimHit.robot||aimHit.robot.hp<=0;
 if(aimHit.robot&&aimHit.robot.hp>0){
  const zone=aimHit.zone||'body';
  if(dom.aimZone.dataset.zone!==zone){dom.aimZone.textContent=zone.toUpperCase();dom.aimZone.dataset.zone=zone}
 }
 if(astraFlyLight){
  const elemArrow=arrows.find(a=>a.astra&&a.astra.id!=='steel');
  if(elemArrow&&settings.graphics!=='performance'){
   astraFlyLight.position.copy(elemArrow.obj.position);
   astraFlyLight.color.setHex(elemArrow.astra.color);
   astraFlyLight.intensity=elemArrow.astra.id==='brahma'?7.2:4.2;
  }else astraFlyLight.intensity=0;
 }
 if(combatFlashLight){
  combatFlashPower=Math.max(0,combatFlashPower-realDt*14);
  combatFlashLight.intensity=settings.graphics!=='performance'?combatFlashPower:0;
 }
 dom.banner.hidden=time>=bannerUntil;
 const dOp=time<damageUntil?'1':'0';
 if(dOp!==lastDangerOp){lastDangerOp=dOp;dom.danger.style.opacity=dOp}
 renderFrame();
}

function regularLoop(now){requestAnimationFrame(regularLoop);if(!xrSession)tick(now)}
requestAnimationFrame(regularLoop);

async function acquireCamera(generation){
 if(!navigator.mediaDevices?.getUserMedia)throw Error('Camera access requires HTTPS and a supported browser.');
 let next;
 try{
  next=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'},width:{ideal:1280},height:{ideal:720}},audio:false});
 }catch{
  next=await navigator.mediaDevices.getUserMedia({video:true,audio:false});
 }
 if(generation!==runGeneration||document.hidden){next.getTracks().forEach(t=>t.stop());throw Error('Camera start cancelled. Return to the game and try again.')}
 stream=next;streamInterrupted=false;
 for(const track of next.getVideoTracks()){
  const interrupt=()=>{if(stream!==next||!running||mode!=='camera')return;streamInterrupted=true;setTrackingReady(false);pause();dom.trackingNotice.textContent='Camera interrupted · resume to reconnect'};
  track.addEventListener('ended',interrupt);track.addEventListener('mute',interrupt);
 }
 dom.camera.playsInline=true;dom.camera.muted=true;dom.camera.autoplay=true;
 dom.camera.srcObject=next;dom.camera.hidden=false;
 try{
  await dom.camera.play();
  if(!dom.camera.videoWidth){await new Promise(res=>{dom.camera.addEventListener('loadedmetadata',res,{once:true});setTimeout(res,800)})}
  if(generation!==runGeneration||document.hidden)throw Error('Camera start cancelled.');
  resize();
 }catch(e){stopCamera();throw e}
}

async function start(selected){
 if(starting)return;
 if(graphicsLost){dom.homeError.textContent='Graphics temporarily unavailable. Reload the page or wait.';dom.homeError.hidden=false;return}
 starting=true;dom.homeError.hidden=true;unlockSound();
 if(!init()){starting=false;return}
 mode=selected;setMenuBusy(true,selected==='camera'?'Turn your phone gently to check motion…':'Loading moonlit temple arena…');
 const generation=++runGeneration;
 try{
  cameraTouchFallback=false;
  if(selected==='camera'){
   const hasGyro=await requestMotion();
   cameraTouchFallback=!hasGyro;
   dom.startStatus.textContent='Allow access to your camera…';
   await acquireCamera(generation);
  }
  dom.startStatus.textContent='Preparing animated characters…';
  if(!await monsterReady)throw Error('Could not load character model. Please try refreshing.');
  if(canvasFallback)await Promise.allSettled([atlas.decode(),bowAtlas.decode(),arenaArt.decode()]);
 }catch(e){
  stopCamera();
  dom.homeError.textContent=e.name==='NotAllowedError'?'Camera or motion permission was denied. Allow access and try again.':e.name==='NotFoundError'?'No camera found. Use Training arena.':(e.message||'Could not open camera. Try Training arena.');
  dom.homeError.hidden=false;starting=false;setMenuBusy(false);return;
 }
 starting=false;setMenuBusy(false);beginRun();
}

async function resumeGame(){
 if(!running||ended||resumeBusy)return;
 if(graphicsLost){toast('Graphics are still recovering. Please wait or return to menu.');return}
 if(referenceReset){home();return}
 if(mode==='camera'&&(streamInterrupted||shouldResumeCamera(mode,stream))){
  resumeBusy=true;stopCamera();dom.closeModal.hidden=true;dom.modalBody.innerHTML='<p>Reconnecting your rear camera…</p>';for(const b of dom.modalActions.querySelectorAll('button'))b.disabled=true;
  try{await acquireCamera(runGeneration);if(!running||ended)return;setTrackingReady(true);app.classList.add('motion-active');closeModal()}
  catch{if(running&&!ended)openModal('pause','Camera unavailable','<p>The camera could not reconnect. Check permission and retry, or return to the menu.</p>',[['Retry camera',resumeGame],['Main menu',home]],false)}
  finally{resumeBusy=false}
  return;
 }
 if(mode!=='xr')setTrackingReady(true);
 closeModal();
 if(mode==='demo')sfx.startAmbience();
}

async function restartGame(){
 if(resumeBusy||graphicsLost)return;
 if(referenceReset){home();return}
 if(mode==='camera'&&shouldResumeCamera(mode,stream)){
  resumeBusy=true;stopCamera();dom.modalBody.innerHTML='<p>Starting a fresh camera run…</p>';for(const b of dom.modalActions.querySelectorAll('button'))b.disabled=true;dom.closeModal.hidden=true;
  try{await acquireCamera(runGeneration);if(running)beginRun()}
  catch{if(running)openModal('restart','Camera unavailable','<p>Check camera permission and try again.</p>',[['Retry camera',restartGame],['Main menu',home]],false)}
  finally{resumeBusy=false}return;
 }
 beginRun(mode==='xr');
}

function beginRun(placed=false){
 clearRobots();stopHeldFire();keysHeld.clear();
 if(document.pointerLockElement)document.exitPointerLock?.();
 impactUntil=0;visualDraw=0;lastAim=null;aimAt=-1;drawReleaseAt=-1;nextFootstep=0;shakePower=0;fovPunch=0;wantDraw=null;rightDrag=null;multiKillCount=0;multiKillAt=0;combatFlashPower=0;bloomAutoOff=false;lastReloadPct=-1;lastDhyanaPct=-1;lastDrawPct=-1;lastDangerOp='';astraEnergy=MAX_ASTRA_ENERGY;selectedAstra='steel';dhyanaFocus=100;dhyanaActive=false;hitStopUntil=0;mods=defaultModifiers();activeBoons=null;boonOpenAt=0;if(dom.boonModal)dom.boonModal.hidden=true;if(dom.dhyanaBtn)dom.dhyanaBtn.classList.remove('active');if(dom.dhyanaVignette)dom.dhyanaVignette.classList.remove('active');
 run=newRun();time=0;last=0;shotAt=-1;nextWave=0;nextDamageTime=0;streak=bestStreak=0;qualityAt=0;avgFrame=.016;reloadAt=0;damageUntil=0;hitUntil=0;yaw=0;pitch=0;recoil=0;
 ended=false;paused=false;running=true;trackingReady=true;
 world.visible=mode==='demo';
 arShadowFloor.visible=mode!=='demo';
 scene.background=mode==='demo'?new T.Color(0x111722):null;
 scene.fog=mode==='demo'?new T.FogExp2(0x141b24,.032):null;
 if(mode!=='xr'){
  view.position.set(0,mode==='demo'?1.45:1.5,0);view.rotation.set(0,0,0);
  arenaOrigin.set(0,0,0);arenaFloor=0;arenaHeading=0;arenaDistance=mode==='demo'?5.5:4.8;
  if(mode==='camera'&&orientation){orientationBase=headingCalibration(orientation);view.quaternion.copy(alignedQuaternion(orientationBase,orientation))}
  else orientationBase=null;
  resize();
 }
 arShadowFloor.position.set(arenaOrigin.x,arenaFloor+.005,arenaOrigin.z);
 if(keyLight){keyLight.position.set(arenaOrigin.x-5,arenaFloor+11,arenaOrigin.z+6);keyLight.target.position.set(arenaOrigin.x,arenaFloor,arenaOrigin.z);keyLight.target.updateMatrixWorld()}
 if(mode!=='demo'&&!canvasFallback){renderer.setClearColor(0x000000,0);if(lightningLight)lightningLight.intensity=0}
 view.updateMatrixWorld(true);
 app.classList.toggle('motion-active',mode==='camera');
 app.classList.toggle('motion-drag-fallback',mode==='camera'&&cameraTouchFallback);
 if(mode==='camera'&&cameraTouchFallback)toast('Live camera active · drag to aim & hold Draw to shoot');
 dom.home.hidden=true;dom.hud.hidden=false;dom.trackingNotice.hidden=true;dom.targetCue.hidden=true;dom.attackNotice.hidden=true;dom.bossBar.hidden=true;
 dom.reloadProgress.style.width='0%';dom.hitmark.hidden=true;dom.impactText.hidden=true;dom.aimZone.hidden=true;dom.danger.style.opacity='0';
 dom.modeTag.textContent=mode==='xr'?'WORLD AR':mode==='camera'?'CAMERA AIM':'TRAINING'+(canvasFallback?' · LITE':'');
 dom.recenterBtn.hidden=mode==='xr';
 dom.fpsLockBtn.hidden=!(mode==='demo'&&isDesktopFine()&&dom.lookArea.requestPointerLock);
 dom.fpsLockBtn.classList.remove('active');
 dom.hint.textContent=isCompactTouch()?(mode==='demo'?'Drag to aim · Hold DRAW to shoot':'Turn phone to aim · Hold DRAW to shoot'):(mode==='demo'?'Click FPS AIM or drag to look · Right-Click / Space to draw':(mode==='camera'&&cameraTouchFallback?'Drag screen to aim · Right-Click, Space or Draw to shoot':'Pull string · turn phone or slide sideways · release'));
 closeModal(false);
 if(mode==='demo')sfx.startAmbience();else sfx.stopAmbience();
 spawnWave();
}

function stopCamera(){if(stream){const previous=stream;stream=null;previous.getTracks().forEach(t=>t.stop())}dom.camera.srcObject=null;dom.camera.hidden=true;app.classList.remove('motion-active','motion-drag-fallback')}

function home(){
 stopHeldFire();sfx.stopAmbience();keysHeld.clear();runGeneration++;
 if(document.pointerLockElement)document.exitPointerLock?.();
 if(xrSession){xrSession.end().catch(()=>onXREnd());return}
 running=false;paused=false;ended=false;activeBoons=null;boonOpenAt=0;if(dom.boonModal)dom.boonModal.hidden=true;saveBest();clearRobots();stopCamera();
 dom.home.hidden=false;dom.hud.hidden=true;closeModal(false);renderer?.clear();
}

function endGame(){
 stopHeldFire();sfx.stopAmbience();keysHeld.clear();ended=true;paused=true;activeBoons=null;boonOpenAt=0;if(dom.boonModal)dom.boonModal.hidden=true;saveBest();
 if(document.pointerLockElement)document.exitPointerLock?.();
 if(mode==='camera')stopCamera();
 openModal('gameover','HUNT ENDED','<p>Your health is depleted. Ready for another run?</p><div class="stat-grid"><div class="stat"><small>Final score</small><strong>'+run.score+'</strong></div><div class="stat"><small>Wave</small><strong>'+run.wave+'</strong></div><div class="stat"><small>Rakshas defeated</small><strong>'+run.kills+'</strong></div><div class="stat"><small>Accuracy</small><strong>'+accuracy(run)+'%</strong></div><div class="stat"><small>Best streak</small><strong>'+bestStreak+'</strong></div><div class="stat"><small>Personal best</small><strong>'+best+'</strong></div></div>',[['Play again',restartGame],['Main menu',home]],false);
}

function openModal(type,title,body,actions,canClose=true){
 stopHeldFire();if(document.pointerLockElement)document.exitPointerLock?.();
 modalType=type;dom.modalTitle.textContent=title;dom.modalBody.innerHTML=body;dom.modalActions.replaceChildren();dom.closeModal.hidden=!canClose;
 actions.forEach(([label,fn],i)=>{const b=document.createElement('button');b.className='action'+(i?' secondary':'');b.textContent=label;b.addEventListener('click',fn);dom.modalActions.appendChild(b)});
 dom.modal.hidden=false;
}

function closeModal(resume=true){
 dom.modal.hidden=true;modalType='';dom.closeModal.hidden=false;
 if(resume&&running&&!ended){paused=false;last=0;unlockSound()}
}

function pause(){
 if(!running||ended||paused)return;
 stopHeldFire();sfx.stopAmbience();keysHeld.clear();paused=true;
 openModal('pause','Paused','<p>Take a break. Your current wave is waiting.</p>',[['Resume',resumeGame],['Settings',()=>showSettings(true)],['Restart run',restartGame],['Main menu',home]]);
}

function showSettings(inGame=false){
 openModal('settings','Settings',
  '<div class="setting"><label for="soundToggle">Game sound &amp; ambience</label><input type="checkbox" id="soundToggle" '+(settings.sound?'checked':'')+'></div>'+
  '<div class="setting"><label for="vibeToggle">Haptic vibration</label><input type="checkbox" id="vibeToggle" '+(settings.vibration?'checked':'')+'></div>'+
  '<div class="setting"><label for="autoReloadToggle">Auto refill quiver</label><input type="checkbox" id="autoReloadToggle" '+(settings.autoReload?'checked':'')+'></div>'+
  '<div class="setting"><label for="gfxSelect">Graphics quality</label><select id="gfxSelect"><option value="auto"'+(settings.graphics==='auto'?' selected':'')+'>Auto</option><option value="high"'+(settings.graphics==='high'?' selected':'')+'>High (HDR Bloom + Soft Shadows)</option><option value="performance"'+(settings.graphics==='performance'?' selected':'')+'>Performance</option></select></div>'+
  '<div class="setting"><label for="sensRange">Aim sensitivity (<span id="sensVal">'+settings.sensitivity.toFixed(1)+'x</span>)</label><input type="range" id="sensRange" min="0.5" max="2.0" step="0.1" value="'+settings.sensitivity+'"></div>'+
  '<p>Camera processing is local. Only rendered virtual rakshas are valid game targets.</p>',
  [['Done',()=>{if(inGame){closeModal(false);paused=false;pause()}else closeModal()}]]);

 for(const [id,key] of [['soundToggle','sound'],['vibeToggle','vibration'],['autoReloadToggle','autoReload']]){
  $(id).addEventListener('change',e=>{
   settings[key]=e.target.checked;
   if(key==='sound')sfx.setEnabled(settings.sound);
   persistSettings();
  });
 }
 $('gfxSelect').addEventListener('change',e=>{settings.graphics=e.target.value;applyGraphicsSettings();persistSettings()});
 $('sensRange').addEventListener('input',e=>{
  settings.sensitivity=Number(e.target.value)||1;
  $('sensVal').textContent=settings.sensitivity.toFixed(1)+'x';
  persistSettings();
 });
}

function how(){
 openModal('help','How to play','<ol class="steps"><li><strong>Spatial AR / Motion Camera:</strong> Point at a clear floor to place the arena, then physically turn your phone to track the rakshas.</li><li><strong>Desktop FPS Aim (Recommended):</strong> Click <strong>FPS AIM</strong> in Training mode to aim freely with your mouse and <strong>hold Left-Click to draw &amp; release to shoot</strong> (Esc exits FPS Aim).</li><li><strong>Touch &amp; Classic Controls:</strong> Grab the glowing <strong>STRING</strong> grip, pull down, slide left/right to steer, and release — or hold <strong>DRAW</strong>, <strong>Right-Click</strong>, or <strong>Spacebar</strong>.</li><li><strong>Divya Astras (Keys 1–5 / Scroll / Tap):</strong> Channel Tapasya energy to invoke <strong>Agni Astra</strong> (fire blast + burn), <strong>Vayu Astra</strong> (piercing gale + knockback + shatters enemy bolts), <strong>Indra Vajra</strong> (chain lightning + stun), and <strong>Brahmastra</strong> (supreme solar nova)!</li><li><strong>Weak Points &amp; Parrying:</strong> Headshots deal critical damage and restore Tapasya; shoot incoming orange bolts mid-air for a <strong>+50 PARRY</strong> bonus!</li></ol><p>Stay aware of your surroundings in AR; only virtual rakshas are targets.</p>',[['Got it',()=>closeModal()]]);
}

dom.startXR.onclick=startSpatial;dom.startCamera.onclick=()=>start('camera');dom.startDemo.onclick=()=>start('demo');
dom.fpsLockBtn.onclick=()=>{
 if(!running||paused||ended||mode!=='demo')return;
 if(isPointerLocked())document.exitPointerLock?.();
 else dom.lookArea.requestPointerLock?.();
};
document.addEventListener('pointerlockchange',()=>{
 const locked=isPointerLocked();
 dom.fpsLockBtn.classList.toggle('active',locked);
 dom.fpsLockBtn.textContent=locked?'FPS ON (ESC)':'FPS AIM';
 dom.hint.textContent=locked?'Move mouse to aim · Hold Left-Click to draw & shoot · Esc to exit':'Click FPS AIM or drag to look · Right-Click / Space to draw';
 if(locked)dom.quickGuide.hidden=true;
});

for(const control of [dom.fire,dom.drawZone,dom.drawHandle]){
 const kind=control===dom.drawHandle?'string':'pad';
 control.addEventListener('pointerdown',e=>{
  if(control===dom.drawZone&&e.target?.closest?.('button'))return;
  if(e.button!==0&&e.pointerType!=='touch')return;e.preventDefault();lastPointerAt=performance.now();
  if(startDraw(e.pointerId,e.clientX,e.clientY,kind,'pointer')){try{control.setPointerCapture(e.pointerId)}catch{}}
 },{passive:false});
 control.addEventListener('touchstart',e=>{
  e.preventDefault();
  const t=e.changedTouches[0];if(!t)return;
  if(heldFire){if(drawSource==='pointer'&&activeTouchId===null)activeTouchId=t.identifier;return}
  lastPointerAt=performance.now();if(startDraw(t.identifier,t.clientX,t.clientY,kind,'touch'))activeTouchId=t.identifier;
 },{passive:false});
}

window.addEventListener('pointermove',e=>{
 if(isPointerLocked()&&manualAimAllowed(mode)&&running&&!paused&&!ended){
  const radPerPx=.0022*settings.sensitivity*(heldFire?.76:1);
  yaw-=e.movementX*radPerPx;
  pitch=Math.max(-1.05,Math.min(1.05,pitch-e.movementY*radPerPx));
  return;
 }
 if(rightDrag&&manualAimAllowed(mode)&&running&&!paused&&!ended){
  const delta=turnDelta(e.clientX-rightDrag.x,e.clientY-rightDrag.y,window.innerWidth,window.innerHeight,view.fov);
  yaw+=delta.yaw*settings.sensitivity;
  pitch=Math.max(-1.05,Math.min(1.05,pitch+delta.pitch*settings.sensitivity));
  rightDrag.x=e.clientX;rightDrag.y=e.clientY;
 }
 if(drawSource==='pointer'&&e.pointerId===heldPointer){e.preventDefault();moveDraw(e.clientX,e.clientY)}
},{passive:false});

window.addEventListener('pointerup',e=>{
 if(drawSource==='pointer'&&e.pointerId===heldPointer){moveDraw(e.clientX,e.clientY);releaseDraw()}
 if(e.button===2){rightDrag=null;if(wantDraw?.source==='mouse-right')wantDraw=null;if(drawSource==='mouse-right')releaseDraw()}
 if(e.button===0){if(wantDraw?.source==='fps-left')wantDraw=null;if(drawSource==='fps-left')releaseDraw()}
});
window.addEventListener('pointercancel',e=>{if(drawSource==='pointer'&&e.pointerId===heldPointer){if(activeTouchId!==null){drawSource='touch';heldPointer=activeTouchId}else stopHeldFire()}});
window.addEventListener('touchmove',e=>{
 if(!heldFire)return;
 if(drawSource==='touch'||drawSource==='pointer'){const t=[...e.changedTouches].find(t=>t.identifier===activeTouchId);if(t){e.preventDefault();moveDraw(t.clientX,t.clientY)}}
},{passive:false});
window.addEventListener('touchend',e=>{if(drawSource==='touch'||drawSource==='pointer'){const t=[...e.changedTouches].find(t=>t.identifier===activeTouchId);if(t){moveDraw(t.clientX,t.clientY);releaseDraw()}}});
window.addEventListener('touchcancel',e=>{if([...e.changedTouches].some(t=>t.identifier===activeTouchId))stopHeldFire()});

dom.fire.onclick=e=>{if(e.detail===0&&!heldFire&&running&&!paused&&!ended)toast('Hold the draw button, Right-Click, or Space, then release')};
dom.cancelDraw.onclick=()=>{stopHeldFire();visualDraw=0;toast('Draw cancelled')};
dom.recenterBtn.onclick=()=>{
 if(mode==='camera'&&!cameraTouchFallback&&orientation){orientationBase=headingCalibration(orientation);view.quaternion.copy(alignedQuaternion(orientationBase,orientation));lastAim=null;toast('View recentered')}
 else{yaw=0;pitch=0;lastAim=null;toast('View recentered')}
};
dom.reload.onclick=reload;dom.pauseBtn.onclick=pause;dom.closeModal.onclick=()=>{if(running&&!ended)resumeGame();else closeModal()};$('homeSettings').onclick=()=>showSettings();$('howTo').onclick=how;

dom.lookArea.addEventListener('contextmenu',e=>{if(running&&manualAimAllowed(mode))e.preventDefault()});
dom.lookArea.addEventListener('pointerdown',e=>{
 const canManual=manualAimAllowed(mode)||(mode==='camera'&&cameraTouchFallback);
 if(!canManual||paused||ended||!running)return;
 if(isPointerLocked()&&e.button===0){e.preventDefault();startDraw(null,0,0,'pad','fps-left');return}
 if(e.button===2){e.preventDefault();rightDrag={x:e.clientX,y:e.clientY};startDraw(null,e.clientX,e.clientY,'pad','mouse-right');return}
 if(e.button!==0&&e.pointerType!=='touch')return;
 drag={x:e.clientX,y:e.clientY,id:e.pointerId};
 try{dom.lookArea.setPointerCapture(e.pointerId)}catch{}
});
dom.lookArea.addEventListener('pointermove',e=>{
 const canManual=manualAimAllowed(mode)||(mode==='camera'&&cameraTouchFallback);
 if(isPointerLocked()||!canManual||!drag||e.pointerId!==drag.id)return;
 const delta=turnDelta(e.clientX-drag.x,e.clientY-drag.y,window.innerWidth,window.innerHeight,view.fov);
 yaw+=delta.yaw*settings.sensitivity;
 pitch=Math.max(-1.05,Math.min(1.05,pitch+delta.pitch*settings.sensitivity));
 drag.x=e.clientX;drag.y=e.clientY;
});
for(const type of ['pointerup','pointercancel','lostpointercapture'])dom.lookArea.addEventListener(type,()=>drag=null);

window.addEventListener('keydown',e=>{
 if(!running||ended)return;
 if(e.code==='Escape'){if(isPointerLocked()||activeBoons)return;if(paused&&!dom.closeModal.hidden)resumeGame();else if(!paused)pause();return}
 if(activeBoons){
  if(e.code==='Digit1'){e.preventDefault();chooseBoon(0);return}
  if(e.code==='Digit2'){e.preventDefault();chooseBoon(1);return}
  if(e.code==='Digit3'){e.preventDefault();chooseBoon(2);return}
  return;
 }
 if(paused||e.target?.matches?.('input,textarea,select'))return;
 if((e.code==='Space'&&(!e.target?.closest?.('button')||e.target===dom.fire))||(e.code==='Enter'&&e.target===dom.fire)){
  e.preventDefault();if(!e.repeat)startDraw(null,0,0,'pad','keyboard');
 }
 if(e.code==='KeyR')reload();
 if((e.code==='ShiftLeft'||e.code==='ShiftRight')&&!e.repeat)setDhyana(true);
 if(e.code==='KeyF'&&!e.repeat)setDhyana(!dhyanaActive);
 if(e.code==='Digit1')selectAstra('steel');
 if(e.code==='Digit2')selectAstra('agni');
 if(e.code==='Digit3')selectAstra('vayu');
 if(e.code==='Digit4')selectAstra('vajra');
 if(e.code==='Digit5')selectAstra('brahma');
 if(e.code==='KeyQ')cycleAstra(-1);
 if(e.code==='KeyE')cycleAstra(1);
 if(manualAimAllowed(mode)&&['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','KeyW','KeyA','KeyS','KeyD'].includes(e.code)){
  keysHeld.add(e.code);
 }
});
window.addEventListener('keyup',e=>{
 keysHeld.delete(e.code);
 if(e.code==='ShiftLeft'||e.code==='ShiftRight')setDhyana(false);
 if(e.code==='Space'||e.code==='Enter'){if(wantDraw?.source==='keyboard')wantDraw=null;if(heldPointer===null&&heldFire){e.preventDefault();releaseDraw()}}
});

window.addEventListener('blur',()=>{stopHeldFire();keysHeld.clear()});
document.addEventListener('visibilitychange',()=>{
 if(document.hidden){
  stopHeldFire();sfx.stopAmbience();keysHeld.clear();
  if(!xrSession&&running&&!ended&&!paused)pause();
  if(mode==='camera'&&stream){streamInterrupted=true;setTrackingReady(false);stopCamera()}
 }
});
window.addEventListener('pagehide',()=>{
 runGeneration++;stopHeldFire();sfx.stopAmbience();keysHeld.clear();
 if(running&&!ended&&!paused)pause();stopCamera();if(xrSession)xrSession.end().catch(()=>{});
});
dom.camera.addEventListener('resize',resize);

if(dom.astraBar){
 dom.astraBar.addEventListener('click',e=>{
  const btn=e.target.closest?.('.astra-btn');
  if(!btn||!running||paused||ended)return;
  e.stopPropagation();
  selectAstra(btn.dataset.astra);
 });
}
window.addEventListener('wheel',e=>{
 if(!running||paused||ended||!manualAimAllowed(mode))return;
 if(Math.abs(e.deltaY)<4)return;
 cycleAstra(e.deltaY>0?1:-1);
},{passive:true});

if(dom.dhyanaBtn){
 dom.dhyanaBtn.addEventListener('click',e=>{
  e.stopPropagation();
  setDhyana(!dhyanaActive);
 });
}
if(dom.skipBoon)dom.skipBoon.addEventListener('click',skipBoon);
