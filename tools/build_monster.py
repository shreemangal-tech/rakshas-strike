import bpy, math, os, json, random, sys
from mathutils import Vector, Matrix
from mathutils.noise import noise_vector
from math import sin, cos, pi
bpy.ops.object.select_all(action='SELECT'); bpy.ops.object.delete(use_global=False)
random.seed(8)
ROOT=os.path.abspath(os.path.join(os.path.dirname(__file__),'..'))
EXPORT=os.path.join(ROOT,'dist/assets')
os.makedirs(os.path.join(EXPORT,'monster-frames'),exist_ok=True)
def B(v):return Vector((v[0],-v[2],v[1]))
def T(v):return [round(v.x,5),round(v.z,5),round(-v.y,5)]
materials={};meta={}
def color(h): return tuple(int(h[i:i+2],16)/255 for i in (0,2,4))
def material(name,hex,rough=.65,metal=0,emit=0):
 c=color(hex);m=bpy.data.materials.new(name);m.diffuse_color=(*c,1);m.use_nodes=True;n=m.node_tree.nodes;bs=n.get('Principled BSDF')
 bs.inputs['Base Color'].default_value=(*c,1);bs.inputs['Roughness'].default_value=rough;bs.inputs['Metallic'].default_value=metal
 if emit:bs.inputs['Emission Color'].default_value=(*c,1);bs.inputs['Emission Strength'].default_value=emit
 elif name not in ('eye','pupil'):
  tex=n.new('ShaderNodeTexNoise');tex.inputs['Scale'].default_value=31;tex.inputs['Detail'].default_value=5;tex.inputs['Roughness'].default_value=.76
  ramp=n.new('ShaderNodeValToRGB');ramp.color_ramp.elements[0].position=.20;ramp.color_ramp.elements[0].color=(*(v*.31 for v in c),1);ramp.color_ramp.elements[1].position=.82;ramp.color_ramp.elements[1].color=(*(min(1,v*1.45) for v in c),1)
  bump=n.new('ShaderNodeBump');bump.inputs['Strength'].default_value=.60 if name.startswith('skin') else .36;bump.inputs['Distance'].default_value=.036
  m.node_tree.links.new(tex.outputs['Fac'],ramp.inputs[0]);m.node_tree.links.new(ramp.outputs[0],bs.inputs['Base Color']);m.node_tree.links.new(tex.outputs['Fac'],bump.inputs['Height']);m.node_tree.links.new(bump.outputs[0],bs.inputs['Normal'])
 # The original generated material atlas is used as image-mapped surface detail, not a character sprite.
 tile='skin' if name.startswith('skin') or name=='hair' else 'iron' if name in ('bronze','gold','iron') else 'cloth' if name.startswith('cloth') else 'bone' if name=='bone' else None
 path=os.path.join(ROOT,'tools','assets',tile+'.png') if tile else ''
 if tile and os.path.isfile(path):
  coord=n.new('ShaderNodeTexCoord');image=n.new('ShaderNodeTexImage');image.image=bpy.data.images.load(path,check_existing=True);image.projection='BOX';image.projection_blend=.22
  m.node_tree.links.new(coord.outputs['Generated'],image.inputs['Vector'])
  mix=n.new('ShaderNodeMixRGB');mix.blend_type='MIX';mix.inputs[0].default_value=.65 if name in ('skin','skinDark','iron','cloth','clothDark','bone') else .31
  mix.inputs[1].default_value=(*c,1);m.node_tree.links.new(image.outputs['Color'],mix.inputs[2]);m.node_tree.links.new(mix.outputs[0],bs.inputs['Base Color'])
  texbump=n.new('ShaderNodeBump');texbump.inputs['Strength'].default_value=.38;texbump.inputs['Distance'].default_value=.022;m.node_tree.links.new(image.outputs['Color'],texbump.inputs['Height']);m.node_tree.links.new(texbump.outputs[0],bs.inputs['Normal'])
 materials[name]=m;meta[name]={'color':int(hex,16),'roughness':rough,'metalness':metal,'emissive':int(hex,16) if emit else 0,'emissiveIntensity':emit}
 return m
