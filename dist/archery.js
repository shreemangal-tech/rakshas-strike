import * as T from './vendor/three.module.js';
import {createVolumetricFireMaterial} from './shaders.js?v=17';
export const DRAW_SECONDS=.60;
export const ARROW_LENGTH=.82;
export const arrowPower=seconds=>Math.max(.20,Math.min(1,.20+Math.max(0,seconds)/DRAW_SECONDS*.80));
export const arrowDamage=power=>power>=.94?3:power>=.58?2:1;
export const ZONE_LABELS={head:'CRITICAL HEAD HIT',body:'BODY HIT',arm:'ARM HIT',leg:'LEG HIT'};
export function zoneDamage(power,zone){const base=arrowDamage(power);return zone==='head'?base+2:base}
export function dragFraction(dx,dy,range){return Math.max(0,Math.min(1,(Math.hypot(dx,dy)-8)/Math.max(32,range)))}
export const bowNock=draw=>new T.Vector3(.105-.06*draw,.062,.10+draw*.56);
export const flexPoint=(p,power)=>{const bend=Math.pow(Math.min(1,Math.abs(p.y)/.65),1.7)*power;return new T.Vector3(p.x,p.y*(1-.07*bend),p.z+.11*bend)};

export const arrowSpeed=power=>12+power*22;
export const MONSTER_HEIGHT=1.98; // identical world height in every wave

// Procedural PBR canvas textures (safely skipped in headless Node test runs).
const texCache=new Map();
function makeProceduralTex(kind){
 if(typeof document==='undefined')return null;
 if(texCache.has(kind))return texCache.get(kind);
 const c=document.createElement('canvas');c.width=c.height=256;
 const ctx=c.getContext('2d');
 if(!ctx)return null;
 if(kind==='wood'){
  ctx.fillStyle='#5c341a';ctx.fillRect(0,0,256,256);
  for(let y=0;y<256;y+=2){
   const shade=Math.sin(y*.19)*12+Math.sin(y*.05)*18;
   ctx.fillStyle=`rgb(${Math.max(30,Math.min(140,94+shade))},${Math.max(18,Math.min(90,54+shade*.6))},${Math.max(10,Math.min(50,26+shade*.3))})`;
   ctx.fillRect(0,y,256,2);
  }
  ctx.strokeStyle='rgba(24,11,4,0.24)';
  for(let i=0;i<36;i++){ctx.beginPath();const x=(i*19)%256;ctx.moveTo(x,0);ctx.bezierCurveTo(x+10,85,x-10,170,x+4,256);ctx.stroke()}
 }else if(kind==='leather'){
  ctx.fillStyle='#2e1d15';ctx.fillRect(0,0,256,256);
  for(let i=0;i<900;i++){const x=(i*73)%256,y=(i*41)%256,v=26+(i%26);ctx.fillStyle=`rgb(${v+16},${v+4},${v-6})`;ctx.fillRect(x,y,3,3)}
  ctx.strokeStyle='rgba(175,126,82,0.25)';ctx.lineWidth=2;
  for(let y=16;y<256;y+=32){ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(256,y);ctx.stroke()}
 }else if(kind==='metal'){
  const g=ctx.createLinearGradient(0,0,256,256);
  g.addColorStop(0,'#c69b5a');g.addColorStop(.5,'#8b6333');g.addColorStop(1,'#d8ae6e');
  ctx.fillStyle=g;ctx.fillRect(0,0,256,256);
  for(let i=0;i<420;i++){const x=(i*67)%256,y=(i*53)%256;ctx.fillStyle=i%2?'rgba(255,235,190,0.14)':'rgba(25,14,6,0.16)';ctx.beginPath();ctx.arc(x,y,2+(i%5),0,Math.PI*2);ctx.fill()}
 }
 const t=new T.CanvasTexture(c);t.wrapS=t.wrapT=T.RepeatWrapping;t.colorSpace=T.SRGBColorSpace;
 texCache.set(kind,t);return t;
}

const caches=new Map();
const mat=(color,roughness=.8,metalness=0,emissive=0,texKind=null)=>{
 const key=[color,roughness,metalness,emissive,texKind||''].join();
 if(!caches.has(key)){
  const map=texKind?makeProceduralTex(texKind):null;
  caches.set(key,new T.MeshStandardMaterial({
   color,roughness,metalness,emissive,
   emissiveIntensity:emissive?2.4:0,
   map:map||null,
   bumpMap:map||null,
   bumpScale:map?.014:0,
   envMapIntensity:metalness>.3?1.5:0.85
  }));
 }
 return caches.get(key);
};
const geom=new Map();
function mesh(parent,type,args,material,x=0,y=0,z=0,sx=1,sy=1,sz=1,rx=0,ry=0,rz=0){const key=type+args.join(',');if(!geom.has(key))geom.set(key,new T[type](...args));const obj=new T.Mesh(geom.get(key),material);obj.position.set(x,y,z);obj.scale.set(sx,sy,sz);obj.rotation.set(rx,ry,rz);parent.add(obj);return obj}
function group(p,x=0,y=0,z=0){const g=new T.Group();g.position.set(x,y,z);p.add(g);return g}
function ell(p,m,x,y,z,sx,sy,sz){return mesh(p,'SphereGeometry',[1,14,10],m,x,y,z,sx,sy,sz)}
function rock(p,m,x,y,z,sx,sy,sz){return mesh(p,'DodecahedronGeometry',[1,0],m,x,y,z,sx,sy,sz)}
function tapered(p,m,a,b,r1,r2){const va=new T.Vector3(...a),vb=new T.Vector3(...b),d=vb.clone().sub(va);const o=mesh(p,'CylinderGeometry',[r2,r1,1,9],m,...va.clone().add(vb).multiplyScalar(.5).toArray(),1,d.length(),1);o.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),d.normalize());return o}
const bone=mat(0xc5aa80,.56), bronze=mat(0x88643a,.42,.65,0,'metal'), charcoal=mat(0x242225), leather=mat(0x3b211a,.84,0,0,'leather'), cloth=mat(0x742a27,.95);

