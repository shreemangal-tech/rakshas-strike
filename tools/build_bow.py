"""Original physically rendered first-person bow fallback. Blender 4.x, no external model."""
import bpy, math, os, random
from mathutils import Vector, Quaternion
from math import sin,cos,pi
bpy.ops.object.select_all(action='SELECT');bpy.ops.object.delete(use_global=False)
ROOT=os.path.abspath(os.path.join(os.path.dirname(__file__),'..'));OUT=os.path.join(ROOT,'dist/assets/bow-frames');os.makedirs(OUT,exist_ok=True)
def B(p):return Vector((p[0],-p[2],p[1]))
def material(name,c,rough,metal=0,texture=None):
 m=bpy.data.materials.new(name);m.use_nodes=True;m.diffuse_color=(*c,1);n=m.node_tree.nodes;bs=n.get('Principled BSDF');bs.inputs['Base Color'].default_value=(*c,1);bs.inputs['Roughness'].default_value=rough;bs.inputs['Metallic'].default_value=metal
 if texture:
  tc=n.new('ShaderNodeTexCoord');tex=n.new('ShaderNodeTexImage');tex.image=bpy.data.images.load(os.path.join(ROOT,'tools/assets',texture+'.png'),check_existing=True);tex.projection='BOX';tex.projection_blend=.25;m.node_tree.links.new(tc.outputs['Generated'],tex.inputs['Vector'])
  mix=n.new('ShaderNodeMixRGB');mix.inputs[0].default_value=.42;mix.inputs[1].default_value=(*c,1);m.node_tree.links.new(tex.outputs['Color'],mix.inputs[2]);m.node_tree.links.new(mix.outputs[0],bs.inputs['Base Color'])
  bump=n.new('ShaderNodeBump');bump.inputs['Strength'].default_value=.42;bump.inputs['Distance'].default_value=.016;m.node_tree.links.new(tex.outputs['Color'],bump.inputs['Height']);m.node_tree.links.new(bump.outputs[0],bs.inputs['Normal'])
 return m
wood=material('dark laminated wood',(.19,.08,.026),.55,.05,'bone');dark=material('worn black grip',(.045,.028,.016),.84,0,'skin');brass=material('aged bronze',(.32,.19,.065),.43,.65,'iron');steel=material('forged steel',(.28,.30,.31),.36,.68,'iron');leather=material('brown leather archer bracer',(.075,.045,.022),.84,0,'skin');seam=material('leather stitch',(.23,.16,.10),.94);stringmat=material('bowstring',(.66,.55,.38),.8);fletch=material('dark red feathers',(.27,.06,.033),.9,0,'cloth')
rig=bpy.data.objects.new('bow rig',None);bpy.context.collection.objects.link(rig)
def put(o,m,parent=rig):o.parent=parent;o.data.materials.append(m);return o
def ell(name,p,s,m,parent=rig):
 bpy.ops.mesh.primitive_uv_sphere_add(segments=24,ring_count=14,location=B(p));o=bpy.context.object;o.name=name;o.scale=(s[0],s[2],s[1]);put(o,m,parent);[setattr(f,'use_smooth',True) for f in o.data.polygons];return o
def tube(name,pts,radii,m,parent=rig,n=12):
 verts=[];faces=[]
 for i,pt in enumerate(pts):
  p=B(pt);axis=(B(pts[min(i+1,len(pts)-1)])-B(pts[max(0,i-1)])).normalized();r=axis.cross(Vector((0,0,1)));r=r if r.length>.05 else axis.cross(Vector((1,0,0)));r.normalize();u=axis.cross(r).normalized()
  for j in range(n):a=j*2*pi/n;verts.append(p+(r*cos(a)+u*sin(a))*radii[i])
 for i in range(len(pts)-1):
  for j in range(n):faces.append((i*n+j,i*n+(j+1)%n,(i+1)*n+(j+1)%n,(i+1)*n+j))
 faces.append(tuple(reversed(range(n))));faces.append(tuple(range((len(pts)-1)*n,len(pts)*n)))
 me=bpy.data.meshes.new(name);me.from_pydata(verts,[],faces);me.update();o=bpy.data.objects.new(name,me);bpy.context.collection.objects.link(o);put(o,m,parent);[setattr(f,'use_smooth',True) for f in me.polygons];return o