material('skin','49433F',.83);material('skinDark','302E2C',.84);material('bronze','514235',.52,.65);material('gold','8E7044',.47,.76);material('iron','333638',.48,.65);material('cloth','632C28',.94);material('clothDark','352224',.94);material('bone','786C55',.72);material('hair','191B1A',.91);material('eye','FF8B20',.38,0,6);material('pupil','0E0B08',.6);material('jewel','C2581E',.35,.3,.75)
bones={};bone_meta={};objects=[]
def joint(name,pivot,parent=None):
 g=bpy.data.objects.new(name,None);bpy.context.collection.objects.link(g);g.location=B(pivot)
 if parent:g.parent=bones[parent];g.location=B([pivot[i]-bone_meta[parent]['pivot'][i] for i in range(3)])
 bones[name]=g;bone_meta[name]={'pivot':pivot,'parent':parent};return g
joint('root',[0,0,0]);joint('torso',[0,.12,0],'root');joint('head',[0,.71,0],'torso')
for side,sg in [('L',-1),('R',1)]:
 joint('upper'+side,[sg*.37,.47,0],'torso');joint('fore'+side,[sg*.47,.14,.015],'upper'+side);joint('hand'+side,[sg*.52,-.13,.035],'fore'+side)
 joint('thigh'+side,[sg*.16,-.075,0],'root');joint('shin'+side,[sg*.16,-.37,.01],'thigh'+side);joint('foot'+side,[sg*.16,-.64,.025],'shin'+side)
joint('cloth',[0,-.10,.152],'root')
bpy.context.view_layer.update()
def put(o,bone,mat,name):
 o.name=name;o.data.materials.clear();o.data.materials.append(materials[mat]);o.parent=bones[bone]
 # objects have been constructed world coordinates, preserve by localizing to joint
 inv=bones[bone].matrix_world.inverted();o.matrix_parent_inverse=inv
 # bpy parent assignment preserves local transform; inverse makes original coord world
 for p in o.data.polygons:p.use_smooth=True
 objects.append((o,bone,mat));return o
def uv(bone,mat,name,p,s,rot=None,segs=20,rings=12):
 bpy.ops.mesh.primitive_uv_sphere_add(segments=segs,ring_count=rings,radius=1,location=B(p));o=bpy.context.object;o.scale=(s[0],s[2],s[1]); 
 if rot:o.rotation_euler=rot
 return put(o,bone,mat,name)
def bevelbox(bone,mat,name,p,s,rot=None,bev=.025):
 bpy.ops.mesh.primitive_cube_add(size=1,location=B(p));o=bpy.context.object;o.scale=(s[0],s[2],s[1]);bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
 if rot:o.rotation_euler=rot
 mod=o.modifiers.new('rounded forged edges','BEVEL');mod.width=bev;mod.segments=2
 mod=o.modifiers.new('normals','WEIGHTED_NORMAL')
 return put(o,bone,mat,name)
def tube(bone,mat,name,points,radii,segments=12):
 ps=[B(p) for p in points];vs=[];fs=[]
 for i,p in enumerate(ps):
  axis=(ps[min(i+1,len(ps)-1)]-ps[max(0,i-1)]).normalized();rt=axis.cross(Vector((0,0,1)))
  if rt.length<.1:rt=axis.cross(Vector((1,0,0)))
  rt.normalize();up=axis.cross(rt).normalized()
  for j in range(segments):vs.append(p+radii[i]*(cos(j*2*pi/segments)*rt+sin(j*2*pi/segments)*up))
 for i in range(len(ps)-1):
  for j in range(segments):fs.append((i*segments+j,i*segments+(j+1)%segments,(i+1)*segments+(j+1)%segments,(i+1)*segments+j))
 fs.extend([tuple(reversed(tuple(range(segments)))),tuple(range((len(ps)-1)*segments,len(ps)*segments))])
 me=bpy.data.meshes.new(name);me.from_pydata(vs,[],fs);me.update();o=bpy.data.objects.new(name,me);bpy.context.collection.objects.link(o)
 return put(o,bone,mat,name)
def chain_rings(bone,mat,p,r,w=.012):
 bpy.ops.mesh.primitive_torus_add(major_segments=18,minor_segments=7,location=B(p),major_radius=r,minor_radius=w);return put(bpy.context.object,bone,mat,'ring')
def plate(bone,mat,name,verts,thickness=.025,bevel=.012):
 me=bpy.data.meshes.new(name);me.from_pydata([B(v) for v in verts],[],[tuple(range(len(verts)))]);me.update();o=bpy.data.objects.new(name,me);bpy.context.collection.objects.link(o)
 so=o.modifiers.new('forged thickness','SOLIDIFY');so.thickness=thickness
 be=o.modifiers.new('bezel','BEVEL');be.width=bevel;be.segments=2
 return put(o,bone,mat,name)
