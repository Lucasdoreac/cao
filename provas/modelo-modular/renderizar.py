"""Renderiza comparação de repouso, três quartos, perfil e aceno em Blender."""
import bpy, math, os, sys
from mathutils import Vector

args=sys.argv[sys.argv.index('--')+1:]
if len(args)!=2: raise SystemExit('uso: -- modelo.glb prefixo-de-saida')
modelo,prefixo=args
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=os.path.abspath(modelo))
scene=bpy.context.scene
armatures=[o for o in scene.objects if o.type=='ARMATURE']
if len(armatures)!=1: raise RuntimeError(f'esperada uma armature, recebidas {len(armatures)}')
arm=armatures[0]
scene.render.engine='BLENDER_EEVEE'
scene.render.resolution_x=1280; scene.render.resolution_y=1280; scene.render.resolution_percentage=100
scene.render.image_settings.file_format='PNG'; scene.render.image_settings.color_mode='RGBA'
scene.render.film_transparent=False
scene.view_settings.view_transform='AgX'
scene.world=bpy.data.worlds.new('Mundo prova')
scene.world.color=(0.025,0.025,0.025)
scene.world.use_nodes=True
bg=scene.world.node_tree.nodes.get('Background'); bg.inputs['Color'].default_value=(0.025,0.025,0.025,1);bg.inputs['Strength'].default_value=.3

def aim(obj,point): obj.rotation_euler=(Vector(point)-obj.location).to_track_quat('-Z','Y').to_euler()

def luz(nome,loc,cor,potencia,tamanho):
 d=bpy.data.lights.new(nome,'AREA');d.energy=potencia;d.color=cor;d.shape='DISK';d.size=tamanho
 o=bpy.data.objects.new(nome,d);scene.collection.objects.link(o);o.location=loc;aim(o,(0,0,.5))

luz('Chave cobre',(-1.3,-2.2,1.8),(1,.62,.36),450,1.8)
luz('Recorte frio',(1.7,.8,1.5),(.38,.52,1),650,1.5)
luz('Frente suave',(1.0,-2.5,.75),(1,.85,.68),180,2.5)
camd=bpy.data.cameras.new('Camera prova');cam=bpy.data.objects.new('Camera prova',camd);scene.collection.objects.link(cam);scene.camera=cam
camd.type='ORTHO';camd.ortho_scale=1.25
vistas={'frente':(0,-2.6,.52),'tres-quartos':(2.1,-2.6,.52),'perfil':(2.6,0,.52)}
for nome,loc in vistas.items():
 cam.location=loc;aim(cam,(0,0,.52));scene.render.filepath=os.path.abspath(f'{prefixo}-{nome}.png');bpy.ops.render.render(write_still=True)
for pb in arm.pose.bones: pb.rotation_mode='XYZ';pb.rotation_euler=(0,0,0)
arm.pose.bones['upper_arm.R'].rotation_euler[2]=math.radians(115)
arm.pose.bones['forearm.R'].rotation_euler[2]=math.radians(45)
bpy.context.view_layer.update();cam.location=vistas['frente'];aim(cam,(0,0,.52));scene.render.filepath=os.path.abspath(f'{prefixo}-aceno.png');bpy.ops.render.render(write_still=True)
print('RENDERS',prefixo)
