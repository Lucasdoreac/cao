# Renderiza o aceno a partir do rig salvo, para reproduzir o rig-teste-pose.
import bpy
bpy.ops.wm.open_mainfile(filepath="/Users/lucascardoso/.paseo/worktrees/3sq38sfp/icone-cao/arte/cao-corpo/cao-corpo-preparado-rig.blend")
rig = bpy.data.objects["cao-rig"]
for pb in rig.pose.bones:
    pb.rotation_mode = "XYZ"
    pb.rotation_euler = (0, 0, 0)
rig.pose.bones["upper_arm.R"].rotation_euler = (0, 0, 0.96)
rig.pose.bones["forearm.R"].rotation_euler = (0, 0, 1.57)
bpy.context.view_layer.update()
c = bpy.context.scene
c.render.engine = "CYCLES"
c.cycles.samples = 24
c.cycles.use_denoising = True
c.render.resolution_x = 800
c.render.resolution_y = 1000
c.render.filepath = "/Users/lucascardoso/.paseo/worktrees/3sq38sfp/icone-cao/arte/cao-corpo/aceno-confere.png"
bpy.ops.render.render(write_still=True)
print("ACENO OK")