# Layered anatomy, sculpted rather than a flat card.
uv('root','skinDark','pelvis',(0,-.055,0),(.27,.22,.19))
uv('torso','skin','rib cage',(0,.34,0),(.355,.375,.218))
uv('torso','skin','abdomen',(0,.08,.025),(.248,.25,.188))
uv('torso','skinDark','upper back',(0,.36,-.10),(.32,.29,.12))
for sg in (-1,1):
 uv('torso','skin','pectoral',(sg*.165,.40,.146),(.198,.143,.106))
 uv('torso','skinDark','oblique',(sg*.209,.10,.11),(.075,.22,.095))
 for row in range(3):
  uv('torso','skin','abdominal plate',(sg*.083,.24-row*.125,.177),(.091,.068,.053))
# Forged, ribbed chest harness and scalloped waist armour. Each facet follows the torso.
for sg in (-1,1):
 plate('torso','iron','breastplate shell',[(sg*.018,.535,.205),(sg*.17,.572,.192),(sg*.315,.473,.14),(sg*.306,.322,.175),(sg*.19,.233,.24),(sg*.02,.268,.254)],.055,.018)
 plate('torso','bronze','chest rib',[(sg*.026,.509,.266),(sg*.159,.540,.249),(sg*.28,.48,.194),(sg*.22,.462,.243),(sg*.126,.434,.278),(sg*.024,.422,.285)],.012,.006)
 tube('torso','gold','breastplate engraving',[(sg*.028,.505,.285),(sg*.125,.51,.28),(sg*.224,.481,.245),(sg*.27,.43,.222)],[.008,.009,.009,.004],8)
 for i in range(4):
  y=.222-i*.074
  plate('torso','iron','overlapping abdomen lamella',[(sg*.012,y,.246),(sg*.135,y+.012,.234),(sg*.234,y+.031,.144),(sg*.204,y-.047,.167),(sg*.102,y-.063,.244),(sg*.014,y-.05,.258)],.028,.009)
  tube('torso','bronze','lamella edge',[(sg*.02,y-.04,.282),(sg*.11,y-.052,.26),(sg*.214,y-.032,.178)],[.007,.009,.006],8)
 # cross-body fastening strap and tiny rivets
 for i in range(5):
  uv('torso','bronze','studded fastening',(sg*(.092+i*.036),.509-i*.037,.277-i*.014),(.012,.012,.006),segs=10,rings=7)
# Pointed sternum ridge, glowing gem framed by aged dark iron (no smooth big ornament).
plate('torso','bronze','sternum crest',[(-.045,.53,.28),(0,.581,.27),(.045,.53,.28),(.038,.31,.292),(0,.25,.30),(-.038,.31,.292)],.018,.01)
plate('torso','jewel','ember inlay',[(-.016,.448,.31),(0,.487,.31),(.016,.448,.31),(0,.393,.316)],.007,.002)
# neck and armor collar
uv('torso','skinDark','neck',(0,.64,-.01),(.143,.16,.135))
uv('root','iron','belt',(0,-.089,0),(.294,.088,.215))
for y in [-.045,-.133]:
 chain_rings('root','gold',(0,y,.0),.245,.013)
plate('root','bronze','waist buckle',[(-.10,-.035,.226),(0,.005,.25),(.10,-.035,.226),(.085,-.16,.242),(0,-.20,.25),(-.085,-.16,.242)],.042)
uv('root','jewel','belt gem',(0,-.082,.275),(.045,.057,.021))
# cloth hanging in layered tapered panels (deform with motion)
for sg in (-1,1):
 plate('cloth','clothDark','side cloth',[(sg*.04,-.13,.215),(sg*.25,-.135,.162),(sg*.26,-.34,.179),(sg*.17,-.39,.184),(sg*.11,-.43,.204)],.025)
 plate('cloth','gold','cloth trim',[(sg*.24,-.15,.181),(sg*.25,-.15,.182),(sg*.26,-.338,.183),(sg*.24,-.35,.185)],.008,.003)