def finger(parent,base,pts,r):
 p=[tuple(base[i]+q[i] for i in range(3)) for q in pts];tube('wrapped finger',p,r,dark,parent,10)
# detailed wrapped grip, four fingers clasping it, visible forearm cuff
tube('handle',[(0,-.17,-.07),(0,.075,-.07)],[.035,.035],dark)
for i in range(10):ell('grip band',(0,-.155+i*.023,-.07),(.038,.008,.037),brass if i in (0,9) else leather)
grip=bpy.data.objects.new('left hand',None);bpy.context.collection.objects.link(grip);grip.parent=rig;grip.location=B((-.045,-.067,-.015))
ell('palm',(-.023,-.013,.034),(.060,.082,.054),leather,grip)
for i in range(4):
 y=.045-i*.033
 finger(grip,(.006,y,-.017),[(0,0,.01),(.033,0,-.021),(.037,-.009,-.055),(.011,-.011,-.071)],[.019,.018,.015,.011])
finger(grip,(-.059,.037,-.005),[(0,0,0),(.013,.03,-.038),(.038,.019,-.063)],[.025,.019,.014])
tube('forearm leather', [(-.045,-.072,.065),(-.125,-.245,.255),(-.206,-.41,.43)],[.066,.091,.107],leather,grip,18)
for i in range(3):ell('brace strap',(-.106-i*.029,-.218-i*.05,.23+i*.065),(.085+i*.008,.024,.065),dark,grip)
# pull hand pinches nock; arm reaches inward from the near right shoulder
pull=bpy.data.objects.new('right string hand',None);bpy.context.collection.objects.link(pull);pull.parent=rig
ell('right glove palm',(.068,-.025,.043),(.061,.048,.064),leather,pull)
for i in range(3):
 finger(pull,(.024,-.027+i*.024,.006),[(0,0,0),(-.025,0,-.012),(-.035,0,.012),(-.02,0,.033)],[.014,.014,.012,.009])
finger(pull,(.044,.017,.027),[(0,0,0),(-.034,.021,-.018),(-.046,.005,-.025)],[.02,.015,.013])
tube('right wrist',[(.105,-.04,.07),(.21,-.14,.25),(.34,-.31,.45)],[.063,.078,.103],leather,pull,18)
# arrow modeled along local -Z, nock at positive Z.
arrow=bpy.data.objects.new('nocked arrow',None);bpy.context.collection.objects.link(arrow);arrow.parent=rig
tube('arrow shaft',[(0,0,0),(0,0,-.725)],[.007,.006],wood,arrow,9)
tube('arrow broadhead',[(0,0,-.72),(0,0,-.77),(0,0,-.82)],[.008,.025,.001],steel,arrow,4)
for i in range(3):
 a=i*2*pi/3
 vs=[B((cos(a)*r,sin(a)*r,z)) for r,z in [(0,-.035),(.045,-.045),(.041,-.135),(0,-.166)]]
 me=bpy.data.meshes.new('fletching');me.from_pydata(vs,[],[(0,1,2,3)]);me.update();o=bpy.data.objects.new('fletching',me);bpy.context.collection.objects.link(o);put(o,fletch,arrow);mod=o.modifiers.new('feather thickness','SOLIDIFY');mod.thickness=.002
