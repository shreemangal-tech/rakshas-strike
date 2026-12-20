import * as T from './vendor/three.module.js';
// Original full-body artwork coordinate system; all parts share one texture.
// Polygons overlap at joints to preserve armor seams during articulation.
export const WIDTH=1024,HEIGHT=1536, WORLD_HEIGHT=2.02, UNIT=WORLD_HEIGHT/HEIGHT;
const ROOT=[512,768];
const P=(id,zone,pivot,parent,layer,polygon)=>({id,zone,pivot,parent,layer,polygon});
export const PARTS=[
 P('leftThigh','leg',[399,946],null,1,[[240,856],[514,821],[532,1099],[463,1252],[229,1260],[204,1072]]),
 P('rightThigh','leg',[626,946],null,1,[[492,828],[748,843],[807,1067],[786,1259],[548,1259],[500,1079]]),
 P('leftShin','leg',[358,1166],'leftThigh',2,[[229,1110],[482,1102],[495,1310],[465,1536],[195,1536],[190,1355]]),
 P('rightShin','leg',[651,1166],'rightThigh',2,[[557,1110],[789,1115],[810,1330],[854,1528],[533,1536],[510,1330]]),
 P('torso','body',[513,615],null,3,[[294,265],[371,229],[433,312],[608,312],[663,227],[741,280],[809,411],[735,556],[740,793],[765,1003],[694,1097],[597,1185],[532,1219],[470,1238],[411,1140],[331,1128],[250,1034],[275,816],[302,563],[213,432]]),
 P('leftUpper','arm',[286,379],null,4,[[247,213],[355,226],[398,349],[350,467],[308,625],[186,650],[132,525],[157,388],[174,284]]),
 P('rightUpper','arm',[737,397],null,4,[[655,231],[769,287],[879,376],[881,534],[850,650],[717,655],[677,517],[645,398]]),
 P('leftFore','arm',[232,555],'leftUpper',5,[[147,508],[297,505],[310,630],[270,718],[285,850],[252,929],[154,928],[101,836],[121,664]]),
 P('rightFore','arm',[785,567],'rightUpper',5,[[710,506],[863,509],[912,646],[911,844],[878,946],[786,946],[744,893],[749,752],[713,654]]),
 P('head','head',[511,316],null,6,[[327,0],[704,0],[701,216],[651,280],[612,321],[587,365],[443,365],[409,326],[356,281],[322,213]])
];
const baseGeometries=new Map();
const boundsOf=def=>{const xs=def.polygon.map(p=>p[0]),ys=def.polygon.map(p=>p[1]),x=Math.floor(Math.min(...xs)),y=Math.floor(Math.min(...ys));return{x,y,w:Math.ceil(Math.max(...xs))-x,h:Math.ceil(Math.max(...ys))-y}};
export function largestMask(alpha,w,h,threshold=85){
 const count=w*h,seen=new Uint8Array(count),queue=new Int32Array(count);let largest=[];
 for(let at=0;at<count;at++){if(seen[at]||alpha[at*4+3]<=threshold)continue;let head=0,tail=1;queue[0]=at;seen[at]=1;
  while(head<tail){const k=queue[head++],x=k%w,y=Math.floor(k/w);for(const n of [x>0?k-1:-1,x<w-1?k+1:-1,y>0?k-w:-1,y<h-1?k+w:-1]){if(n>=0&&!seen[n]&&alpha[n*4+3]>threshold){seen[n]=1;queue[tail++]=n}}}
  if(tail>largest.length)largest=queue.slice(0,tail);
 }
 const keep=new Uint8Array(count);
 for(const k of largest){const x=k%w,y=Math.floor(k/w);for(let j=-2;j<=2;j++)for(let i=-2;i<=2;i++){if(x+i>=0&&x+i<w&&y+j>=0&&y+j<h)keep[k+j*w+i]=1}}
 return keep;
}
export function prepareRigArt(image){
 const parts=new Map();
 for(const def of PARTS){const box=boundsOf(def),canvas=document.createElement('canvas');canvas.width=box.w;canvas.height=box.h;const ctx=canvas.getContext('2d',{willReadFrequently:true});
  ctx.beginPath();def.polygon.forEach(([x,y],i)=>i?ctx.lineTo(x-box.x,y-box.y):ctx.moveTo(x-box.x,y-box.y));ctx.closePath();ctx.clip();ctx.drawImage(image,-box.x,-box.y,WIDTH,HEIGHT);
  const data=ctx.getImageData(0,0,box.w,box.h),mask=largestMask(data.data,box.w,box.h);
  for(let i=0;i<mask.length;i++)if(!mask[i])data.data[i*4+3]=0;
  ctx.putImageData(data,0,0);
  const texture=new T.CanvasTexture(canvas);texture.colorSpace=T.SRGBColorSpace;
  const alphaCheck=uv=>{if(!uv)return false;const x=Math.max(0,Math.min(box.w-1,Math.floor(uv.x*box.w))),y=Math.max(0,Math.min(box.h-1,Math.floor((1-uv.y)*box.h)));return data.data[(y*box.w+x)*4+3]>90};
  parts.set(def.id,{box,canvas,texture,alphaCheck});
 }
 return parts;
}
export function setRigArt(rig,art){if(!art)return;for(const p of rig.pieces){p.art=art.get(p.def.id);p.mesh.material.map=p.art.texture;p.mesh.material.needsUpdate=true;p.mesh.userData.alphaCheck=p.art.alphaCheck}}
export function tintRig(rig,color,opacity=1){for(const p of rig.pieces){p.mesh.material.color.setHex(color);p.mesh.material.opacity=opacity}}