plate('cloth','cloth','front tabard',[(-.145,-.13,.229),(.145,-.13,.229),(.12,-.41,.242),(.043,-.43,.222),(0,-.46,.23),(-.055,-.43,.245),(-.12,-.39,.208)],.035)
plate('cloth','gold','tabard center emblem',[(-.034,-.25,.26),(0,-.20,.26),(.034,-.25,.26),(0,-.33,.26)],.009,.006)
# head: defined cheek/jaw, socket, nose, crown and curved horns
uv('head','skin','cranium',(0,.875,-.008),(.174,.196,.158))
uv('head','skinDark','jaw',(0,.755,.081),(.146,.132,.132))
uv('head','skin','chin',(0,.708,.105),(.084,.055,.081))
uv('head','skinDark','mouth',(0,.751,.191),(.108,.034,.025))
uv('head','skin','nose bridge',(0,.866,.159),(.031,.098,.051));uv('head','skin','nose tip',(0,.823,.194),(.046,.027,.037));uv('head','skinDark','nostril L',(-.029,.816,.222),(.017,.010,.006));uv('head','skinDark','nostril R',(.029,.816,.222),(.017,.010,.006))
uv('head','hair','top hair',(0,1.022,-.045),(.187,.088,.154))
uv('head','hair','back hair',(0,.875,-.12),(.225,.21,.115))
for sg in (-1,1):
 uv('head','skin','cheek',(sg*.112,.815,.137),(.069,.072,.054))
 uv('head','skinDark','eye socket',(sg*.069,.901,.155),(.063,.029,.035))
 uv('head','eye','amber eye',(sg*.069,.90,.207),(.035,.014,.009),segs=16,rings=10)
 uv('head','pupil','slit',(sg*.069,.9,.215),(.004,.010,.002),segs=12,rings=8)
 tube('head','skin','brow ridge',[(sg*.015,.909,.181),(sg*.062,.938,.157),(sg*.12,.949,.125),(sg*.16,.923,.101)],[.028,.035,.034,.024],12)
 tube('head','bone','upcurved fang',[(sg*.09,.727,.171),(sg*.123,.749,.205),(sg*.14,.795,.228),(sg*.131,.83,.239)],[.026,.021,.012,.0015],10)
 tube('head','skinDark','pointed ear',[(sg*.143,.855,-.015),(sg*.195,.887,-.012),(sg*.26,.93,-.04)],[.065,.051,.005],10)
 # larger spiral horns with several curved radii
 pts=[(sg*.13,.993,-.027),(sg*.199,1.056,-.056),(sg*.26,1.095,-.085),(sg*.314,1.161,-.106),(sg*.318,1.224,-.13),(sg*.281,1.294,-.08)]
 tube('head','bone','swept horn',pts,[.079,.065,.054,.041,.022,.003],16)
 for i in range(3):
  t=pts[i];uv('head','gold' if i==0 else 'skinDark','horn ridge',t,(.076-i*.014,.04,.068-i*.012))
 # beard and hair strands
 for i in range(3):
  tube('head','hair','braided beard',[(sg*(.03+.04*i),.745,.147),(sg*(.04+.045*i),.678,.141),(sg*(.04+.035*i),.623+i*.014,.09)],[.028,.021,.003],8)
for sg in (-1,1):
 for i in range(10):
  a=i/9; x=sg*(.11+a*.10);y=.983-a*.04; z=-.105-.05*sin(i*1.1)
  tube('head','hair','matted mane',[(x,y,z),(x+sg*.04,.84,z-.045),(x+sg*.045,.72+.035*sin(i),z+.025),(x+sg*.07,.64+.06*cos(i),z+.045)],[.033,.036,.022,.002],8)
 for i in range(4):
  tube('head','bone','horn striation',[(sg*(.164+i*.028),1.02+i*.025,-.024-i*.014),(sg*(.182+i*.028),1.01+i*.025,.027-i*.014)],[.009,.004],8)