// Build a tapered recurve limb geometry along a curve (thick at riser, sleek at horn nock).
function makeTaperedTube(curve,segments,rStart,rEnd,radialSegs=12){
 const g=new T.TubeGeometry(curve,segments,1,radialSegs,false);
 const pos=g.attributes.position,frames=curve.computeFrenetFrames(segments,false);
 const pt=new T.Vector3(),nrm=new T.Vector3();
 for(let i=0;i<=segments;i++){
  const t=i/segments;
  const radius=rStart*(1-t)+rEnd*t;
  const flatScale=0.68+0.32*(1-t); // Flatten slightly like a real laminated recurve bow limb
  curve.getPointAt(t,pt);
  for(let j=0;j<=radialSegs;j++){
   const idx=i*(radialSegs+1)+j;
   nrm.fromBufferAttribute(pos,idx).sub(pt);
   nrm.x*=radius*flatScale;
   nrm.y*=radius;
   nrm.z*=radius;
   pos.setXYZ(idx,pt.x+nrm.x,pt.y+nrm.y,pt.z+nrm.z);
  }
 }
 g.computeVertexNormals();
 return g;
}

// Each archetype has different armor, eyes and ornamentation, not a different size.
export function buildRakshas(scene,kind){
 const g=group(scene),body=group(g,0,.08,0),skin=mat(kind==='scout'?0x59664c:kind==='guard'?0x59596b:kind==='boss'?0x4b343d:0x62503e),skinDark=mat(kind==='scout'?0x303c2f:kind==='guard'?0x333342:0x382820),glow=mat(kind==='scout'?0xb6f16a:kind==='guard'?0xb7a0ff:0xff823d,.3,0,kind==='scout'?0x629521:kind==='guard'?0x793dcc:0xff4200);
 ell(body,skin,0,.24,0,.36,.40,.22);ell(body,skinDark,0,-.04,.02,.26,.30,.19);
 for(const side of [-1,1]){
  ell(body,skin,side*.18,.32,.15,.20,.16,.14);
  for(let i=0;i<3;i++)ell(body,skinDark,side*.13,.16-i*.11,.19,.115,.045,.045);
  rock(body,bronze,side*.31,.39,.03,.21,.15,.21);
 }
 ell(body,leather,0,-.16,0,.27,.12,.21);rock(body,bronze,0,-.16,.23,.10,.085,.035);
 for(let i=0;i<5;i++){const a=(i-2)*.37;rock(body,cloth,Math.sin(a)*.22,-.29,Math.cos(a)*.17,.10,.19,.035)}
 const neck=group(body,0,.52,0);ell(neck,skinDark,0,.02,0,.16,.13,.15);
 ell(neck,skin,0,.18,0,.235,.24,.19);ell(neck,skinDark,0,.07,.12,.18,.10,.13);
 ell(neck,charcoal,0,.06,.227,.153,.045,.03);
 for(const side of [-1,1]){
  rock(neck,skinDark,side*.16,.17,.126,.085,.105,.10);
  const eye=ell(neck,glow,side*.085,.20,.173,.052,.026,.025);eye.rotation.z=side*.16;
  rock(neck,skin,side*.075,.245,.15,.095,.05,.07);
  tapered(neck,bone,[side*.11,.04,.225],[side*.13,.14,.24],.038,.006);
  tapered(neck,bone,[side*.17,.31,-.025],[side*.27,.41,-.055],.079,.053);
  tapered(neck,bone,[side*.27,.41,-.055],[side*.30,.53,-.105],.053,.024);
  tapered(neck,bone,[side*.30,.53,-.105],[side*.25,.59,-.14],.024,.004);
  if(kind==='boss'||kind==='guard')rock(body,bronze,side*.37,.42,.02,.15,.15,.22);
 }
 rock(neck,skinDark,0,.16,.20,.046,.069,.064);
 if(kind==='boss')rock(neck,glow,0,.34,.16,.035,.062,.025);
 const arms=[],legs=[];
 for(const s of [-1,1]){
  const arm=group(body,s*.39,.36,0);arm.rotation.z=s*.19;ell(arm,skin,0,-.12,0,.13,.21,.14);
  const fore=group(arm,0,-.30,.018);ell(fore,skinDark,0,-.11,0,.113,.17,.12);ell(fore,bronze,0,-.12,.015,.13,.09,.13);
  ell(fore,skin,0,-.25,.035,.125,.105,.11);
  for(let i=0;i<3;i++)tapered(fore,bone,[(i-1)*.06,-.30,.09],[(i-1)*.068,-.39,.105],.024,.005);
  arms.push({arm,fore});
  const leg=group(g,s*.16,-.13,0);ell(leg,skin,0,-.15,0,.14,.23,.15);ell(leg,skinDark,0,-.41,0,.115,.20,.12);ell(leg,bronze,0,-.36,.052,.113,.095,.105);ell(leg,skinDark,0,-.55,.07,.14,.065,.20);legs.push(leg);
 }
 const hitMeshes=[];g.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true;hitMeshes.push(o)}});
 for(const m of hitMeshes){let n=m,zone='body',part='torso';while(n&&n!==g){if(n===neck){zone='head';part='head';break}const armIndex=arms.findIndex(a=>a.arm===n||a.fore===n);if(armIndex>=0){zone='arm';part=(armIndex===0?'left':'right')+(arms[armIndex].fore===n?'Fore':'Upper');break}const legIndex=legs.indexOf(n);if(legIndex>=0){zone='leg';part=(legIndex===0?'left':'right')+'Thigh';break}n=n.parent}m.userData.zone=zone;m.userData.part=part}
 return {g,body,arms,legs,neck,hitMeshes};
}

const wood=mat(0x7c4824,.52,.08,0,'wood'),darkWood=mat(0x261c16,.68,.10,0,'wood'),gold=mat(0xd4a459,.28,.86,0,'metal'),fletch=mat(0xa02b1d,.80),steel=mat(0xd2d6d0,.22,.92);

let _flameTex=null,_chakraTex=null;

