"""Reproduce the W212 shared-part prototype from the CC-BY source.
blender -b --factory-startup --disable-autoexec --python export-w212.py -- /path/original.glb /path/prototype.glb
The input is a verified self-contained archival GLB. Do not fetch through this script.
"""
import bpy,bmesh,re,sys,hashlib,math
from pathlib import Path
src,dst=map(Path,sys.argv[sys.argv.index('--')+1:])
assert hashlib.sha256(src.read_bytes()).hexdigest()=='8ed00a65ea18726c512ab2b24c9149fb497bc8ff176f418a341c1d7f1b2fad0e'
bpy.ops.object.select_all(action='SELECT');bpy.ops.object.delete(use_global=False)
bpy.ops.import_scene.gltf(filepath=str(src))
original=list(bpy.data.objects)
material_specs={
  'dashboard':((.034,.037,.040,1),.05,.73),
  'upholstery':((.042,.045,.050,1),0,.87),
  'seat-casings':((.026,.028,.031,1),.02,.81),
  'door-moulding':((.082,.088,.10,1),.30,.58),
  'door-soft':((.04,.044,.052,1),.03,.82),
}
mats={}
for k,(color,metal,rough) in material_specs.items():
 mat=bpy.data.materials.new(name='nd-shared-w212-'+k);mat.use_nodes=True;mat.diffuse_color=color;mat.use_backface_culling=False
 p=mat.node_tree.nodes.get('Principled BSDF');p.inputs['Base Color'].default_value=color;p.inputs['Metallic'].default_value=metal;p.inputs['Roughness'].default_value=rough
 mats[k]=mat
cfg={
 'mesh_Body_mat_leather_0':('upholstery',{0,1385,2770,3848,7763,5916,9080,9494,6767,7099,7431},.168,.0,.63),
 'mesh_Body_mat_salon_0':('seat-casings',{10635,11149,5064,5409,6276,6370,14323,14697},.168,.0,.80),
 'mesh_Body_mat_inside_panel_0':('seat-casings',{3114,3276,3438,3600},.168,.0,.60),
}
outputs=[]
def selection(ob,keys,bm):
 if keys is None: return
 bm.verts.ensure_lookup_table();bm.verts.index_update()
 selected=set();seen=set();found=set()
 for v in bm.verts:
  if v in seen:continue
  group={v};queue=[v]
  while queue:
   u=queue.pop()
   for e in u.link_edges:
    n=e.other_vert(u)
    if n not in group:group.add(n);queue.append(n)
  seen.update(group)
  if v.index in keys: selected.update(group);found.add(v.index)
 assert found==keys, (ob.name,keys-found)
 bmesh.ops.delete(bm,geom=[v for v in bm.verts if v not in selected],context='VERTS')
def extract(ob,k,keys,dy,dz,ratio,door=False,dash=False):
 bm=bmesh.new();bm.from_mesh(ob.data);bmesh.ops.transform(bm,matrix=ob.matrix_world,verts=bm.verts)
 bmesh.ops.remove_doubles(bm,verts=bm.verts,dist=.00006)
 selection(ob,keys,bm)
 if door:
  bbox=[f for f in bm.faces if any((k=='door-soft-shell' and (v.co.z<.37 or v.co.z>.99)) or
       (v.co.y>.46 and v.co.z>.88) for v in f.verts)]
  bmesh.ops.delete(bm,geom=bbox,context='FACES')
  remove=[v for v in bm.verts if not v.link_faces]
  bmesh.ops.delete(bm,geom=remove,context='VERTS')
 for v in bm.verts:
  x,y,z=v.co
  widening=(.66 if dash else .30 if door else .15)
  v.co.x=x+math.copysign(max(0,abs(x)-.53)*widening,x)
  v.co.y=y-dz # native car heads toward negative Three.js Z
  v.co.z=z+dy
 bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces))
 for f in bm.faces:f.smooth=True
 data=bpy.data.meshes.new(k);bm.to_mesh(data);bm.free()
 o=bpy.data.objects.new(k,data);bpy.context.scene.collection.objects.link(o)
 matkey='door-soft' if k=='door-soft-shell' else k
 data.materials.append(mats[matkey])
 bpy.context.view_layer.objects.active=o
 if ratio<1:
  m=o.modifiers.new('North Drive mobile surface budget','DECIMATE');m.ratio=ratio
  bpy.ops.object.modifier_apply(modifier=m.name)
 outputs.append(o)
 print('part',ob.name,k,len(o.data.vertices),len(o.data.polygons),flush=True)
for o in original:
 if o.type!='MESH':continue
 if o.name in cfg:
  extract(o,*cfg[o.name])
 if o.name=='mesh_Body_mat_salon_0':
  extract(o,'dashboard',{10316,8702},.163,-.110,.66,dash=True)
 elif re.fullmatch(r'mesh_Door[FR][LR]_mat_(inside_panel|leather|salon)_0',o.name):
  if 'inside_panel' in o.name:
   extract(o,'door-moulding',None,.112,0,.92,door=True)
  elif 'leather' in o.name:
   extract(o,'door-soft',None,.112,0,1.0,door=True)
  else:
   extract(o,'door-soft-shell',None,.112,0,.55,door=True)
for o in original:
 bpy.data.objects.remove(o,do_unlink=True)
bpy.ops.object.select_all(action='DESELECT')
for m in mats.values():
 same=[o for o in bpy.context.scene.objects if o.type=='MESH' and o.data.materials[0]==m]
 if not same: continue
 for o in same:o.select_set(True)
 bpy.context.view_layer.objects.active=same[0]
 if len(same)>1:bpy.ops.object.join()
 current=bpy.context.view_layer.objects.active
 current.name=m.name
 current.select_set(False)
for o in bpy.context.scene.objects: o.select_set(True)
bpy.ops.export_scene.gltf(filepath=str(dst),export_format='GLB',use_selection=True,export_texcoords=False,export_normals=True,export_cameras=False,export_lights=False,export_animations=False,export_extras=False,export_image_format='NONE')
print('bytes',dst.stat().st_size)
