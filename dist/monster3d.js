import * as T from './vendor/three.module.js';
const clamp=(n,a=0,b=1)=>Math.max(a,Math.min(b,n));
const TAU=Math.PI*2;
export const partZone=name=>name==='head'?'head':/^(upper|fore|hand)/.test(name)?'arm':/^(thigh|shin|foot)/.test(name)?'leg':'body';

// Classify source Blender materials into physically distinct PBR surface groups
function surfaceGroup(matName,def){
 if(def?.emissive)return 'glow';
 if(/iron|gold|bronze/.test(matName))return 'metal';
 if(matName.startsWith('cloth'))return 'cloth';
 if(matName==='bone')return 'bone';
 return 'skin';
}

// Derive a tangent-space normal map and roughness map from the albedo material atlas using Sobel gradients.
function deriveSurfaceMaps(texture){
 if(typeof document==='undefined'||!texture?.image)return {normalMap:null,roughnessMap:null};
 const img=texture.image;
 const w=Math.min(512,img.naturalWidth||img.width||512),h=Math.min(512,img.naturalHeight||img.height||512);
 if(!w||!h)return {normalMap:null,roughnessMap:null};
 const srcCanvas=document.createElement('canvas');srcCanvas.width=w;srcCanvas.height=h;
 const sctx=srcCanvas.getContext('2d',{willReadFrequently:true});
 if(!sctx)return {normalMap:null,roughnessMap:null};
 sctx.drawImage(img,0,0,w,h);
 const src=sctx.getImageData(0,0,w,h).data;
 const lum=new Float32Array(w*h);
 for(let i=0;i<w*h;i++)lum[i]=(src[i*4]*.299+src[i*4+1]*.587+src[i*4+2]*.114)/255;

 const normCanvas=document.createElement('canvas');normCanvas.width=w;normCanvas.height=h;
 const nctx=normCanvas.getContext('2d');
 const ndata=nctx.createImageData(w,h);
 const roughCanvas=document.createElement('canvas');roughCanvas.width=w;roughCanvas.height=h;
 const rctx=roughCanvas.getContext('2d');
 const rdata=rctx.createImageData(w,h);

 const strength=3.4;
 const sample=(x,y)=>lum[Math.max(0,Math.min(h-1,y))*w+Math.max(0,Math.min(w-1,x))];
 for(let y=0;y<h;y++){
  for(let x=0;x<w;x++){
   const tl=sample(x-1,y-1),tc=sample(x,y-1),tr=sample(x+1,y-1);
   const ml=sample(x-1,y),mc=sample(x,y),mr=sample(x+1,y);
   const bl=sample(x-1,y+1),bc=sample(x,y+1),br=sample(x+1,y+1);
   const dx=(tr+2*mr+br)-(tl+2*ml+bl);
   const dy=(bl+2*bc+br)-(tl+2*tc+tr);
   let nx=-dx*strength,ny=-dy*strength,nz=1;
   const inv=1/Math.hypot(nx,ny,nz);
   nx*=inv;ny*=inv;nz*=inv;
   const idx=(y*w+x)*4;
   ndata.data[idx]=Math.round((nx*.5+.5)*255);
   ndata.data[idx+1]=Math.round((ny*.5+.5)*255);
   ndata.data[idx+2]=Math.round((nz*.5+.5)*255);
   ndata.data[idx+3]=255;
   // Darker crevices are rougher; raised ridges catch highlights
   const rVal=Math.round(clamp(0.92-mc*0.48,0.22,0.96)*255);
   rdata.data[idx]=rdata.data[idx+1]=rdata.data[idx+2]=rVal;
   rdata.data[idx+3]=255;
  }
 }
 nctx.putImageData(ndata,0,0);
 rctx.putImageData(rdata,0,0);
 const normalMap=new T.CanvasTexture(normCanvas);normalMap.anisotropy=8;normalMap.wrapS=normalMap.wrapT=T.ClampToEdgeWrapping;
 const roughnessMap=new T.CanvasTexture(roughCanvas);roughnessMap.anisotropy=8;roughnessMap.wrapS=roughnessMap.wrapT=T.ClampToEdgeWrapping;
 return {normalMap,roughnessMap};
}