plate('head','bronze','crown band',[(-.174,.992,.115),(-.10,1.045,.135),(0,1.015,.18),(.10,1.045,.135),(.174,.992,.115),(0,.970,.194)],.026)
uv('head','jewel','forehead jewel',(0,1.012,.201),(.035,.045,.015))
# arms and independently articulated lower limbs
for sg,side in [(-1,'L'),(1,'R')]:
 u='upper'+side;f='fore'+side;h='hand'+side;th='thigh'+side;sh='shin'+side;fo='foot'+side
 uv(u,'skin','deltoid',(sg*.377,.425,0),(.151,.173,.153))
 uv(u,'skin','bicep',(sg*.435,.275,.053),(.121,.184,.12),segs=18)
 uv(u,'skinDark','tricep',(sg*.428,.289,-.058),(.12,.175,.086))
 uv(u,'skinDark','elbow',(sg*.467,.149,.014),(.115,.104,.115))
 # layered shoulder plates with ornate ridge, moving with upper arm
 for i in range(3):
  y=.535-i*.087;x=sg*(.37+i*.036);w=.194-i*.025
  plate(u,'iron','forged angular shoulder',[(x-sg*w,y-.04,-.12),(x-sg*w*.5,y+.065,.055),(x,y+.09,.11),(x+sg*w,y+.035,.045),(x+sg*w*1.05,y-.06,.142),(x,y-.075,.201),(x-sg*w*.8,y-.06,.15)],.048,.014)
  tube(u,'bronze','shoulder rim',[(x-sg*w*.8,y-.06,.17),(x,y-.077,.22),(x+sg*w*1.05,y-.06,.16)],[.011,.013,.009],8)
 for i in range(2):
  tube(u,'bone','shoulder thorn',[(sg*(.42+.045*i),.527-i*.05,-.028),(sg*(.47+.055*i),.63-i*.025,-.037),(sg*(.50+.06*i),.68-i*.025,-.048)],[.051,.033,.003],10)
 uv(f,'skin','forearm',(sg*.493,.015,.029),(.116,.177,.109))
 plate(f,'iron','forged vambrace',[(sg*.395,.097,.117),(sg*.48,.128,.164),(sg*.595,.076,.116),(sg*.62,-.081,.086),(sg*.512,-.127,.159),(sg*.409,-.10,.13)],.044,.016)
 for y in (-.10,.05):uv(f,'gold','bracer trim',(sg*.506,y,.034),(.128,.024,.125))
 uv(f,'jewel','bracer gem',(sg*.515,-.015,.152),(.025,.035,.013))
 uv(h,'skinDark','palm',(sg*.525,-.186,.06),(.105,.118,.079))
 for i in range(4):
  x=sg*.525+(i-1.5)*.037;y=-.245-abs(i-1.5)*.01
  tube(h,'skin','finger',[(x,y,.066),(x+sg*.006,y-.058,.082),(x+sg*.004,y-.089,.122)],[.027,.022,.015],8)
  tube(h,'bone','claw',[(x+sg*.004,y-.089,.12),(x+sg*.005,y-.112,.142),(x+sg*.002,y-.102,.165)],[.017,.010,.002],8)
 tube(h,'skin','thumb',[(sg*.46,-.17,.085),(sg*.44,-.23,.12),(sg*.46,-.25,.135)],[.045,.029,.022],8)
 # legs sturdy leather/armor, joints hidden by curved knee guards
 uv(th,'skinDark','thigh',(sg*.164,-.235,0),(.153,.218,.157))
 uv(th,'clothDark','trouser',(sg*.16,-.199,.008),(.157,.183,.164))
 uv(th,'iron','cuisses',(sg*.168,-.207,.09),(.123,.142,.089))
 uv(th,'gold','thigh ridge',(sg*.168,-.17,.164),(.115,.027,.025))
 uv(sh,'skinDark','calf',(sg*.16,-.505,.002),(.119,.196,.123))
 uv(sh,'iron','greave',(sg*.161,-.51,.062),(.121,.148,.102))
 uv(sh,'bronze','knee guard',(sg*.16,-.362,.098),(.142,.107,.078))
 uv(sh,'gold','knee crest',(sg*.16,-.353,.161),(.081,.068,.025))
 for z in [-.44,-.56]:uv(sh,'gold','greave band',(sg*.162,z,.048),(.125,.021,.125))
 uv(fo,'iron','boot',(sg*.16,-.677,.072),(.117,.053,.173))
 uv(fo,'bronze','boot toe',(sg*.16,-.674,.174),(.105,.048,.078))
 bevelbox(fo,'hair','sole',(sg*.16,-.722,.073),(.235,.031,.34),bev=.012)
 # front trim
 plate(sh,'gold','greave point',[(sg*.16-.03,-.41,.154),(sg*.16+.03,-.41,.154),(sg*.16,-.605,.143)],.012,.006)
