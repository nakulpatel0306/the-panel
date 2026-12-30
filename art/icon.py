# The five chrome bars, one for each of the team, rendered on a clear background:
#   Blender -b --factory-startup -P icon.py -- bars.png 1024 256
import bpy, sys, math
out, size, samples = sys.argv[sys.argv.index('--')+1:][:3]
bpy.ops.wm.read_factory_settings(use_empty=True)
S=bpy.context.scene
S.render.engine='CYCLES'; S.cycles.samples=int(samples); S.cycles.use_denoising=True
try:
    p=bpy.context.preferences.addons['cycles'].preferences; p.compute_device_type='METAL'; p.get_devices()
    for d in p.devices: d.use=True
    S.cycles.device='GPU'
except Exception as e: print('cpu',e)
S.render.resolution_x=S.render.resolution_y=int(size); S.render.film_transparent=True
S.render.image_settings.file_format='PNG'; S.render.image_settings.color_mode='RGBA'
S.view_settings.view_transform='AgX'; S.view_settings.look='AgX - High Contrast'
W=bpy.data.worlds.new('w'); S.world=W; W.use_nodes=True
nt=W.node_tree; wt=nt.nodes.new('ShaderNodeTexCoord'); sp=nt.nodes.new('ShaderNodeSeparateXYZ'); mr=nt.nodes.new('ShaderNodeMapRange'); mr.inputs[1].default_value=-1; mr.inputs[2].default_value=1; cr=nt.nodes.new('ShaderNodeValToRGB')
nt.links.new(wt.outputs['Generated'],sp.inputs[0]); nt.links.new(sp.outputs[2],mr.inputs[0]); nt.links.new(mr.outputs[0],cr.inputs[0]); nt.links.new(cr.outputs[0],nt.nodes['Background'].inputs[0])
E=cr.color_ramp.elements; E[0].position=0; E[0].color=(.72,.36,.85,1); E[1].position=1; E[1].color=(.62,.74,1,1)
for p,c in [(.30,(.02,.02,.05,1)),(.44,(.10,.09,.20,1)),(.56,(.62,.60,.95,1)),(.70,(.62,.40,.80,1))]:
    e=E.new(p); e.color=c
def lamp(loc,rot,sx,sy,col,e):
    bpy.ops.mesh.primitive_plane_add(size=1,location=loc,rotation=rot); o=bpy.context.object; o.scale=(sx,sy,1)
    m=bpy.data.materials.new('l'); m.use_nodes=True; n=m.node_tree; n.nodes.clear()
    em=n.nodes.new('ShaderNodeEmission'); em.inputs[0].default_value=(*col,1); em.inputs[1].default_value=e
    n.links.new(em.outputs[0],n.nodes.new('ShaderNodeOutputMaterial').inputs[0]); o.data.materials.append(m); o.visible_camera=False
r=math.radians
lamp((0,-5,7),(r(35),0,0),9,2.2,(1,1,1),7)
lamp((-6,-3,1),(r(80),0,r(-62)),2,9,(.45,.62,1),8)
lamp((6,-3,0),(r(80),0,r(62)),1.4,9,(1,.5,.88),8)
lamp((0,-6,-6),(r(140),0,0),9,1.6,(.55,.72,1),4)
lamp((2.6,-9,2),(r(80),0,r(15)),.5,8,(1,1,1),5)
m=bpy.data.materials.new('chrome'); m.use_nodes=True; n=m.node_tree; b=n.nodes['Principled BSDF']
b.inputs['Metallic'].default_value=1; b.inputs['Roughness'].default_value=.12
b.inputs['Base Color'].default_value=(.93,.93,1,1)
b.inputs['Thin Film Thickness'].default_value=330; b.inputs['Thin Film IOR'].default_value=1.5
tc=n.nodes.new('ShaderNodeTexCoord'); no=n.nodes.new('ShaderNodeTexNoise'); no.inputs['Scale'].default_value=.85; no.inputs['Detail'].default_value=0
bu=n.nodes.new('ShaderNodeBump'); bu.inputs['Strength'].default_value=.7; bu.inputs['Distance'].default_value=.5
n.links.new(tc.outputs['Object'],no.inputs['Vector']); n.links.new(no.outputs[0],bu.inputs['Height']); n.links.new(bu.outputs[0],b.inputs['Normal'])
R=.50; gap=1.2
for i,h in enumerate([1.7,3.3,4.9,2.6,3.7]):
    x=(i-2)*gap; c=max(h-2*R,0)
    bpy.ops.mesh.primitive_uv_sphere_add(segments=96,ring_count=64,radius=R,location=(x,0,0)); o=bpy.context.object
    for v in o.data.vertices: v.co.z+= c/2 if v.co.z>0.0001 else -c/2 if v.co.z<-.0001 else 0
    # keep the equator ring attached to the top half so the sides stay straight
    for v in o.data.vertices:
        if abs(v.co.z)<.0001: v.co.z=0
    bpy.ops.object.shade_smooth(); o.data.materials.append(m)
bpy.ops.object.camera_add(location=(0,-14,0),rotation=(r(90),0,0)); C=bpy.context.object; C.data.type='ORTHO'; C.data.ortho_scale=7.7; S.camera=C
S.render.filepath=out; bpy.ops.render.render(write_still=True)