// A full three-dimensional original character, with shared geometry and independent joint transforms.
export function compileMonster(data,texture=null,frontTexture=null,surfaceMaps=null){
 const bins=new Map();
 for(const m of data.meshes){
  const def=data.materials[m.material];
  const group=surfaceGroup(m.material,def);
  const glow=group==='glow';
  const key=m.bone+'_'+group;
  if(!bins.has(key))bins.set(key,{bone:m.bone,group,glow,p:[],n:[],c:[],i:[],uv:[],front:[],frontMask:[]});
  const b=bins.get(key),base=b.p.length/3,color=new T.Color(def.color);
  for(let i=0;i<m.p.length/3;i++){
   const factor=clamp(m.shade[i]||1,.52,1.15),x=m.p[i*3],y=m.p[i*3+1],z=m.p[i*3+2],nx=Math.abs(m.n[i*3]),ny=Math.abs(m.n[i*3+1]),nz=Math.abs(m.n[i*3+2]);
   const tile=m.material.startsWith('cloth')?2:m.material==='bone'?3:/iron|gold|bronze/.test(m.material)?1:0;
   const u=clamp(.5+(nx>nz&&nx>ny?z:x)*1.35,.035,.965),v=clamp(.5+(ny>nx&&ny>nz?z:y)*1.2,.035,.965);
   b.uv.push(((tile%2)+u)*.5,((tile<2?1:0)+v)*.5);
   b.front.push(m.front?.[i*2]||0,m.front?.[i*2+1]||0);
   b.frontMask.push(m.frontMask?.[i]||0);
   const textured=texture&&!glow;
   const tint=m.material==='hair'||m.material==='pupil'?[.32,.28,.25]:m.material==='gold'?[1.22,1.04,.68]:m.material==='bronze'?[1.08,.90,.66]:m.material==='iron'?[.82,.84,.88]:m.material==='skinDark'?[.68,.63,.60]:m.material==='clothDark'?[.62,.54,.54]:[1.06,1.04,1.02];
   b.c.push(...(textured?tint.map(v=>v*factor):[color.r*factor,color.g*factor,color.b*factor]));
  }
  for(const n of m.p)b.p.push(n);for(const n of m.n)b.n.push(n);for(const i of m.i)b.i.push(base+i);
 }
 return {
  bones:data.bones,
  texture,
  frontTexture,
  normalMap:surfaceMaps?.normalMap||null,
  roughnessMap:surfaceMaps?.roughnessMap||null,
  meshes:[...bins.values()].map(b=>{
   const geometry=new T.BufferGeometry();
   for(const [name,values] of [['position',b.p],['normal',b.n],['color',b.c]])geometry.setAttribute(name,new T.Float32BufferAttribute(values,3));
   geometry.setAttribute('uv',new T.Float32BufferAttribute(b.uv,2));
   geometry.setAttribute('frontUV',new T.Float32BufferAttribute(b.front,2));
   geometry.setAttribute('frontMask',new T.Float32BufferAttribute(b.frontMask,1));
   geometry.setIndex(b.i);
   geometry.computeBoundingBox();
   geometry.computeBoundingSphere();
   return {bone:b.bone,group:b.group,glow:b.glow,geometry};
  })
 };
}

export async function loadMonster(){
 const response=await fetch(new URL('./assets/rakshas3d.json',import.meta.url));
 if(!response.ok)throw Error('Character model unavailable');
 const data=await response.json();
 let texture=null,surfaceMaps=null;
 try{
  texture=await new T.TextureLoader().loadAsync(new URL('./assets/monster-materials.webp',import.meta.url).href);
  texture.colorSpace=T.SRGBColorSpace;texture.anisotropy=8;texture.wrapS=texture.wrapT=T.ClampToEdgeWrapping;
  surfaceMaps=deriveSurfaceMaps(texture);
 }catch(e){console.warn('Material texture unavailable',e)}
 let frontTexture=null;
 try{
  frontTexture=await new T.TextureLoader().loadAsync(new URL('./assets/monster-front.webp',import.meta.url).href);
  frontTexture.colorSpace=T.SRGBColorSpace;frontTexture.anisotropy=8;
 }catch(e){console.warn('Front detail unavailable',e)}
 return compileMonster(data,texture,frontTexture,surfaceMaps);
}