# Merge anatomical features of the same bone into continuous sculpted surfaces.
def fuse_skin(bone):
 parts=[(o,b,m) for o,b,m in objects if b==bone and (m=='skin' or (m=='skinDark' and any(key in o.name for key in ['pelvis','upper back','oblique','neck','elbow','tricep','palm','jaw'])))]
 if len(parts)<2:return
 bpy.ops.object.select_all(action='DESELECT')
 # mesh coordinates in the rest pose; parent transforms applied before joining
 for o,b,m in parts:
  world=o.matrix_world.copy();o.parent=None;o.matrix_world=world;o.select_set(True)
 bpy.context.view_layer.objects.active=parts[0][0]
 bpy.ops.object.join();o=bpy.context.object
 bpy.ops.object.transform_apply(location=False,rotation=True,scale=True)
 o.data.remesh_voxel_size=.0125 if bone=='head' else .019
 bpy.ops.object.voxel_remesh()
 smooth=o.modifiers.new('organic blend','SMOOTH');smooth.factor=.80;smooth.iterations=4
 bpy.ops.object.modifier_apply(modifier=smooth.name)
 # Fine organic sculpting; deterministic furrows, irregular pores, weathering.
 for v in o.data.vertices:
  q=o.matrix_world @ v.co
  ns=noise_vector((q.x*21,q.y*21,q.z*21))[0]
  v.co+=v.normal*(ns*.0075+noise_vector((q.x*73,q.y*73,q.z*73))[1]*.0028)
 dec=o.modifiers.new('mobile silhouette detail','DECIMATE');dec.ratio=.72
 bpy.ops.object.modifier_apply(modifier=dec.name)
 for part in parts:objects.remove(part)
 put(o,bone,'skin','continuous sculpt '+bone)
for key in list(bones):fuse_skin(key)
# Re-proportion the entire rest mesh and joints together, not just scales.
# Longer legs, leaner torso, smaller face. Exact world height remains 2.04 metres.
def height_map(y):
 knots=[(-.74,-.74),(-.64,-.63),(-.37,-.255),(-.075,.09),(.12,.235),(.47,.54),(.71,.735),(1.03,1.035),(1.30,1.30)]
 for (a,b),(c,d) in zip(knots,knots[1:]):
  if y<=c:return b+(y-a)/(c-a)*(d-b)
 return y
def proportion(p):
 x,y,z=p
 body=1.0 if y<.1 else .94
 if .715<y<1.08:body=.91
 return (x*body,height_map(y),z*(.96 if y>.1 else 1))
bpy.context.view_layer.update()
# Freeze all evaluated meshes in their original world rest pose before altering joints.
rebuilt=[]
for o,b,m in objects:
 ev=o.evaluated_get(bpy.context.evaluated_depsgraph_get());me=ev.to_mesh();vs=[B(proportion(T(ev.matrix_world @ v.co))) for v in me.vertices];fs=[list(f.vertices) for f in me.polygons];ev.to_mesh_clear()
 new=bpy.data.meshes.new(o.name+' proportioned');new.from_pydata(vs,[],fs);new.update()
 name=o.name;bpy.data.objects.remove(o,do_unlink=True);obj=bpy.data.objects.new(name,new);bpy.context.collection.objects.link(obj);rebuilt.append((obj,b,m))
objects=[]
for name,meta_ in bone_meta.items():meta_['pivot']=list(proportion(meta_['pivot']))
for name,meta_ in bone_meta.items():
 p=meta_['pivot'];par=meta_['parent'];bones[name].location=B([p[i]-bone_meta[par]['pivot'][i] for i in range(3)] if par else p)
