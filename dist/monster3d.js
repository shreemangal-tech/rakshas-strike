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