export function makeFlameTexture(){
 if(_flameTex||typeof document==='undefined')return _flameTex;
 const c=document.createElement('canvas');c.width=128;c.height=192;
 const ctx=c.getContext('2d');
 ctx.clearRect(0,0,128,192);
 // Outer crimson-orange flame silhouette
 const g1=ctx.createRadialGradient(64,132,6,64,112,62);
 g1.addColorStop(0,'rgba(255,255,235,1)');
 g1.addColorStop(.26,'rgba(255,214,72,.96)');
 g1.addColorStop(.55,'rgba(255,96,18,.78)');
 g1.addColorStop(.82,'rgba(195,28,6,.30)');
 g1.addColorStop(1,'rgba(120,0,0,0)');
 ctx.fillStyle=g1;
 ctx.beginPath();
 ctx.moveTo(64,10);
 ctx.bezierCurveTo(108,58,122,126,92,168);
 ctx.bezierCurveTo(78,186,50,186,36,168);
 ctx.bezierCurveTo(6,126,20,58,64,10);
 ctx.fill();
 // Inner licking white-gold tongue
 const g2=ctx.createRadialGradient(64,140,3,64,122,34);
 g2.addColorStop(0,'rgba(255,255,255,1)');
 g2.addColorStop(.45,'rgba(255,232,120,.88)');
 g2.addColorStop(1,'rgba(255,120,20,0)');
 ctx.fillStyle=g2;
 ctx.beginPath();
 ctx.moveTo(64,42);
 ctx.bezierCurveTo(92,84,96,138,76,164);
 ctx.bezierCurveTo(68,174,60,174,52,164);
 ctx.bezierCurveTo(32,138,36,84,64,42);
 ctx.fill();
 _flameTex=new T.CanvasTexture(c);
 _flameTex.colorSpace=T.SRGBColorSpace;
 return _flameTex;
}

export function makeChakraTexture(){
 if(_chakraTex||typeof document==='undefined')return _chakraTex;
 const c=document.createElement('canvas');c.width=c.height=256;
 const ctx=c.getContext('2d');
 ctx.clearRect(0,0,256,256);
 const g=ctx.createRadialGradient(128,128,10,128,128,122);
 g.addColorStop(0,'rgba(255,255,230,1)');
 g.addColorStop(.3,'rgba(255,222,102,.85)');
 g.addColorStop(.72,'rgba(255,162,36,.42)');
 g.addColorStop(1,'rgba(255,120,10,0)');
 ctx.fillStyle=g;ctx.fillRect(0,0,256,256);
 ctx.strokeStyle='rgba(255,248,196,.95)';
 ctx.lineWidth=4;
 ctx.beginPath();ctx.arc(128,128,96,0,Math.PI*2);ctx.stroke();
 ctx.lineWidth=2.5;
 ctx.beginPath();ctx.arc(128,128,62,0,Math.PI*2);ctx.stroke();
 for(let i=0;i<12;i++){
  const a=i*Math.PI/6;
  ctx.beginPath();
  ctx.moveTo(128+Math.cos(a)*32,128+Math.sin(a)*32);
  ctx.lineTo(128+Math.cos(a)*114,128+Math.sin(a)*114);
  ctx.stroke();
 }
 _chakraTex=new T.CanvasTexture(c);
 _chakraTex.colorSpace=T.SRGBColorSpace;
 return _chakraTex;
}

let _wakeTex=null;
function makeWakeTexture(){
 if(_wakeTex)return _wakeTex;
 if(typeof document==='undefined')return null;
 const c=document.createElement('canvas');c.width=64;c.height=256;
 const ctx=c.getContext('2d');
 if(!ctx)return null;
 const vg=ctx.createLinearGradient(0,0,0,256);
 vg.addColorStop(0,'rgba(255,255,255,0.95)');
 vg.addColorStop(0.18,'rgba(255,255,255,0.72)');
 vg.addColorStop(0.55,'rgba(255,255,255,0.28)');
 vg.addColorStop(1,'rgba(255,255,255,0.0)');
 ctx.fillStyle=vg;
 ctx.fillRect(0,0,64,256);
 ctx.globalCompositeOperation='destination-in';
 const hg=ctx.createLinearGradient(0,0,64,0);
 hg.addColorStop(0,'rgba(255,255,255,0)');
 hg.addColorStop(0.32,'rgba(255,255,255,0.85)');
 hg.addColorStop(0.5,'rgba(255,255,255,1)');
 hg.addColorStop(0.68,'rgba(255,255,255,0.85)');
 hg.addColorStop(1,'rgba(255,255,255,0)');
 ctx.fillStyle=hg;
 ctx.fillRect(0,0,64,256);
 _wakeTex=new T.CanvasTexture(c);
 _wakeTex.colorSpace=T.SRGBColorSpace;
 return _wakeTex;
}

// V24: Crossed-fin volumetric aerodynamic slipstream trail oriented along local -Z forward (+Z wake).
// Two orthogonal planes guarantee full visibility even when shooting straight away from the camera.
export function buildArrowTrail(color=0xffd27a,isElem=false,power=1){
 const g=new T.Group();
 const wakeTex=makeWakeTexture();
 const coreMat=new T.MeshBasicMaterial({
  color:isElem?0xffffff:color,
  transparent:true,
  opacity:isElem?.92:(.55+power*.32),
  depthWrite:false,
  blending:T.AdditiveBlending
 });
 const finMat=new T.MeshBasicMaterial({
  color,
  map:wakeTex||null,
  transparent:true,
  opacity:isElem?.82:(.46+power*.30),
  side:T.DoubleSide,
  depthWrite:false,
  blending:T.AdditiveBlending
 });
 const ringMat=new T.MeshBasicMaterial({
  color:isElem?color:0xfff0c4,
  transparent:true,
  opacity:isElem?.80:(.42+power*.28),
  side:T.DoubleSide,
  depthWrite:false,
  blending:T.AdditiveBlending
 });
 // Inner tapered streak along +Z (0 to +1)
 const core=mesh(g,'CylinderGeometry',[isElem?.011:.006,isElem?.028:.014,1,6],coreMat,0,0,.5,1,1,1,Math.PI/2,0,0);
 // Crossed aerodynamic slipstream ribbons (PlaneGeometry Y maps to +Z wake)
 const finW=isElem?.15:(.075+power*.045);
 const finA=mesh(g,'PlaneGeometry',[finW,1],finMat,0,0,.5,1,1,1,-Math.PI/2,0,0);
 const finB=mesh(g,'PlaneGeometry',[finW,1],finMat,0,0,.5,1,1,1,-Math.PI/2,Math.PI/2,0);
 // Crisp tail slipstream ring right behind fletching
 const ring=mesh(g,'TorusGeometry',[isElem?.048:.030,isElem?.0065:.0042,6,18],ringMat,0,0,.08);
 return {group:g,core,fins:[finA,finB],ring,mats:[coreMat,finMat,ringMat]};
}