# camera and physical lighting
scene=bpy.context.scene;scene.render.engine='CYCLES';scene.cycles.samples=12;scene.cycles.use_denoising=False;scene.cycles.max_bounces=4;scene.render.threads_mode='FIXED';scene.render.threads=6;scene.world.color=(.09,.09,.09)
scene.render.resolution_x=512;scene.render.resolution_y=512;scene.render.resolution_percentage=100;scene.render.film_transparent=True;scene.render.image_settings.file_format='PNG';scene.render.image_settings.color_mode='RGBA';scene.view_settings.view_transform='AgX';scene.view_settings.look='AgX - Medium High Contrast'
bpy.ops.object.camera_add(location=B((0,0,0)));cam=bpy.context.object;cam.rotation_euler=(B((0,0,-1))-cam.location).to_track_quat('-Z','Y').to_euler();cam.data.lens_unit='FOV';cam.data.angle=64*pi/180;scene.camera=cam
def area(p,power,c,size):
 bpy.ops.object.light_add(type='AREA',location=B(p));o=bpy.context.object;o.rotation_euler=(B((-.12,-.28,-1.2))-o.location).to_track_quat('-Z','Y').to_euler();o.data.energy=power;o.data.color=c;o.data.size=size
area((-1,1.3,.25),95,(1,.84,.67),1.1);area((1,0,-.5),60,(.68,.80,1),1.0);area((.1,.3,-2.4),130,(1,.70,.34),.8)
parts=[]
def flex(p,f):
 x,y,z=p;bend=(min(1,abs(y)/.65)**1.7)*f;return (x,y*(1-.07*bend),z+.11*bend)
def setpose(f,ready=True):
 global parts
 for o in parts:bpy.data.objects.remove(o,do_unlink=True)
 parts=[]
 for side in (-1,1):
  pts=[flex(p,f) for p in [(0,0,-.07),(-.028,side*.15,-.105),(-.036,side*.23,-.11),(.008,side*.43,-.03),(.083,side*.57,.10),(.12,side*.65,.08)]]
  parts.append(tube('recurved laminated limb',pts,[.033,.03,.027,.021,.016,.011],wood,rig,16))
  parts.append(tube('bronze ornamental limb spine',[(x+.021,y,z) for x,y,z in pts],[.006,.006,.005,.005,.004,.003],brass,rig,9))
  parts.append(ell('tip binding',pts[-1],(.018,.025,.018),brass))
 n=(.105-.06*f,.062,.10+.56*f);top=flex((.12,.65,.08),f);bottom=flex((.12,-.65,.08),f)
 if not ready:n=(.105,.062,.10)
 parts.append(tube('taut bow string',[top,n,bottom],[.0045,.004,.0045],stringmat,rig,10))
 arrow.location=B(n);arrow.hide_render=not ready
 for child in arrow.children:child.hide_render=not ready
 pull.location=B(n)
 for child in pull.children:child.hide_render=not ready
 # camera-space same 64-degree reference as game. Keep aim fixed while bow is lifted.
 hh=math.tan(32*pi/180)*1.28;position=(-hh*.50,-hh*(.48-f*.12),-1.28)
 rig.location=B(position);rig.scale=(min(.76,hh*.98),)*3
 # local forward is +Y in Blender, rotate to reticle at (0,0,-5) in game coords
 direction=(B((0,0,-5))-rig.location).normalized();roll=Quaternion((0,-1,0),-.31+.10*f);q=Vector((0,1,0)).rotation_difference(direction) @ roll
 for i in range(3):
  anchor=rig.location+q @ (B(n)*rig.scale.x);direction=(B((0,0,-5))-anchor).normalized();q=Vector((0,1,0)).rotation_difference(direction) @ roll
 rig.rotation_mode='QUATERNION';rig.rotation_quaternion=q
 bpy.context.view_layer.update()
for i in range(13):
 setpose(i/12);scene.render.filepath=os.path.join(OUT,'draw%02d.png'%i);bpy.ops.render.render(write_still=True);print('BOW',i,flush=True)
setpose(0,False);scene.render.filepath=os.path.join(OUT,'nock.png');bpy.ops.render.render(write_still=True)