// Enhance PBR materials with natural front-projection detail + subtle moonlit Fresnel rim lighting.
function enhancePBR(mat,frontTexture,cacheKey,rimHex=0x7aa4d6,rimStrength=0.18){
 mat.onBeforeCompile=shader=>{
  if(frontTexture)shader.uniforms.frontArt={value:frontTexture};
  shader.uniforms.uRimColor={value:new T.Color(rimHex)};
  shader.uniforms.uRimStrength={value:rimStrength};
  shader.vertexShader=shader.vertexShader
   .replace('#include <common>','#include <common>\nattribute vec2 frontUV; attribute float frontMask; varying vec2 vFrontUV; varying float vFrontMask;')
   .replace('#include <begin_vertex>','#include <begin_vertex>\nvFrontUV=frontUV; vFrontMask=frontMask;');
  let frag=shader.fragmentShader.replace('#include <common>','#include <common>\n'+(frontTexture?'uniform sampler2D frontArt; ':'')+'uniform vec3 uRimColor; uniform float uRimStrength; varying vec2 vFrontUV; varying float vFrontMask;');
  if(frontTexture){
   frag=frag.replace('#include <map_fragment>','#include <map_fragment>\nvec4 painted=texture2D(frontArt,vFrontUV); diffuseColor.rgb=mix(diffuseColor.rgb, painted.rgb*1.05, clamp(painted.a*vFrontMask*0.82,0.0,0.88));');
  }
  frag=frag.replace('#include <dithering_fragment>','float fresnel=pow(1.0-clamp(dot(normalize(vNormal),normalize(vViewPosition)),0.0,1.0),3.2); gl_FragColor.rgb+=uRimColor*fresnel*uRimStrength;\n#include <dithering_fragment>');
  shader.fragmentShader=frag;
 };
 mat.customProgramCacheKey=()=>cacheKey;
}

export function createMonster(scene,kind,data){
 const g=new T.Group();scene.add(g);const joints={},hitMeshes=[];
 for(const [name,def] of Object.entries(data.bones)){
  const joint=new T.Group();const parent=def.parent?joints[def.parent]:g;
  parent.add(joint);joint.position.fromArray(def.pivot);
  if(def.parent)joint.position.sub(new T.Vector3().fromArray(data.bones[def.parent].pivot));
  joints[name]=joint;
 }
 const base=new T.Color(kind==='scout'?0xd4dec8:kind==='guard'?0xbcc2d4:kind==='boss'?0xffd4b8:0xfaf4ee);
 const rimHex=kind==='boss'?0xff6b2e:kind==='guard'?0x9c82ff:kind==='scout'?0x9cd96b:0x86a8d6;

 // 1. Organic scarred demon skin (matte dielectric, normal-mapped micro-pores, subtle warm subsurface sheen)
 const skin=new T.MeshPhysicalMaterial({
  vertexColors:true,color:base,roughness:.84,metalness:0.0,
  sheen:.28,sheenRoughness:.75,sheenColor:new T.Color(kind==='boss'?0x7a2b18:0x4a2f24),
  envMapIntensity:.75,
  map:data.texture,normalMap:data.normalMap,normalScale:new T.Vector2(1.15,1.15),
  roughnessMap:data.roughnessMap,bumpMap:!data.normalMap?data.texture:null,bumpScale:!data.normalMap&&data.texture?.014:0
 });
 // 2. Ornate hammered bronze/iron/gold armor (true high metalness catching moonlit & torchlight reflections)
 const metal=new T.MeshPhysicalMaterial({
  vertexColors:true,color:base,roughness:kind==='guard'?.34:.40,metalness:.84,
  clearcoat:.18,clearcoatRoughness:.35,
  envMapIntensity:1.75,
  map:data.texture,normalMap:data.normalMap,normalScale:new T.Vector2(1.35,1.35),
  roughnessMap:data.roughnessMap,bumpMap:!data.normalMap?data.texture:null,bumpScale:!data.normalMap&&data.texture?.018:0
 });
 // 3. Woven crimson temple cloth (deep matte fabric with velvet edge sheen)
 const cloth=new T.MeshPhysicalMaterial({
  vertexColors:true,color:base,roughness:.95,metalness:0.0,
  sheen:.45,sheenRoughness:.85,sheenColor:new T.Color(0x6b221e),
  envMapIntensity:.45,
  map:data.texture,normalMap:data.normalMap,normalScale:new T.Vector2(.9,.9),
  roughnessMap:data.roughnessMap
 });
 // 4. Striated aged bone horns & tusks (semi-gloss organic keratin)
 const bone=new T.MeshPhysicalMaterial({
  vertexColors:true,color:base,roughness:.54,metalness:.04,
  clearcoat:.22,clearcoatRoughness:.48,
  envMapIntensity:.95,
  map:data.texture,normalMap:data.normalMap,normalScale:new T.Vector2(1.2,1.2),
  roughnessMap:data.roughnessMap
 });
 // 5. Fiery glowing eyes & armor jewels
 const glow=new T.MeshStandardMaterial({
  vertexColors:true,color:base,
  emissive:kind==='scout'?0x84e32a:kind==='guard'?0x9962ff:kind==='boss'?0xff3d0e:0xff6a14,
  emissiveIntensity:kind==='boss'?2.8:2.1,
  roughness:.25
 });

 enhancePBR(skin,data.frontTexture,'rakshas-v10-skin-'+kind,rimHex,kind==='boss'?.28:.18);
 enhancePBR(metal,data.frontTexture,'rakshas-v10-metal-'+kind,rimHex,kind==='boss'?.32:.22);
 enhancePBR(cloth,data.frontTexture,'rakshas-v10-cloth-'+kind,rimHex,.14);
 enhancePBR(bone,data.frontTexture,'rakshas-v10-bone-'+kind,rimHex,.20);

 const matByGroup={skin,metal,cloth,bone,glow};
 for(const d of data.meshes){
  const m=new T.Mesh(d.geometry,matByGroup[d.group]||skin);
  m.castShadow=true;
  m.receiveShadow=true;
  joints[d.bone].add(m);
  m.userData.zone=partZone(d.bone);
  m.userData.part=d.bone;
  hitMeshes.push(m);
 }
 // Keep index 0 = primary body/skin and index 1 = glow for full test compatibility
 return {g,joints,hitMeshes,materials:[skin,glow,metal,cloth,bone],base,kind};
}