// V24: Unmistakable forged 3D enemy projectiles matched to each Rakshas archetype.
// Local -Z is forward nose tip; +Z is trailing shaft/wake so quaternion.setFromUnitVectors(FORWARD, dir) aligns cleanly.
export function buildEnemyProjectile(kind='warrior'){
 const isScout=kind==='scout',isGuard=kind==='guard',isBoss=kind==='boss';
 const coreColor=isScout?0x68ff38:isGuard?0xb078ff:isBoss?0xff3410:0xff741c;
 const ringColor=isScout?0xc8ff88:isGuard?0xe2c4ff:isBoss?0xffd654:0xffc864;
 const g=new T.Group();
 const spinGroup=new T.Group();
 g.add(spinGroup);

 const wakeTex=makeWakeTexture();
 const shaftMat=new T.MeshStandardMaterial({
  color:isScout?0x3a2316:0x1b1518,
  roughness:.62,metalness:isScout?.15:.72,
  emissive:coreColor,emissiveIntensity:.22
 });
 const metalMat=new T.MeshStandardMaterial({
  color:isBoss?0x382018:0x4a4652,
  roughness:.30,metalness:.88,
  emissive:coreColor,emissiveIntensity:.55
 });
 const glowMat=new T.MeshBasicMaterial({color:coreColor,transparent:true,opacity:.98});
 const trimMat=new T.MeshBasicMaterial({color:ringColor,transparent:true,opacity:.92,side:T.DoubleSide});
 const wakeMat=new T.MeshBasicMaterial({
  color:coreColor,map:wakeTex||null,transparent:true,opacity:.78,
  side:T.DoubleSide,depthWrite:false,blending:T.AdditiveBlending
 });
 const haloMat=new T.MeshBasicMaterial({
  color:ringColor,transparent:true,opacity:.72,
  side:T.DoubleSide,depthWrite:false,blending:T.AdditiveBlending
 });
 const mats=[shaftMat,metalMat,glowMat,trimMat,wakeMat,haloMat];

 let label='FIRE SPEAR',spinSpeed=9.5,wakeLen=1.05,wakeW=.20,haloR=.19;

 if(isScout){
  // SCOUT: Cursed Venom-Tipped Asura Arrow (long shaft, barbed emerald broadhead, 3 bold flared feather fletchings)
  label='VENOM ARROW';spinSpeed=12;wakeLen=.95;wakeW=.15;haloR=.16;
  mesh(spinGroup,'CylinderGeometry',[.014,.017,.96,8],shaftMat,0,0,.42,1,1,1,Math.PI/2);
  // Barbed broadhead + glowing venom core
  mesh(spinGroup,'ConeGeometry',[.062,.24,4],glowMat,0,0,-.08,1,1,1,-Math.PI/2);
  mesh(spinGroup,'BoxGeometry',[.13,.014,.14],metalMat,0,0,-.01,1,1,1,0,0,0);
  mesh(spinGroup,'CylinderGeometry',[.024,.024,.04,8],trimMat,0,0,.05,1,1,1,Math.PI/2);
  // 3 oversized flared crimson/lime feather vanes so fletching reads even head-on
  for(let i=0;i<3;i++){
   const vane=new T.Group();vane.position.set(0,0,.78);vane.rotation.z=i*Math.PI*2/3;
   mesh(vane,'BoxGeometry',[.010,.105,.22],trimMat,0,.058,0,1,1,1,.28,0,0);
   spinGroup.add(vane);
  }
 }else if(isGuard||isBoss){
  // GUARD / BOSS: Forged 3-Pronged Trishul War-Spear / Colossal Hellfire Maha-Trishul
  const sc=isBoss?1.32:1.05;
  label=isBoss?'HELLFIRE TRISHUL':'TRISHUL';
  spinSpeed=isBoss?6.5:8.0;wakeLen=1.25*sc;wakeW=.26*sc;haloR=.23*sc;
  // Heavy iron shaft + bronze yoke collar
  mesh(spinGroup,'CylinderGeometry',[.020*sc,.024*sc,1.04*sc,8],shaftMat,0,0,.48*sc,1,1,1,Math.PI/2);
  mesh(spinGroup,'TorusGeometry',[.044*sc,.012*sc,6,14],trimMat,0,0,.08*sc);
  // Central tall spear blade
  mesh(spinGroup,'ConeGeometry',[.048*sc,.34*sc,4],glowMat,0,0,-.15*sc,1,1,1,-Math.PI/2);
  // Crossbar + twin curved outer trident prongs (unmistakable Trishul silhouette!)
  mesh(spinGroup,'BoxGeometry',[.30*sc,.022*sc,.036*sc],metalMat,0,0,.05*sc);
  for(const side of [-1,1]){
   mesh(spinGroup,'CylinderGeometry',[.018*sc,.012*sc,.24*sc,6],metalMat,side*.14*sc,0,-.06*sc,1,1,1,Math.PI/2,0,side*.18);
   mesh(spinGroup,'ConeGeometry',[.034*sc,.17*sc,4],glowMat,side*.155*sc,0,-.20*sc,1,1,1,-Math.PI/2,0,0);
  }
  if(isBoss){
   // Blazing hellfire core orb at the trident yoke
   mesh(spinGroup,'OctahedronGeometry',[.072*sc,1],trimMat,0,0,.02*sc);
  }
 }else{
  // WARRIOR: Blazing Asura War-Javelin / Twin-Barbed Fire Spear
  label='FIRE SPEAR';spinSpeed=10.5;wakeLen=1.10;wakeW=.22;haloR=.19;
  mesh(spinGroup,'CylinderGeometry',[.018,.022,.98,8],shaftMat,0,0,.46,1,1,1,Math.PI/2);
  // Blazing spearhead + twin swept war-blade wings
  mesh(spinGroup,'ConeGeometry',[.064,.30,4],glowMat,0,0,-.11,1,1,1,-Math.PI/2);
  mesh(spinGroup,'BoxGeometry',[.24,.018,.18],metalMat,0,0,.02,1,1,1,0,0,0);
  mesh(spinGroup,'BoxGeometry',[.26,.008,.12],trimMat,0,0,-.01,1,1,1,0,0,0);
  // Tail stabilizing fins
  for(let i=0;i<2;i++){
   mesh(spinGroup,'BoxGeometry',[.010,.11,.18],trimMat,0,0,.80,1,1,1,0,0,i*Math.PI/2);
  }
 }

 // Crossed volumetric aerodynamic contrail wake behind the projectile (+Z)
 const wake=new T.Group();
 wake.position.set(0,0,.18);
 mesh(wake,'PlaneGeometry',[wakeW,wakeLen],wakeMat,0,0,wakeLen*.5,1,1,1,-Math.PI/2,0,0);
 mesh(wake,'PlaneGeometry',[wakeW,wakeLen],wakeMat,0,0,wakeLen*.5,1,1,1,-Math.PI/2,Math.PI/2,0);
 g.add(wake);

 // Clean pulsing parry reticle ring (stays upright around nose, never blurs the weapon silhouette)
 const halo=new T.Group();
 mesh(halo,'TorusGeometry',[haloR,.016,6,22],haloMat,0,0,-.02);
 for(let i=0;i<4;i++){
  const a=i*Math.PI/2;
  mesh(halo,'BoxGeometry',[.016,.055,.012],haloMat,Math.cos(a)*(haloR+.035),Math.sin(a)*(haloR+.035),-.02,1,1,1,0,0,a+Math.PI/2);
 }
 g.add(halo);

 g.userData.projectile={kind,label,coreColor,ringColor};
 return {group:g,spinGroup,halo,wake,mats,coreColor,ringColor,spinSpeed,label,kind};
}