const xy=(x,y,p)=>new T.Vector2((x-p[0])*UNIT,(p[1]-y)*UNIT);
export function pieceGeometry(part){
 if(baseGeometries.has(part.id))return baseGeometries.get(part.id);
 const shape=new T.Shape(part.polygon.map(([x,y])=>xy(x,y,part.pivot))),g=new T.ShapeGeometry(shape);
 const pos=g.attributes.position,uv=g.attributes.uv,box=boundsOf(part);
 for(let i=0;i<pos.count;i++){const px=pos.getX(i)/UNIT+part.pivot[0],py=part.pivot[1]-pos.getY(i)/UNIT;uv.setXY(i,(px-box.x)/box.w,1-(py-box.y)/box.h)}
 uv.needsUpdate=true;baseGeometries.set(part.id,g);return g;
}
export function makeRig(parent,texture,alphaCheck,color=0xffffff){
 const root=new T.Group();root.position.set(0,.29,.06);parent.add(root);const joints={},pieces=[];
 const materials=[];
 for(const def of PARTS){
  const parentJoint=def.parent?joints[def.parent]:root,parentPivot=def.parent?PARTS.find(x=>x.id===def.parent).pivot:ROOT;
  const joint=new T.Group();joint.position.set((def.pivot[0]-parentPivot[0])*UNIT,(parentPivot[1]-def.pivot[1])*UNIT,0);parentJoint.add(joint);joints[def.id]=joint;
  const material=new T.MeshBasicMaterial({map:texture,color,transparent:true,alphaTest:.32,depthWrite:true,side:T.DoubleSide});materials.push(material);const mesh=new T.Mesh(pieceGeometry(def),material);mesh.position.z=def.layer*.006;mesh.userData.zone=def.zone;mesh.userData.part=def.id;mesh.userData.alphaCheck=alphaCheck;mesh.renderOrder=def.layer;joint.add(mesh);pieces.push({def,joint,mesh});
 }
 return {root,joints,pieces,materials,headDetached:false};
}
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
export function poseRig(rig,cycle,walk,attack,flinch=0,hitPart='',limp=0){
 const j=rig.joints,s=Math.sin(cycle),c=Math.cos(cycle),a=clamp(attack,0,1),w=clamp(walk,0,1),f=clamp(flinch,0,1);
 rig.root.rotation.z=s*.025*w+Math.sin(f*8)*.025*f;
 // Forearms bend at elbows; thighs and shins counter-swing. Opposite arm and leg move in opposite phases.
 j.torso.rotation.z=s*.035*w;
 j.torso.rotation.x=-a*.10;
 j.leftUpper.rotation.set(.46*s*w-a*1.00,0,-.11+.11*c*w-.21*a);
 j.rightUpper.rotation.set(-.46*s*w-a*1.00,0,.11-.11*c*w+.21*a);
 j.leftFore.rotation.x=-.20-Math.max(0,s)*.48*w-a*.40;
 j.rightFore.rotation.x=-.20-Math.max(0,-s)*.48*w-a*.40;
 j.leftFore.rotation.z=.08*Math.max(0,s)*w-.13*a;
 j.rightFore.rotation.z=-.08*Math.max(0,-s)*w+.13*a;
 j.leftThigh.rotation.set(-.43*s*w*(1-limp*.35),0,.045*Math.sin(cycle)*w);
 j.rightThigh.rotation.set(.43*s*w*(1-limp*.35),0,-.045*Math.sin(cycle)*w);
 j.leftShin.rotation.x=Math.max(0,s)*.62*w;
 j.rightShin.rotation.x=Math.max(0,-s)*.62*w;
 j.leftShin.rotation.z=-.08*Math.max(0,s)*w;
 j.rightShin.rotation.z=.08*Math.max(0,-s)*w;
 if(!rig.headDetached){j.head.rotation.set(-a*.13+Math.sin(cycle*2)*.035*w,0,-s*.023*w+(hitPart==='head'?f*.20:0))}
 if(hitPart&&j[hitPart]&&hitPart!=='head'){j[hitPart].rotation.x+=f*.40;j[hitPart].rotation.z+=f*(hitPart.startsWith('left')?-.18:.18)}
}
export function breakHead(rig,progress){
 // A fictional spirit avatar: its head/horn silhouette separates and fades into magic.
 const j=rig.joints.head;if(!rig.headDetached){rig.headDetached=true;rig.headStart=j.position.clone();rig.headRotation=j.rotation.clone()}
 const t=clamp(progress,0,1);j.position.copy(rig.headStart).add(new T.Vector3(.33*t,.55*t-.30*t*t,.18*t));j.rotation.z=rig.headRotation.z-.95*t;j.rotation.x=rig.headRotation.x+.35*t;
 j.visible=t<.72;
}
export function canvasRig(ctx,rig,image,project,filter='none',opacity=1){
 if(!image?.naturalWidth||!rig.root.visible)return;
 rig.root.updateWorldMatrix(true,true);
 for(const {def,mesh,joint,art} of rig.pieces){
  if(!joint.visible||!mesh.visible)continue;
  const [px,py]=def.pivot,z=mesh.position.z;
  const p=project(joint.localToWorld(new T.Vector3(0,0,z)));
  const dx=project(joint.localToWorld(new T.Vector3(100*UNIT,0,z)));
  const dy=project(joint.localToWorld(new T.Vector3(0,-100*UNIT,z)));
  if(!p||!dx||!dy)continue;
  const a=(dx.x-p.x)/100,b=(dx.y-p.y)/100,c=(dy.x-p.x)/100,d=(dy.y-p.y)/100;
  ctx.save();ctx.setTransform(a,b,c,d,p.x-a*px-c*py,p.y-b*px-d*py);
  ctx.globalAlpha=opacity;ctx.filter=filter;ctx.beginPath();
  for(let i=0;i<def.polygon.length;i++){const [x,y]=def.polygon[i];i?ctx.lineTo(x,y):ctx.moveTo(x,y)}
  ctx.closePath();ctx.clip();if(art)ctx.drawImage(art.canvas,art.box.x,art.box.y,art.box.w,art.box.h);else ctx.drawImage(image,0,0,WIDTH,HEIGHT);ctx.restore();
 }
}
