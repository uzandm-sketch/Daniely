"""Blender 4.3 product render source. Run blender -b -t 4 -P scripts/render-hidden-halo.py -- CUT [test]."""
import bpy, math, sys, pathlib, tempfile
from mathutils import Vector
from math import sin, cos, pi, sqrt
from PIL import Image
root=pathlib.Path(__file__).resolve().parents[1]
args=sys.argv[sys.argv.index('--')+1:]
cut=args[0]; test='test' in args
bpy.ops.object.select_all(action='SELECT'); bpy.ops.object.delete(use_global=False)
sc=bpy.context.scene; sc.render.engine='CYCLES'; sc.cycles.samples=21 if not test else 16
sc.cycles.use_denoising=False; sc.cycles.adaptive_threshold=.045
sc.cycles.max_bounces=12; sc.cycles.transmission_bounces=9; sc.cycles.transparent_max_bounces=8
sc.render.resolution_x=sc.render.resolution_y=540 if not test else 500
sc.render.resolution_percentage=100
sc.render.image_settings.file_format='PNG'
sc.cycles.sample_clamp_indirect=4; sc.view_settings.view_transform='AgX'; sc.view_settings.look='AgX - Medium High Contrast'
def pmat(name,color,metal,rough):
 m=bpy.data.materials.new(name);m.use_nodes=True
 n=m.node_tree.nodes.get('Principled BSDF'); n.inputs['Base Color'].default_value=(*color,1);n.inputs['Metallic'].default_value=metal;n.inputs['Roughness'].default_value=rough
 return m
metals={k:pmat(k,c,1,.145) for k,c in {'yellow':(.94,.715,.365),'rose':(.82,.49,.39),'white':(.83,.86,.89)}.items()}
gold=metals['yellow']; metalobs=[]; accents=[]
diamond=bpy.data.materials.new('Diamond · IOR 2.417'); diamond.use_nodes=True
nt=diamond.node_tree; bs=nt.nodes.get('Principled BSDF'); bs.inputs['Base Color'].default_value=(.99,.996,1,1);bs.inputs['IOR'].default_value=2.417;bs.inputs['Roughness'].default_value=.025;bs.inputs['Transmission Weight'].default_value=1
floor=pmat('Studio ivory',(.81,.76,.69),0,.60)
fn=floor.node_tree.nodes.get('Principled BSDF');fn.inputs['Emission Color'].default_value=(.54,.485,.42,1);fn.inputs['Emission Strength'].default_value=.46
def mesh(name,verts,faces,mat,smooth=False,bevel=0,accent=False):
 data=bpy.data.meshes.new(name); data.from_pydata(verts,[],faces);data.update()
 obj=bpy.data.objects.new(name,data);sc.collection.objects.link(obj);obj.data.materials.append(mat)
 for p in data.polygons:p.use_smooth=smooth
 if bevel:
  b=obj.modifiers.new('Soft edges','BEVEL');b.width=bevel;b.segments=3
 if mat==gold: metalobs.append(obj)
 if accent:accents.append(obj)
 return obj
def tube(name, pts, radii, mat=gold,closed=False,accent=False,sides=12):
 vec=[Vector(p) for p in pts]; v=[]; f=[]; n=len(vec)
 for i,p in enumerate(vec):
  tangent=(vec[(i+1)%n] if i<n-1 or closed else p)-(vec[(i-1)%n] if i or closed else p)
  tangent.normalize()
  basis=Vector((0,0,1)) if abs(tangent.z)<.92 else Vector((0,1,0))
  a=tangent.cross(basis).normalized();b=tangent.cross(a).normalized()
  for j in range(sides):
   t=2*pi*j/sides;v.append(p+(a*cos(t)+b*sin(t))*radii[i])
 for i in range(n if closed else n-1):
  for j in range(sides): f.append((i*sides+j,i*sides+(j+1)%sides,((i+1)%n)*sides+(j+1)%sides,((i+1)%n)*sides+j))
 if not closed:f.extend([tuple(range(sides-1,-1,-1)),tuple((n-1)*sides+j for j in range(sides))])
 return mesh(name,v,f,mat,True,accent=accent)
def ellipse(n,w,h):
 return [(w*cos(2*pi*i/n),h*sin(2*pi*i/n)) for i in range(n)]