export function buildArrow(parent){
 const g=group(parent);
 // Root is broadhead tip, precisely ARROW_LENGTH from the nock.
 mesh(g,'CylinderGeometry',[.006,.0065,.725,10],wood,0,0,.428,1,1,1,Math.PI/2);
 const tipMat=steel.clone();
 mesh(g,'ConeGeometry',[.022,.098,4],tipMat,0,0,.048,1,1,1,-Math.PI/2);
 g.userData.tipMat=tipMat;

 // Sacred Celestial Divya Astra VFX container around broadhead
 const auraGroup=group(g,0,0,.072);
 const auraMat=new T.MeshBasicMaterial({color:0xff7a2e,transparent:true,opacity:0,side:T.DoubleSide,depthWrite:false,blending:T.AdditiveBlending});
 const auraRing=mesh(auraGroup,'TorusGeometry',[.044,.0045,8,24],auraMat);
 const auraInner=mesh(auraGroup,'TorusGeometry',[.026,.0032,6,16],auraMat,0,0,-.016);
 const auraCoreMat=new T.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:0,depthWrite:false,blending:T.AdditiveBlending});
 const auraCore=mesh(auraGroup,'OctahedronGeometry',[.022,0],auraCoreMat,0,0,-.024);

 // 1. AGNI ASTRA: 3 intersecting blazing 3D flame plumes licking backward off the arrowhead
 const flameGroup=group(auraGroup,0,0,.055);
 const flameMat=createVolumetricFireMaterial({intensity:1.6,opacity:.95});
 const flamePlumes=[];
 for(let i=0;i<3;i++){
  const p=mesh(flameGroup,'PlaneGeometry',[.14,.26],flameMat,0,0,.02,1,1,1,0,0,0);
  p.rotation.order='ZXY';
  p.rotation.set(Math.PI/2,0,i*Math.PI/3);
  flamePlumes.push(p);
 }
 flameGroup.visible=false;

 // 2. VAYU ASTRA: 3 helical spinning cyclone vortex rings
 const windGroup=group(auraGroup,0,0,.04);
 const windMat=new T.MeshBasicMaterial({color:0x66fff0,transparent:true,opacity:.78,side:T.DoubleSide,depthWrite:false,blending:T.AdditiveBlending});
 const windRings=[];
 for(let i=0;i<3;i++){
  const r=mesh(windGroup,'TorusGeometry',[.042+i*.022,.0045,6,24],windMat,0,0,i*.075,1,1,1,.32*(i%2?1:-1),0,0);
  windRings.push(r);
 }
 windGroup.visible=false;

 // 3. INDRA VAJRA: 3 live crackling jagged 3D lightning tendrils along the shaft
 const boltGroup=group(auraGroup,0,0,-.03);
 const boltMat=new T.LineBasicMaterial({color:0xc8d8ff,transparent:true,opacity:.95,blending:T.AdditiveBlending});
 const boltLines=[];
 for(let i=0;i<3;i++){
  const pts=[];for(let k=0;k<=6;k++)pts.push(new T.Vector3(0,0,k*.055));
  const line=new T.Line(new T.BufferGeometry().setFromPoints(pts),boltMat);
  boltGroup.add(line);boltLines.push(line);
 }
 boltGroup.visible=false;

 // 4. BRAHMASTRA: Radiant golden sacred Sudarshana/Mandala solar chakra disc
 const chakraGroup=group(auraGroup,0,0,.01);
 const chakraMat=new T.MeshBasicMaterial({map:makeChakraTexture(),color:0xfff0a0,transparent:true,opacity:.92,side:T.DoubleSide,depthWrite:false,blending:T.AdditiveBlending});
 const chakraDisc=mesh(chakraGroup,'PlaneGeometry',[.24,.24],chakraMat,0,0,0);
 chakraGroup.visible=false;

 auraGroup.visible=false;
 g.userData.aura={group:auraGroup,mat:auraMat,coreMat:auraCoreMat,ring:auraRing,inner:auraInner,core:auraCore,flameGroup,flamePlumes,flameMat,windGroup,windRings,windMat,boltGroup,boltLines,boltMat,chakraGroup,chakraDisc,chakraMat};

 // Engraved bronze ferrule collar behind broadhead
 mesh(g,'CylinderGeometry',[.0085,.0085,.028,10],gold,0,0,.096,1,1,1,Math.PI/2);
 // Tapered crimson feather fletching
 for(let i=0;i<3;i++){
  const f=group(g,0,0,.675);f.rotation.z=i*Math.PI*2/3;
  mesh(f,'BoxGeometry',[.004,.044,.118],fletch,0,.022,0,1,1,1,.24,0,0);
 }
 // Horn nock with binding ring
 mesh(g,'CylinderGeometry',[.009,.008,.034,8],darkWood,0,0,.803,1,1,1,Math.PI/2);
 mesh(g,'TorusGeometry',[.0075,.0022,6,12],gold,0,0,.745);
 return g;
}