export function poseMonster(actor,cycle,walk,attack=0,flinch=0,part='',limp=0){
 const j=actor.joints,s=Math.sin(cycle),c=Math.cos(cycle);
 const rot=(name,x=0,y=0,z=0)=>{j[name].rotation.set(-x,-y,-z)};
 const a=clamp(attack),h=clamp(flinch);walk=clamp(walk);const idle=1-walk,guard=idle*(1-a);
 rot('root',0,.065*s*walk,.022*s*walk);
 const breath=Math.sin(cycle*.43)*.024*(1-walk)*(1-a);
 rot('torso',.09*walk-.31*a+breath, .13*s*walk+.20*a,-.077*s*walk+.13*h+.022*s*guard);
 rot('head',-.025*walk+.16*a,-.035*s*walk,.025*s*walk-.17*h);
 for(const [side,phase,sign] of [['L',1,-1],['R',-1,1]]){
  const t=s*phase,sw=Math.max(0,t),back=Math.max(0,-t),injured=part.endsWith(side)&&limp;
  const stride=walk*(injured?.55:1),armAttack=a*(side==='R'?1:.64);
  rot('upper'+side,-.73*t*stride-1.24*armAttack-.10*guard,sign*.10*t*stride,sign*(.12+.10*sw*stride+.25*armAttack+.04*c*guard));
  rot('fore'+side,-.18-.74*sw*stride-.67*armAttack-.12*guard,0,sign*(.04+.05*back*stride));
  rot('hand'+side,-.12-.15*armAttack);
  rot('thigh'+side,.70*t*stride+(side==='R'?-.16:.10)*a);
  rot('shin'+side,back*1.05*stride+.19*a);
  rot('foot'+side,-.28*t*stride-.20*back*stride-.09*a);
 }
 if(j[part]&&part!=='root')j[part].rotation.z+=Math.sin(h*2.3)*h*.22;
 rot('cloth',-.15*s*walk,0,.09*c*walk);
}

export function tintMonster(actor,hit=0,opacity=1,charge=0,status=null){
 const [skin,glow,...rest]=actor.materials;
 const baseGlow=actor.kind==='boss'?2.8:2.1;
 const burn=status?.burn||0,stun=status?.stun||0;
 for(const m of [skin,...rest]){
  m.color.copy(actor.base);
  if(burn>0){
   // Scorched molten-ember glow across burning rakshas skin & armor
   m.color.lerp(new T.Color(0x5a1808),burn*.42);
   m.emissive.setRGB(hit*.38+charge*.14+burn*.85,hit*.08+charge*.04+burn*.24,hit*.01+burn*.03);
  }else if(stun>0){
   // Electric blue-violet surge across stunned rakshas
   m.emissive.setRGB(hit*.38+stun*.22,hit*.08+stun*.34,hit*.01+stun*.95);
  }else{
   m.emissive.setRGB(hit*.38+charge*.14,hit*.08+charge*.04,hit*.01);
  }
 }
 glow.emissiveIntensity=baseGlow+hit*2.6+charge*1.8+burn*1.4+stun*1.6;
 for(const m of actor.materials){
  m.transparent=opacity<.999;
  m.opacity=opacity;
  m.depthWrite=opacity>=.999;
 }
}