def fruit(name):
 if name=='round':return ellipse(32,3.22,3.22)
 if name=='oval':return ellipse(32,2.67,3.67)
 if name=='marquise':
  return [(2.2*cos(t)*abs(cos(t))**.45,4.05*sin(t)) for i in range(32) for t in [i*2*pi/32]]
 if name=='pear':
  # Narrow taper on the north tip and full shoulders toward the south.
  return [(2.86*cos(t)*abs(cos(t))**(.22+.65*max(0,sin(t)))*(1-.42*sin(t)),3.99*sin(t)+.22) for i in range(32) for t in [i*2*pi/32]]
 if name=='heart':
  raw=[(sin(t)**3*3.12,(13*cos(t)-5*cos(2*t)-2*cos(3*t)-cos(4*t))*.215+.32) for i in range(32) for t in [pi/2-i*2*pi/32]]
  return raw
 w,h,k={'emerald':(2.61,3.46,.23),'asscher':(2.94,2.94,.28),'radiant':(2.69,3.43,.16),'princess':(2.88,2.88,.035),'cushion':(2.98,3.1,.25)}[name]
 if name=='cushion':
  return [(w*math.copysign(abs(cos(t))**.71,cos(t)),h*math.copysign(abs(sin(t))**.71,sin(t))) for i in range(32) for t in [i*2*pi/32]]
 pts=[(w,h*(1-k)),(w*(1-k),h),(-w*(1-k),h),(-w,h*(1-k)),(-w,-h*(1-k)),(-w*(1-k),-h),(w*(1-k),-h),(w,-h*(1-k))]
 if name in ['emerald','asscher']:return pts
 return [(a[0]+(b[0]-a[0])*j/4,a[1]+(b[1]-a[1])*j/4) for i,a in enumerate(pts) for b in [pts[(i+1)%8]] for j in range(4)]
def gem(name,outline,origin,depth,crown,table=.56,normal=(0,0,1),steps=False,accent=False):
 ring=[(1,-.047),(1,.047)]
 levels=([(0.83,-depth*.27),(.57,-depth*.62),(.26,-depth*.90),(.08,-depth)]+ring+[(.88,crown*.38),(.75,crown*.73),(table,crown)]) if steps else ([(.025,-depth),(.53,-depth*.59)]+ring+[(.83,crown*.55),(table,crown)])
 q=Vector((0,0,1)).rotation_difference(Vector(normal).normalized())
 v=[Vector(origin)+q@Vector((x*s,y*s,z)) for s,z in levels for x,y in outline]
 n=len(outline); f=[tuple(range(n-1,-1,-1))]
 for row in range(len(levels)-1):
  for i in range(n):
   a=row*n+i;b=row*n+(i+1)%n;c=b+n;d=a+n
   if steps or row==2: f.append((a,b,c,d))
   elif i%2:f.extend([(a,b,d),(b,c,d)])
   else:f.extend([(a,b,c),(a,c,d)])
 f.append(tuple(n*(len(levels)-1)+i for i in range(n)))
 return mesh(name,v,f,diamond,accent=accent)
def bead(name, p,r,accent=False):
 bpy.ops.mesh.primitive_uv_sphere_add(segments=12,ring_count=6,radius=r,location=p)
 o=bpy.context.object;o.name=name;o.data.materials.append(gold);metalobs.append(o)
 if accent:accents.append(o)
 for poly in o.data.polygons:poly.use_smooth=True
def band():
 v=[];f=[];n=144;m=28
 for i in range(n):
  t=i*2*pi/n
  for j in range(m):
   b=j*2*pi/m
   # uniform, gently rounded comfort-fit shank
   y=1.02*math.copysign(abs(sin(b))**.72,sin(b))
   r=9.20+.82*math.copysign(abs(cos(b))**.78,cos(b))
   v.append((r*sin(t),y,r*cos(t)))
 for i in range(n):
  for j in range(m):f.append((i*m+j,((i+1)%n)*m+j,((i+1)%n)*m+(j+1)%m,i*m+(j+1)%m))
 mesh('Solid rounded band',v,f,gold,True)
band()
outline=fruit(cut)
gem('Centre diamond',outline[::2] if cut in ['round','oval','cushion'] else outline,(0,0,12.77),2.22,.85,table=.55 if cut not in ['emerald','asscher'] else .60,steps=cut in ['emerald','asscher'])
def perimeter(pts,step):
 lengths=[(Vector(pts[(i+1)%len(pts)])-Vector(p)).length for i,p in enumerate(pts)]
 num=round(sum(lengths)/step);distance=sum(lengths)/num; res=[]
 idx=0; acc=0
 for j in range(num):
  s=(j+.5)*distance
  while acc+lengths[idx]<s:acc+=lengths[idx];idx+=1
  a=Vector(pts[idx]);b=Vector(pts[(idx+1)%len(pts)]); d=(b-a).normalized()
  res.append((a.lerp(b,(s-acc)/lengths[idx]),Vector((d.y,-d.x,0))))
 return res