export function styleArrowAstra(arrow,astra,drawPower=1,now=0){
 if(!arrow?.userData)return;
 const tipMat=arrow.userData.tipMat,aura=arrow.userData.aura;
 const elemental=astra&&astra.id!=='steel';
 if(!elemental){
  if(aura)aura.group.visible=false;
  return;
 }
 const intensity=.55+.45*Math.max(0,Math.min(1,drawPower));
 if(tipMat){
  tipMat.emissive.setHex(astra.color);
  tipMat.emissiveIntensity=1.8+intensity*2.8;
 }
 if(aura){
  aura.group.visible=true;
  aura.mat.color.setHex(astra.color);
  aura.mat.opacity=.28+intensity*.55;
  aura.coreMat.color.setHex(astra.trailColor||astra.color);
  aura.coreMat.opacity=.32+intensity*.55;
  const s=.78+intensity*.48+(astra.id==='brahma'?.34:0);
  aura.group.scale.setScalar(s);
  aura.ring.rotation.z=now*4.2;
  aura.inner.rotation.z=-now*6.1;
  aura.core.rotation.set(now*3.4,now*4.6,0);

  aura.flameGroup.visible=astra.id==='agni'||astra.id==='brahma';
  if(aura.flameGroup.visible){
   const flick=.86+Math.sin(now*34)*.14+Math.cos(now*21)*.08;
   aura.flameGroup.scale.set(flick*(astra.id==='brahma'?1.18:1),flick*(astra.id==='brahma'?1.18:1),flick*(.95+intensity*.55));
   aura.flameGroup.rotation.z=now*3.2;
   if(aura.flameMat.uniforms){
    aura.flameMat.uniforms.uTime.value=now;
    aura.flameMat.uniforms.uOpacity.value=.75+intensity*.25;
    aura.flameMat.uniforms.uIntensity.value=astra.id==='brahma'?1.85:1.55;
    aura.flameMat.uniforms.uMid.value.setHex(astra.id==='brahma'?0xffe26a:0xff8f1f);
    aura.flameMat.uniforms.uOuter.value.setHex(astra.id==='brahma'?0xff9920:0xc81e06);
   }
  }

  aura.windGroup.visible=astra.id==='vayu';
  if(aura.windGroup.visible){
   aura.windRings.forEach((r,idx)=>{
    r.rotation.z=now*(7.5+idx*2.4)*(idx%2?1:-1);
    const pulse=.85+.25*Math.sin(now*11+idx*2);
    r.scale.setScalar(pulse);
   });
   aura.windMat.opacity=.50+intensity*.42;
  }

  aura.boltGroup.visible=astra.id==='vajra';
  if(aura.boltGroup.visible){
   aura.boltLines.forEach((line,idx)=>{
    const attr=line.geometry.attributes.position;
    const baseAngle=idx*(Math.PI*2/3)+now*6;
    for(let k=0;k<attr.count;k++){
     const frac=k/(attr.count-1);
     const rad=(k===0||k===attr.count-1)?0.008:(.026+.038*intensity)*Math.sin(frac*Math.PI);
     const a=baseAngle+k*1.3+Math.sin(now*45+k*7+idx)*.9;
     attr.setXYZ(k,Math.cos(a)*rad,Math.sin(a)*rad,frac*.34);
    }
    attr.needsUpdate=true;
   });
  }

  aura.chakraGroup.visible=astra.id==='brahma';
  if(aura.chakraGroup.visible){
   aura.chakraDisc.rotation.z=-now*2.8;
   const pulse=1+.14*Math.sin(now*9);
   aura.chakraGroup.scale.setScalar(pulse*(.85+intensity*.45));
  }
 }
}