export function dissolveHead(actor,t){
 const h=actor.joints.head;h.position.y=.59+.35*t;h.position.z=-.12*t;h.rotation.z=t*.9;h.visible=t<.72;
}

export function spriteFrame(cycle,walk,attack,hit){
 if(hit>.14)return 32+Math.max(1,Math.min(4,Math.round(hit*4)));if(attack>.10)return 24+Math.max(1,Math.min(8,Math.round(attack*8)));if(walk<.10)return 24;if(walk<.55)return 37+Math.floor(((cycle%TAU+TAU)%TAU)/TAU*8);
 return Math.floor(((cycle%TAU+TAU)%TAU)/TAU*24)%24;
}

export function chargeFraction(heldSeconds,dragPeak,drawSeconds){
 return clamp(Math.max(heldSeconds/drawSeconds,dragPeak||0));
}

// Authentic forged PBR mythic weapons for each Rakshas archetype (zero neon cones).
export function buildRakshasWeapon(kind,actor){
 const materials=[],geometries=[];
 const trackGeo=g=>{geometries.push(g);return g};
 const trackMat=m=>{materials.push(m);return m};

 // Forged PBR metals & leather shared across the weapon
 const forgedSteel=trackMat(new T.MeshPhysicalMaterial({
  color:kind==='boss'?0x241d1c:0x3a3d42,metalness:.90,roughness:.30,
  clearcoat:.22,clearcoatRoughness:.35,envMapIntensity:1.6
 }));
 const darkIron=trackMat(new T.MeshStandardMaterial({
  color:0x1f1b1a,metalness:.82,roughness:.44,envMapIntensity:1.3
 }));
 const antiqueBronze=trackMat(new T.MeshPhysicalMaterial({
  color:kind==='boss'?0xc8923e:0xa87c42,metalness:.86,roughness:.36,
  clearcoat:.16,clearcoatRoughness:.40,envMapIntensity:1.5
 }));
 const leatherGrip=trackMat(new T.MeshStandardMaterial({
  color:0x2b1912,metalness:.05,roughness:.92
 }));
 const hornMat=trackMat(new T.MeshPhysicalMaterial({
  color:0x261d18,metalness:.08,roughness:.42,clearcoat:.30,clearcoatRoughness:.38
 }));
 const runeHex=kind==='scout'?0x6eff3a:kind==='guard'?0xa266ff:kind==='boss'?0xff4512:0xff7624;
 const runeInlay=trackMat(new T.MeshStandardMaterial({
  color:0x24120c,emissive:runeHex,emissiveIntensity:kind==='boss'?2.0:1.35,roughness:.32,metalness:.4
 }));
 const flareMat=trackMat(new T.MeshBasicMaterial({
  color:runeHex,transparent:true,opacity:0,depthWrite:false,blending:T.AdditiveBlending
 }));
 const weaponFlare=new T.Mesh(trackGeo(new T.OctahedronGeometry(.11,1)),flareMat);
 weaponFlare.visible=false;

 const addMesh=(parent,geo,mat,x=0,y=0,z=0,rx=0,ry=0,rz=0)=>{
  const m=new T.Mesh(trackGeo(geo),mat);
  m.position.set(x,y,z);m.rotation.set(rx,ry,rz);
  m.castShadow=true;m.receiveShadow=true;
  parent.add(m);return m;
 };

 const makeExtrude=(shape,depth=.018,bevel=.006)=>{
  const g=new T.ExtrudeGeometry(shape,{depth,bevelEnabled:true,bevelThickness:bevel,bevelSize:bevel*.85,bevelSegments:2,curveSegments:10});
  g.translate(0,0,-depth*.5);
  return g;
 };

 let mainWeapon=null,offWeapon=null;

 if(kind==='scout'&&actor.joints.handL){
  // Asura Recurve Horn Bow + nocked broadhead arrow
  const bowGrp=new T.Group();bowGrp.position.set(0,.04,.08);
  actor.joints.handL.add(bowGrp);mainWeapon=bowGrp;
  const curve=new T.CatmullRomCurve3([
   new T.Vector3(-.02,-.42,-.06),
   new T.Vector3(.02,-.32,.07),
   new T.Vector3(.01,-.16,.11),
   new T.Vector3(0,0,.08),
   new T.Vector3(.01,.16,.11),
   new T.Vector3(.02,.32,.07),
   new T.Vector3(-.02,.42,-.06),
  ]);
  addMesh(bowGrp,new T.TubeGeometry(curve,24,.019,8,false),hornMat);
  // Bronze riser & leather grip
  addMesh(bowGrp,new T.CylinderGeometry(.024,.024,.13,8),leatherGrip,0,0,.08);
  addMesh(bowGrp,new T.TorusGeometry(.025,.006,6,12),antiqueBronze,0,.065,.08,Math.PI/2);
  addMesh(bowGrp,new T.TorusGeometry(.025,.006,6,12),antiqueBronze,0,-.065,.08,Math.PI/2);
  // Bone siyah tips + taut sinew string
  addMesh(bowGrp,new T.ConeGeometry(.016,.065,6),antiqueBronze,-.02,.44,-.08,-Math.PI*.3);
  addMesh(bowGrp,new T.ConeGeometry(.016,.065,6),antiqueBronze,-.02,-.44,-.08,Math.PI*1.3);
  addMesh(bowGrp,new T.CylinderGeometry(.0035,.0035,.82,6),leatherGrip,-.02,0,-.06);
  // Nocked venom-forged arrow
  addMesh(bowGrp,new T.CylinderGeometry(.007,.007,.54,6),darkIron,0,0,.12,Math.PI/2);
  addMesh(bowGrp,new T.ConeGeometry(.020,.08,4),forgedSteel,0,0,.40,Math.PI/2);
  addMesh(bowGrp,new T.ConeGeometry(.011,.05,4),runeInlay,0,0,.42,Math.PI/2);
  weaponFlare.position.set(0,.02,.22);actor.joints.handR?.add(weaponFlare);
 }else if(kind==='guard'&&actor.joints.handR){
  // Armored Guard: Forged Temple Trishul (right) + Embossed Bronze Khetaka Shield (left)
  if(actor.joints.handL){
   const sh=new T.Group();sh.position.set(-.09,.04,.09);
   actor.joints.handL.add(sh);offWeapon=sh;
   // Domed octagonal iron buckler + hammered bronze rim + central boss & 4 studs
   addMesh(sh,new T.CylinderGeometry(.29,.34,.045,8),darkIron,0,0,0,Math.PI/2);
   addMesh(sh,new T.TorusGeometry(.31,.024,8,8),antiqueBronze,0,0,.022);
   addMesh(sh,new T.SphereGeometry(.095,12,8,0,TAU,0,Math.PI*.55),antiqueBronze,0,0,.025,Math.PI/2);
   addMesh(sh,new T.ConeGeometry(.028,.075,6),forgedSteel,0,0,.11,Math.PI/2);
   for(let i=0;i<4;i++){
    const a=i*Math.PI/2+Math.PI/4;
    addMesh(sh,new T.SphereGeometry(.024,8,6),antiqueBronze,Math.cos(a)*.19,Math.sin(a)*.19,.035);
   }
   addMesh(sh,new T.TorusGeometry(.14,.008,6,16),runeInlay,0,0,.032);
  }
  const tri=new T.Group();tri.position.set(0,.06,.12);tri.rotation.x=Math.PI*.14;
  actor.joints.handR.add(tri);mainWeapon=tri;
  // Forged iron shaft + leather grip + bronze bands + sculpted damaru collar
  addMesh(tri,new T.CylinderGeometry(.018,.022,1.18,8),darkIron,0,.16,0);
  addMesh(tri,new T.CylinderGeometry(.024,.024,.22,8),leatherGrip,0,-.08,0);
  for(const y of [-.20,.04,.46,.66])addMesh(tri,new T.TorusGeometry(.024,.007,6,12),antiqueBronze,0,y,0,Math.PI/2);
  addMesh(tri,new T.ConeGeometry(.026,.09,6),antiqueBronze,0,-.46,0,Math.PI);
  // Damaru / lotus bronze collar beneath prongs
  addMesh(tri,new T.CylinderGeometry(.052,.024,.065,8),antiqueBronze,0,.71,0);
  addMesh(tri,new T.CylinderGeometry(.024,.052,.065,8),antiqueBronze,0,.65,0);
  // Central beveled leaf-spear blade
  const cBlade=new T.Shape();
  cBlade.moveTo(0,0);cBlade.quadraticCurveTo(.048,.09,.028,.20);cBlade.lineTo(0,.34);
  cBlade.lineTo(-.028,.20);cBlade.quadraticCurveTo(-.048,.09,0,0);
  addMesh(tri,makeExtrude(cBlade,.016,.005),forgedSteel,0,.73,0);
  addMesh(tri,new T.BoxGeometry(.012,.22,.024),runeInlay,0,.86,0);
  // Sweeping curved outer Trishul prongs
  for(const s of [-1,1]){
   const prong=new T.Shape();
   prong.moveTo(0,0);
   prong.quadraticCurveTo(s*.13,.02,s*.16,.13);
   prong.quadraticCurveTo(s*.17,.22,s*.11,.29);
   prong.quadraticCurveTo(s*.12,.19,s*.10,.12);
   prong.quadraticCurveTo(s*.08,.05,0,.045);
   prong.closePath();
   addMesh(tri,makeExtrude(prong,.013,.004),forgedSteel,0,.72,0);
  }
  weaponFlare.position.set(0,.98,0);tri.add(weaponFlare);
 }else if(kind==='boss'&&actor.joints.handR){
  // Obsidian King: Colossal Royal Maha-Trishul (forged obsidian-steel + gilded bronze crescent)
  const tri=new T.Group();tri.position.set(0,.08,.14);tri.rotation.x=Math.PI*.12;
  actor.joints.handR.add(tri);mainWeapon=tri;
  addMesh(tri,new T.CylinderGeometry(.028,.034,1.48,10),darkIron,0,.22,0);
  addMesh(tri,new T.CylinderGeometry(.037,.037,.28,10),leatherGrip,0,-.06,0);
  for(const y of [-.22,.10,.56,.82])addMesh(tri,new T.TorusGeometry(.038,.010,8,14),antiqueBronze,0,y,0,Math.PI/2);
  addMesh(tri,new T.ConeGeometry(.038,.12,6),antiqueBronze,0,-.56,0,Math.PI);
  // Gilded lotus crown collar
  addMesh(tri,new T.CylinderGeometry(.078,.034,.085,10),antiqueBronze,0,.88,0);
  addMesh(tri,new T.CylinderGeometry(.034,.078,.085,10),antiqueBronze,0,.80,0);
  // Massive beveled central spearhead with molten forge spine
  const cBlade=new T.Shape();
  cBlade.moveTo(0,0);cBlade.quadraticCurveTo(.078,.12,.048,.28);cBlade.lineTo(0,.48);
  cBlade.lineTo(-.048,.28);cBlade.quadraticCurveTo(-.078,.12,0,0);
  addMesh(tri,makeExtrude(cBlade,.024,.008),forgedSteel,0,.90,0);
  addMesh(tri,new T.BoxGeometry(.018,.32,.034),runeInlay,0,1.08,0);
  // Sweeping jagged crescent outer blades
  for(const s of [-1,1]){
   const prong=new T.Shape();
   prong.moveTo(0,0);
   prong.quadraticCurveTo(s*.20,.02,s*.25,.18);
   prong.quadraticCurveTo(s*.26,.31,s*.16,.42);
   prong.quadraticCurveTo(s*.18,.26,s*.15,.16);
   prong.quadraticCurveTo(s*.12,.07,0,.065);
   prong.closePath();
   addMesh(tri,makeExtrude(prong,.020,.006),forgedSteel,0,.89,0);
   addMesh(tri,new T.SphereGeometry(.018,8,6),runeInlay,s*.16,.96,.012);
  }
  weaponFlare.position.set(0,1.26,0);tri.add(weaponFlare);
 }else if(actor.joints.handR){
  // Rakshas Warrior: Forged Curved Asura Khanda / Talwar War-Blade
  const bld=new T.Group();bld.position.set(0,.04,.12);bld.rotation.x=Math.PI*.35;
  actor.joints.handR.add(bld);mainWeapon=bld;
  // Leather-wrapped hilt + bronze pommel + curved horn crossguard
  addMesh(bld,new T.CylinderGeometry(.019,.021,.22,8),leatherGrip,0,-.03,0);
  addMesh(bld,new T.SphereGeometry(.032,8,6),antiqueBronze,0,-.15,0);
  addMesh(bld,new T.BoxGeometry(.16,.028,.042),antiqueBronze,0,.09,0);
  addMesh(bld,new T.ConeGeometry(.016,.055,5),antiqueBronze,-.085,.11,0,0,0,.55);
  addMesh(bld,new T.ConeGeometry(.016,.055,5),antiqueBronze,.085,.11,0,0,0,-.55);
  // Broad curved forged steel blade (Khanda/Scimitar silhouette)
  const sword=new T.Shape();
  sword.moveTo(-.026,0);
  sword.lineTo(.026,0);
  sword.quadraticCurveTo(.042,.26,.064,.48);
  sword.quadraticCurveTo(.048,.62,0,.70);
  sword.quadraticCurveTo(-.018,.54,-.012,.34);
  sword.quadraticCurveTo(-.022,.16,-.026,0);
  addMesh(bld,makeExtrude(sword,.014,.005),forgedSteel,0,.10,0);
  // Subtle molten rune groove along the forged spine
  addMesh(bld,new T.BoxGeometry(.010,.38,.020),runeInlay,.012,.34,0,0,0,-.06);
  weaponFlare.position.set(.02,.68,0);bld.add(weaponFlare);
 }

 return {mainWeapon,offWeapon,weaponFlare,materials,geometries};
}