bpy.context.view_layer.update()
for o,b,m in rebuilt:put(o,b,m,o.name)
bpy.context.view_layer.update()
def pose(cycle,walk,attack=0,hit=0):
 for g in bones.values():g.rotation_euler=(0,0,0)
 s=sin(cycle);c=cos(cycle)
 # Convert Three-style X rotations into Blender x negative (front faces -Y).
 def rot(name,x=0,y=0,z=0):bones[name].rotation_euler=(-x,z,-y)
 rot('root',0,.065*s*walk,.022*s*walk)
 rot('torso',.09*walk-.31*attack,.13*s*walk+.20*attack,-.077*s*walk+.13*hit+.022*s*(1-walk)*(1-attack))
 rot('head',-.025*walk+.16*attack,-.035*s*walk,.025*s*walk-.17*hit)
 for side,phase,sign in [('L',1,-1),('R',-1,1)]:
  t=s*phase;armAttack=attack*(1 if side=='R' else .64)
  rot('upper'+side,-.73*t*walk-1.24*armAttack-.10*(1-walk)*(1-attack),sign*.10*t*walk,sign*(.12+.10*max(0,t)*walk+.25*armAttack+.04*c*(1-walk)*(1-attack)))
  rot('fore'+side,-.18-.74*max(0,t)*walk-.67*armAttack-.12*(1-walk)*(1-attack),0,sign*(.04+.05*max(0,-t)*walk))
  rot('hand'+side,-.12-.15*armAttack)
  rot('thigh'+side,.70*t*walk+(-.16 if side=='R' else .10)*attack);rot('shin'+side,max(0,-t)*1.05*walk+.19*attack);rot('foot'+side,-.28*t*walk-.20*max(0,-t)*walk-.09*attack)
 rot('cloth',-.15*s*walk,0,.09*c*walk)
 bpy.context.view_layer.update()
# Front-projected high-detail concept texture baked onto the original animated joints.
# Keep the actual three-dimensional surface, position, normals, and collision geometry.
front_path=os.path.join(ROOT,'tools','assets','front.png')
if os.path.exists(front_path):
 front_image=bpy.data.images.load(front_path,check_existing=True)
 for name,ma in materials.items():
  if name in ('eye','pupil','jewel'):continue
  nd=ma.node_tree.nodes;links=ma.node_tree.links;bs=nd.get('Principled BSDF')
  previous=bs.inputs['Base Color'].links[0].from_socket if bs.inputs['Base Color'].is_linked else None
  uvnode=nd.new('ShaderNodeUVMap');uvnode.uv_map='frontUV'
  tex=nd.new('ShaderNodeTexImage');tex.image=front_image;tex.extension='CLIP';links.new(uvnode.outputs['UV'],tex.inputs['Vector'])
  attr=nd.new('ShaderNodeAttribute');attr.attribute_name='frontMask'
  alpha=nd.new('ShaderNodeMath');alpha.operation='MULTIPLY';links.new(attr.outputs['Fac'],alpha.inputs[0]);links.new(tex.outputs['Alpha'],alpha.inputs[1])
  mix=nd.new('ShaderNodeMixRGB');links.new(alpha.outputs[0],mix.inputs[0])
  if previous:links.new(previous,mix.inputs[1])
  else:mix.inputs[1].default_value=bs.inputs['Base Color'].default_value
  links.new(tex.outputs['Color'],mix.inputs[2]);links.new(mix.outputs[0],bs.inputs['Base Color']);links.new(mix.outputs[0],bs.inputs['Emission Color']);bs.inputs['Emission Strength'].default_value=.16
 pose(0,0);bpy.context.view_layer.update()
 for o,b,m in objects:
  me=o.data;layer=me.uv_layers.new(name='frontUV');attr=me.attributes.new(name='frontMask',type='FLOAT',domain='POINT');normalM=o.matrix_world.to_3x3().inverted().transposed()
  coords=[]
  for v in me.vertices:
   q=T(o.matrix_world@v.co);n=T((normalM@v.normal).normalized());u=.5+q[0]/(2.55*.75);vv=.5+(q[1]-.30)/2.55
   mask=max(0,min(1,(n[2]+.04)/.58)) if m not in ('eye','pupil','jewel') else 0
   # Slightly wider/longer generated mask than the render; project at matching center.
   coords.append((u,vv));attr.data[v.index].value=mask
  for loop in me.loops:layer.data[loop.index].uv=coords[loop.vertex_index]
 for g in bones.values():g.rotation_euler=(0,0,0)
 bpy.context.view_layer.update()