export function buildBow(camera){
 const g=group(camera),limbs=group(g),flexMeshes=[],tips=[];
 for(const s of [-1,1]){
  const curve=new T.CatmullRomCurve3([
   new T.Vector3(0,0,-.07),
   new T.Vector3(-.036,s*.23,-.11),
   new T.Vector3(.008,s*.43,-.03),
   new T.Vector3(.083,s*.57,.10),
   new T.Vector3(.12,s*.65,.08)
  ]);
  const limb=new T.Mesh(makeTaperedTube(curve,34,.026,.013,12),wood);
  limbs.add(limb);flexMeshes.push({mesh:limb,rest:limb.geometry.attributes.position.array.slice()});
  const spine=new T.Mesh(makeTaperedTube(curve,34,.008,.004,8),gold);
  spine.position.x=.014;limbs.add(spine);flexMeshes.push({mesh:spine,rest:spine.geometry.attributes.position.array.slice()});
  // Sculpted horn/gold recurve nock tip
  const tip=mesh(g,'ConeGeometry',[.022,.068,10],gold,.12,s*.65,.08,1,s,1,s*-.28,0,0);
  tips.push({mesh:tip,sign:s});
 }
 // Contoured dark-wood riser with leather grip wrap and bronze arrow shelf
 mesh(g,'CylinderGeometry',[.028,.032,.22,16],darkWood,0,-.035,-.07);
 for(let i=0;i<9;i++){
  mesh(g,'TorusGeometry',[.030,.0042,8,20],i===0||i===8?gold:leather,0,-.13+i*.023,-.07,1,1,1,Math.PI/2);
 }
 // Ornate arrow rest shelf & bronze sight ring
 mesh(g,'BoxGeometry',[.058,.012,.065],gold,.026,.048,-.068);
 mesh(g,'TorusGeometry',[.026,.0035,8,18],gold,.046,.082,-.072);
 // V27 Phase 2: Mythic diegetic bow-limb charge runes & glowing crystal sight-pin
 const runeMat=new T.MeshStandardMaterial({color:0x6e4718,emissive:0xffb848,emissiveIntensity:.25,roughness:.28,metalness:.75});
 mesh(g,'OctahedronGeometry',[.0065,0],runeMat,.046,.082,-.072);
 const runeBeads=[];
 for(const s of [-1,1]){
  for(let k=1;k<=3;k++){
   const y=s*(.18+k*.125),z=-.085+k*.045,x=-.022+k*.034;
   runeBeads.push(mesh(g,'OctahedronGeometry',[.0105,0],runeMat,x,y,z));
  }
 }

 // Compact leather shooting gloves & bronze-trimmed wrist cuffs (never blocks portrait view)
 const glove=mat(0x3a2518,.78,0,0,'leather'),cuff=mat(0x5a3a26,.72,0,0,'leather');
 const grip=group(g,-.016,-.062,-.042);
 ell(grip,glove,-.014,-.010,.018,.036,.050,.040);
 for(let i=0;i<4;i++){const y=.014-i*.024;ell(grip,glove,.020,y,-.030,.024,.011,.030)}
 tapered(grip,cuff,[-.028,-.045,.040],[-.068,-.14,.15],.034,.044);
 mesh(grip,'TorusGeometry',[.040,.0065,6,14],gold,-.048,-.092,.092,1,1,1,.62,0,.24);

 const pullHand=group(g);
 ell(pullHand,glove,.034,-.014,.020,.030,.026,.038);
 for(let i=0;i<3;i++)ell(pullHand,glove,.008,-.014+i*.017,.003,.022,.008,.016);
 tapered(pullHand,cuff,[.046,-.030,.032],[.095,-.085,.12],.028,.038);
 mesh(pullHand,'TorusGeometry',[.034,.0055,6,14],gold,.072,-.058,.076,1,1,1,.58,0,-.32);

 const stringGeometry=new T.BufferGeometry().setFromPoints([new T.Vector3(.12,.65,.08),bowNock(0),new T.Vector3(.12,-.65,.08)]);
 const string=new T.Line(stringGeometry,new T.LineBasicMaterial({color:0xffe5b9}));string.frustumCulled=false;g.add(string);
 // Solid twisted sinew cord segments visible at all DPIs
 const cordMat=new T.MeshStandardMaterial({color:0xf3e4c4,roughness:.85});
 const cords=[-1,1].map(()=>mesh(g,'CylinderGeometry',[.0042,.0042,1,7],cordMat));
 const arrow=buildArrow(g);arrow.scale.setScalar(1);
 const astraLight=new T.PointLight(0xff6420,0,3.8,1.8);astraLight.position.set(0,.08,-.55);g.add(astraLight);
 return {g,arrow,string,cords,limbs,flexMeshes,tips,grip,pullHand,astraLight,runeMat,runeBeads,lastFlex:-1,lastPower:0};
}

export function updateBow(bow,power,ready,release=0){
 const bend=Math.max(0,Math.min(1,power));
 if(Math.abs(bow.lastFlex-bend)>.008){
  for(const {mesh,rest} of bow.flexMeshes){
   const attr=mesh.geometry.attributes.position;
   for(let i=0;i<attr.count;i++){
    const x=rest[i*3],y=rest[i*3+1],z=rest[i*3+2],f=Math.pow(Math.min(1,Math.abs(y)/.65),1.7)*bend;
    attr.setXYZ(i,x,y*(1-.07*f),z+.11*f);
   }
   attr.needsUpdate=true;
  }
  for(const t of bow.tips)t.mesh.position.copy(flexPoint(new T.Vector3(.12,t.sign*.65,.08),bend));
  bow.lastFlex=bend;
 }
 const a=bow.string.geometry.attributes.position,tip1=flexPoint(new T.Vector3(.12,.65,.08),bend),tip2=flexPoint(new T.Vector3(.12,-.65,.08),bend),nock=bowNock(bend);
 if(!ready||bend===0){nock.z+=Math.sin(release*112)*release*.25;nock.x+=Math.sin(release*78)*release*.045}
 a.setXYZ(0,tip1.x,tip1.y,tip1.z);a.setXYZ(1,nock.x,nock.y,nock.z);a.setXYZ(2,tip2.x,tip2.y,tip2.z);a.needsUpdate=true;
 if(bow.cords){
  [tip1,tip2].forEach((tip,i)=>{
   const o=bow.cords[i],d=nock.clone().sub(tip);
   o.position.copy(tip).add(nock).multiplyScalar(.5);
   o.scale.y=d.length();
   o.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),d.normalize());
  });
 }
 // Molten-gold ember glow on the broadhead at full draw
 const tipMat=bow.arrow?.userData?.tipMat;
 if(tipMat){
  const glow=ready&&bend>.75?(bend-.75)/.25:0;
  tipMat.emissive.setHex(glow>0?0xff942e:0x000000);
  tipMat.emissiveIntensity=glow*2.8;
 }
 if(bow.runeMat){
  const chargeGlow=ready?(.22+bend*3.1):.10;
  bow.runeMat.emissiveIntensity=chargeGlow;
 }
 bow.pullHand.visible=ready;bow.pullHand.position.copy(nock);
 bow.arrow.visible=ready;bow.arrow.position.copy(nock).add(new T.Vector3(0,0,-ARROW_LENGTH));
 bow.lastPower=bend;
}