halo=[(x*.77,y*.77,11.74) for x,y in outline]
tube('Upper basket rail beneath girdle',halo,[.235]*len(halo),closed=True,sides=14)
tube('Seat beneath pavilion',[(x*.36,y*.36,10.00) for x,y in outline],[.225]*len(outline),closed=True)
for p,n in perimeter(halo,.72):
 n.z=.25;n.normalize()
 loc=p+n*.224
 gem('Side-facing hidden halo brilliant',ellipse(12,.30,.30),loc,.20,.115,normal=n)
 bead('Shared bead',loc + Vector((0,0,.26)),.088)
prong_angles=([34,146,232,308] if cut not in ('pear','marquise','heart') else {'pear':[23,90,157,238,302],'marquise':[28,90,152,208,270,332],'heart':[25,155,222,270,318]}[cut])
for a in prong_angles:
 a=math.radians(a); ix=max(range(len(outline)),key=lambda j:Vector(outline[j]).normalized().dot(Vector((cos(a),sin(a)))))
 x,y=outline[ix]
 tube('Tapered inward claw',[(x*.30,y*.30,9.67),(x*.48,y*.48,10.43),(x*.76,y*.76,11.58),(x*.99,y*.99,12.47),(x*1.02,y*1.02,12.90),(x*.96,y*.96,13.11),(x*.88,y*.88,13.18)],[.32,.30,.24,.22,.21,.15,.055],sides=16)
for side in [-1,1]:
 for i in range(8):
  t=.42+i*.139;n=Vector((side*sin(t),0,cos(t)))
  pos=n*10.105
  gem('Half-pavé shoulder brilliant',ellipse(14,.48,.48),pos,.32,.145,normal=n,accent=True)
  m=Vector((cos(t),0,-side*sin(t)))
  for yy in [-.45,.45]:
   bead('Micro bead',pos+Vector((0,yy,0))+m*.28,.12,True)
bpy.ops.mesh.primitive_plane_add(size=1600,location=(0,0,-10.065))
bpy.context.object.data.materials.append(floor)
sc.world.use_nodes=True; wn=sc.world.node_tree.nodes.get('Background');wn.inputs['Color'].default_value=(.75,.76,.80,1);wn.inputs['Strength'].default_value=.51
def point(o,at):o.rotation_euler=(Vector(at)-o.location).to_track_quat('-Z','Y').to_euler()
def light(name,pos,power,w,h):
 data=bpy.data.lights.new(name,'AREA');data.energy=power;data.shape='RECTANGLE';data.size=w;data.size_y=h
 o=bpy.data.objects.new(name,data);sc.collection.objects.link(o);o.location=pos; point(o,(0,0,4))
light('Front softbox',(-16,-20,28),2700,21,28)
light('Tall rim strip',(18,10,15),2300,8,28)
light('Cool white bounce',(-8,17,13),1550,12,22)
light('Fine facet strip',(12,-18,8),950,14,5)
light('Overhead scrim',(0,0,32),1500,28,23)
camdata=bpy.data.cameras.new('Macro camera');camdata.type='ORTHO';cam=bpy.data.objects.new('Macro camera',camdata);sc.collection.objects.link(cam);sc.camera=cam
angles={'profile':((.22,-1,.15),(0,0,1.5),28.6),'threequarter':((.48,-1,.78),(0,0,1.6),28),'front':((.04,-.31,1),(0,0,2.0),25)}
for variant in (['hiddenhalopave'] if test else ['hiddenhalo','hiddenhalopave']):
 for o in accents:o.hide_render=variant!='hiddenhalopave'
 for color,mat in ([(k,metals[k]) for k in ['yellow']] if test else metals.items()):
  for o in metalobs:o.data.materials[0]=mat
  for name,(diff,at,scale) in angles.items():
   cam.location=Vector(at)+Vector(diff).normalized()*54;point(cam,at);camdata.ortho_scale=scale
   if test: dest=pathlib.Path('/tmp')/f'daniely-{cut}-{name}.webp'
   else:
    id=f'{cut}-{variant}'; dest=root/'public'/'images'/(f'{id}.webp' if color=='yellow' and name=='profile' else f'gallery/{id}/{color}-{name}.webp')
   if dest.is_file() and not test:continue
   dest.parent.mkdir(parents=True,exist_ok=True)
   with tempfile.TemporaryDirectory() as tmp:
    png=pathlib.Path(tmp)/'shot.png';sc.render.filepath=str(png);bpy.ops.render.render(write_still=True)
    with Image.open(png) as im:im.convert('RGB').save(dest,'WEBP',quality=90,method=5)