# Export animated bone hierarchy and mesh buffers in joint-local space merged per material.
deps=bpy.context.evaluated_depsgraph_get();out={}
for o,b,m in objects:
 ev=o.evaluated_get(deps);mesh=ev.to_mesh();mesh.calc_loop_triangles();trans=bones[b].matrix_world.inverted()@ev.matrix_world
 key=(b,m)
 if key not in out:out[key]={'bone':b,'material':m,'p':[],'n':[],'shade':[],'front':[],'frontMask':[],'i':[]}
 a=out[key];offset=len(a['p'])//3;nm=trans.to_3x3().inverted().transposed()
 uvs={}
 if mesh.uv_layers.get('frontUV'):
  uv=mesh.uv_layers['frontUV'];uvs={l.vertex_index:tuple(uv.data[l.index].uv) for l in mesh.loops}
 mask=mesh.attributes.get('frontMask')
 for v in mesh.vertices:
  a['front']+=list(uvs.get(v.index,(0,0)));a['frontMask'].append(round(mask.data[v.index].value,3) if mask else 0)
  p=trans@v.co;norm=(nm@v.normal).normalized();a['p']+=T(p);a['n']+=T(norm)
  noise=noise_vector((p.x*35,p.y*35,p.z*35))[0];a['shade'].append(round(max(.68,min(1.16,.86+noise*.39)),3))
 for tri in mesh.loop_triangles:a['i'] += [offset+i for i in tri.vertices]
 ev.to_mesh_clear()
data={'bones':bone_meta,'materials':meta,'meshes':list(out.values()),'extents':[-.74,1.30]}
if not os.environ.get('RS_ATLAS_ONLY'):
 with open(os.path.join(EXPORT,'rakshas3d.json'),'w') as f:json.dump(data,f,separators=(',',':'))
print('EXPORTED',len(out),sum(len(a['p'])//3 for a in out.values()),flush=True)
# Art pipeline renders actual model to animation frames for devices without WebGL.
scene=bpy.context.scene
scene.render.engine='CYCLES' if os.environ.get('RS_RENDER','cycles')=='cycles' else 'BLENDER_WORKBENCH'
scene.render.resolution_x=384;scene.render.resolution_y=512;scene.render.resolution_percentage=int(os.environ.get('RS_RENDER_SCALE','100'));scene.render.film_transparent=True
scene.render.image_settings.file_format='PNG';scene.render.image_settings.color_mode='RGBA'
scene.render.threads_mode='FIXED';scene.render.threads=6
if scene.render.engine=='CYCLES':
 scene.cycles.samples=int(os.environ.get('RS_SAMPLES','12'));scene.cycles.use_denoising=False;scene.cycles.max_bounces=4;scene.cycles.diffuse_bounces=2;scene.cycles.glossy_bounces=2
 scene.world.color=(.07,.07,.07)
 def area(p,target,power,col,size):
  bpy.ops.object.light_add(type='AREA',location=B(p));o=bpy.context.object;o.rotation_euler=(B(target)-o.location).to_track_quat('-Z','Y').to_euler();o.data.energy=power;o.data.color=col;o.data.shape='DISK';o.data.size=size
 area((-3,3.5,4),(0,.30,0),520,(1,.83,.66),3)
 area((3,1.6,2),(0,.3,0),170,(.56,.70,1),2.4)
 area((1,2.5,-3),(0,.4,0),700,(1,.39,.15),2.3)
 scene.view_settings.view_transform='AgX';scene.view_settings.look='AgX - Medium High Contrast';scene.view_settings.exposure=-.15
else:
 sh=scene.display.shading;sh.light='STUDIO';sh.studiolight_rotate_z=.38;sh.color_type='MATERIAL';sh.show_shadows=True;sh.show_cavity=True;sh.cavity_type='BOTH';sh.curvature_ridge_factor=2;sh.curvature_valley_factor=1.5;sh.show_object_outline=False;sh.show_specular_highlight=False
 scene.view_settings.view_transform='AgX'
bpy.ops.object.camera_add(location=B((1.05,.42,6)));cam=bpy.context.object;cam.rotation_euler=(B((0,.30,0))-cam.location).to_track_quat('-Z','Y').to_euler();cam.data.type='ORTHO';cam.data.ortho_scale=2.55;scene.camera=cam

frames=[]
for i in range(24):frames.append(('walk%02d'%i,2*pi*i/24,1,0,0))
frames.append(('idle',0,0,0,0))
for i in range(1,9):frames.append(('attack%02d'%i,0,0,i/8,0))
for i in range(1,5):frames.append(('hit%02d'%i,0,0,0,i/4))
for i in range(8):frames.append(('guard%02d'%i,2*pi*i/8,.24,0,0))
if os.environ.get('RS_ONE_FRAME'):frames=[('idle',0,0,0,0)]
for name,cycle,w,a,h in frames:
 pose(cycle,w,a,h)
 scene.render.filepath=os.path.join(EXPORT,'monster-frames',name+'.png');bpy.ops.render.render(write_still=True)
 print('FRAME',name,flush=True)