const ray=new T.Raycaster();
export function segmentHit(start,end,targets,precise=true){
 const dir=end.clone().sub(start),len=dir.length();if(len<1e-6)return null;
 ray.set(start,dir.divideScalar(len));ray.near=0;ray.far=len;
 const alive=targets.filter(r=>{if(r.hp<=0||!r.g.visible)return false;const center=r.g.getWorldPosition(new T.Vector3());const along=center.clone().sub(start).dot(ray.ray.direction);return along>=-(r.radius||1.5)&&along<=len+(r.radius||1.5)&&ray.ray.distanceSqToPoint(center)<=Math.pow((r.radius||1.5)*1.35,2)});
 if(precise){for(const r of alive)r.g.updateWorldMatrix(true,true);const hit=ray.intersectObjects(alive.flatMap(r=>r.hitMeshes),false).find(h=>!h.object.userData.alphaCheck||h.object.userData.alphaCheck(h.uv));return hit?{robot:hit.object.userData.robot,point:hit.point,zone:hit.object.userData.zone||'body',part:hit.object.userData.part||'torso',object:hit.object}:null;}
 let best=null,distance=len;for(const r of alive){const c=r.g.position.clone();c.y+=.13;const p=ray.ray.intersectSphere(new T.Sphere(c,r.radius*.78),new T.Vector3());if(p&&p.distanceTo(start)<=distance){distance=p.distanceTo(start);best={robot:r,point:p}}}return best;
}

// Check whether an arrow segment intercepts an incoming enemy energy bolt (mid-air parry).
export function segmentHitsBolt(start,end,bolts,hitRadius=.36){
 if(!bolts?.length)return null;
 const dir=end.clone().sub(start),len=dir.length();if(len<1e-6)return null;
 ray.set(start,dir.divideScalar(len));ray.near=0;ray.far=len;
 const sphere=new T.Sphere(new T.Vector3(),hitRadius),out=new T.Vector3();
 for(let i=0;i<bolts.length;i++){
  const b=bolts[i];
  sphere.center.copy(b.obj.position);
  const p=ray.ray.intersectSphere(sphere,out);
  if(p&&p.distanceTo(start)<=len+hitRadius)return {index:i,bolt:b,point:p.clone()};
 }
 return null;
}

// Exact ballistic solver: computes the launch direction from the arrow tip so that
// under GRAVITY the arrow passes directly through the worldPoint under the crosshair!
export function ballisticDirection(start,targetPoint,power,gravity=1.25,speedMult=1){
 const speed=arrowSpeed(power)*Math.max(.5,speedMult||1);
 const dist=start.distanceTo(targetPoint);
 const flight=dist/Math.max(1,speed);
 const aimTarget=targetPoint.clone();
 aimTarget.y+=Math.min(1.6,0.5*gravity*flight*flight);
 return aimTarget.sub(start).normalize();
}

// Solve the bow's visible arrow axis in camera-local space so visual bow & arrow
// converge smoothly onto the exact crosshair worldPoint with accurate gravity pitch.
export function aimBow(bow,camera,worldPoint,charge,gravity=1.25,speedMult=1){
 const forward=new T.Vector3(0,0,-1),g=bow.g;
 camera.updateMatrixWorld(true);
 const point=worldPoint.clone(),distance=point.distanceTo(camera.getWorldPosition(new T.Vector3()));
 const flight=distance/(arrowSpeed(.24+.76*charge)*Math.max(.5,speedMult||1));
 point.y+=Math.min(1.6,gravity*.5*flight*flight);
 const aim=camera.worldToLocal(point),roll=new T.Quaternion().setFromAxisAngle(new T.Vector3(0,0,1),-.10+.05*charge);
 let dir=aim.clone().sub(g.position).normalize(),q=new T.Quaternion().setFromUnitVectors(forward,dir).multiply(roll);
 for(let i=0;i<4;i++){const anchor=bowNock(charge).multiplyScalar(g.scale.x).applyQuaternion(q).add(g.position);dir.copy(aim).sub(anchor).normalize();q.setFromUnitVectors(forward,dir).multiply(roll)}
 g.quaternion.copy(q);bow.arrow.position.copy(bowNock(charge)).addScaledVector(forward,ARROW_LENGTH);bow.arrow.quaternion.identity();g.updateWorldMatrix(true,true);
 return forward.clone().applyQuaternion(bow.arrow.getWorldQuaternion(new T.Quaternion())).normalize();
}

// V25: Magnetic crosshair aim-assist so arrows fly cleanly into the Rakshas (or parryable projectile)
// you are aiming at instead of sailing past to a 14m empty-space fallback.
export function assistedAimHit(camera,robots,enemyBolts,exactHit,ndc=new T.Vector2(0,0),coneRadius=.11){
 if(exactHit?.robot)return exactHit;
 camera.updateMatrixWorld(true);
 const invCam=camera.matrixWorldInverse;
 let best=null,bestScore=coneRadius;
 const wp=new T.Vector3(),cp=new T.Vector3(),proj=new T.Vector3();

 // 1. Check incoming parryable enemy projectiles first if right on the crosshair
 if(enemyBolts?.length){
  for(const b of enemyBolts){
   if(!b.obj?.visible)continue;
   b.obj.getWorldPosition(wp);
   cp.copy(wp).applyMatrix4(invCam);
   if(cp.z>=-.35||-cp.z>24)continue;
   proj.copy(wp).project(camera);
   const ax=camera.aspect&&camera.aspect<1?camera.aspect:1;const d=Math.hypot((proj.x-ndc.x)*ax,proj.y-ndc.y);
   if(d<bestScore*.85){
    bestScore=d;
    best={robot:null,bolt:b,point:wp.clone(),distance:-cp.z,zone:'parry',part:'bolt',assisted:true};
   }
  }
 }

 // 2. Check living visible Rakshas (chest & head points) within crosshair assist cone
 if(robots?.length){
  for(const r of robots){
   if(r.hp<=0||!r.g?.visible)continue;
   r.g.updateWorldMatrix(true,false);
   const sc=r.scale||1;
   const probes=[
    {yOff:.28*sc,zone:'body',part:'torso'},
    {yOff:.76*sc,zone:'head',part:'head'}
   ];
   for(const pr of probes){
    r.g.getWorldPosition(wp);
    wp.y+=pr.yOff;
    cp.copy(wp).applyMatrix4(invCam);
    if(cp.z>=-.4||-cp.z>26)continue;
    proj.copy(wp).project(camera);
    const ax=camera.aspect&&camera.aspect<1?camera.aspect:1;const d=Math.hypot((proj.x-ndc.x)*ax,proj.y-ndc.y);
    if(d<bestScore){
     bestScore=d;
     best={robot:r,point:wp.clone(),distance:-cp.z,zone:pr.zone,part:pr.part,assisted:true};
    }
   }
  }
 }
 return best||exactHit;
}