// Multi-stage articulated Rakshas death choreography:
// Phase 1 (0..0.24): violent hit stagger & recoil
// Phase 2 (0.24..0.60): heavy knee-buckle collapse & ground slam
// Phase 3 (0.60..1.00): sprawled rest while dissolving into sacred ash & embers
export function poseDeath(actor,t,zone='body',seed=0){
 const j=actor.joints;
 const rot=(name,x=0,y=0,z=0)=>{if(j[name])j[name].rotation.set(-x,-y,-z)};
 const u=clamp(t,0,1);
 const dir=seed>=0?1:-1;
 const backward=zone==='head'||actor.kind==='boss';
 const stagger=Math.sin(clamp(u/.24)*Math.PI);
 const kneeDrop=clamp((u-.14)/.34);
 const kEase=kneeDrop*kneeDrop*(3-2*kneeDrop);
 const sprawl=clamp((u-.34)/.30);
 const sEase=sprawl*sprawl*(3-2*sprawl);

 // Root pitches backward (headshot/boss) or crumples forward onto knees then stone
 const rootPitch=backward?(-.26*stagger-1.36*sEase):(.22*stagger+.38*kEase+1.02*sEase);
 rot('root',rootPitch,dir*(.26*stagger+.22*sEase),dir*(.16*stagger+.28*sEase));
 rot('torso',backward?(-.36*stagger-.18*sEase):(.34*kEase+.22*sEase),dir*.24*stagger,dir*(.14*stagger+.18*sEase));
 rot('head',backward?(-.52*stagger-.24*sEase):(.32*kEase+.44*sEase),dir*.26*sEase,dir*(.34*stagger+.42*sEase));

 // Arms fling wide open on fatal blow, then go limp & splay on the floor
 for(const [side,sign] of [['L',-1],['R',1]]){
  const asym=side==='R'?1.08:.92;
  rot('upper'+side,(-.88*stagger-.35*kEase-(backward?.72:-.48)*sEase)*asym,sign*.24*stagger,sign*(.22+.78*stagger+.56*sEase));
  rot('fore'+side,-.35-.82*stagger-.42*sEase,0,sign*(.10+.18*sEase));
  rot('hand'+side,-.20-.25*sEase);
  // Knees buckle deeply during knee-drop, then settle limply
  rot('thigh'+side,(.58*kEase+(backward?-.18:.62)*sEase)*(side==='R'?1.05:.92),0,sign*(.08+.22*sEase));
  rot('shin'+side,(1.28*kEase+(backward?.35:.95)*sEase)*(side==='R'?.95:1.08));
  rot('foot'+side,-.34*kEase-.28*sEase);
 }
 rot('cloth',backward?.45*sEase:-.35*sEase,0,dir*.18*sEase);

 // Return vertical drop offset & ground-slam flag so game.js anchors body cleanly to arenaFloor
 const dropY=-(.28*kEase+.38*sEase);
 return {dropY,slammed:u>=.56};
}

// Ground the actual body, excluding HUD planes, shadows and detached weapons.
export function groundDeath(actor,floorY){
 actor.g.updateWorldMatrix(true,true);
 const bounds=actor.deathBounds??=new T.Box3();
 let lowest=Infinity;
 for(const mesh of actor.hitMeshes){
  if(!mesh.geometry.boundingBox)mesh.geometry.computeBoundingBox();
  bounds.copy(mesh.geometry.boundingBox).applyMatrix4(mesh.matrixWorld);
  lowest=Math.min(lowest,bounds.min.y);
 }
 const lift=Number.isFinite(lowest)?Math.max(0,floorY+.01-lowest):0;
 actor.g.position.y+=lift;
 if(lift)actor.g.updateWorldMatrix(true,true);
 return lift;
}
