# Prova do rig: tres poses bem distintas, uma renderizacao para cada.
import math
import bpy
import os
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))

bpy.ops.wm.open_mainfile(filepath=os.path.join(ROOT, 'arte/cao-corpo/cao-corpo-preparado-rig.blend'))

rig = bpy.data.objects["cao-rig"]

for pb in rig.pose.bones:
    pb.rotation_mode = "XYZ"
    pb.rotation_euler = (0, 0, 0)

def pose_aceno():
    rig.pose.bones["upper_arm.R"].rotation_euler = (0, 0, math.radians(-70))
    rig.pose.bones["forearm.R"].rotation_euler = (0, 0, math.radians(-100))

def pose_abertos():
    rig.pose.bones["upper_arm.L"].rotation_euler = (0, 0, math.radians(80))
    rig.pose.bones["upper_arm.R"].rotation_euler = (0, 0, math.radians(-80))

def pose_apontando():
    rig.pose.bones["upper_arm.L"].rotation_euler = (0, math.radians(80), 0)
    rig.pose.bones["head"].rotation_euler = (0, 0, math.radians(-25))

POSES = [("aceno", pose_aceno), ("abertos", pose_abertos), ("apontando", pose_apontando)]

alvo = bpy.data.objects.new("alvo", None)
alvo.location = (0, 0, 0.55)
bpy.context.scene.collection.objects.link(alvo)

camara = bpy.data.cameras.new("camara")
camara.lens = 60
cam_obj = bpy.data.objects.new("camara", camara)
cam_obj.location = (1.6, -1.6, 0.75)
bpy.context.scene.collection.objects.link(cam_obj)
cam_obj.constraints.new("TRACK_TO").target = alvo
bpy.context.scene.camera = cam_obj

luz = bpy.data.lights.new("luz", "SUN")
luz.energy = 3.0
luz_obj = bpy.data.objects.new("luz", luz)
luz_obj.rotation_euler = (0.6, 0.2, 0.4)
bpy.context.scene.collection.objects.link(luz_obj)

mundo = bpy.data.worlds.new("mundo")
mundo.use_nodes = True
mundo.node_tree.nodes["Background"].inputs[0].default_value = (0.06, 0.07, 0.07, 1)
bpy.context.scene.world = mundo

cena = bpy.context.scene
cena.render.engine = "CYCLES"
cena.cycles.samples = 24
cena.cycles.use_denoising = True
cena.render.resolution_x = 800
cena.render.resolution_y = 1000
cena.view_settings.view_transform = "AgX"

for nome, fn in POSES:
    for pb in rig.pose.bones:
        pb.rotation_euler = (0, 0, 0)
    fn()
    bpy.context.view_layer.update()
    cena.render.filepath = os.path.join(ROOT, 'arte/cao-corpo', "pose-" + nome + ".png")
    bpy.ops.render.render(write_still=True)
    print("POSE OK", nome)

print("POSES FIM")
