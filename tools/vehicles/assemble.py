"""Turns the parts from a car's build script into a GLB file. Runs inside Blender:

blender -b -P tools/vehicles/assemble.py -- <parts.npz> <output.glb>

Adds soft shade where parts meet, makes the simpler versions for a distance, and
names everything as `src/vehicle/visual` expects.
"""
import bpy, math, sys
import numpy as np
from mathutils import Matrix

source, target = sys.argv[sys.argv.index('--') + 1:]
data = np.load(source)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene

# The game replaces these by name. The values here are for other programs that open the file.
LOOK = {
    'paint': ((.36, .008, .014), .5, .3), 'gloss': ((.008, .008, .009), 0, .12), 'trim': ((1, 1, 1), 0, .65),
    'chrome': ((1, 1, 1), 1, .12), 'fabric': ((.014, .014, .016), 0, .92), 'glass': ((.02, .03, .03), 0, .03),
    'lens': ((.1, .1, .1), 0, .03), 'lens_red': ((.35, 0, .004), 0, .05), 'interior': ((1, 1, 1), 0, .7),
    'tyre': ((1, 1, 1), 0, .85), 'metal': ((1, 1, 1), .9, .35), 'shadow': ((0, 0, 0), 0, 1),
}
COLORED = {'trim', 'chrome', 'interior', 'tyre', 'metal', 'fabric', 'gloss'}
SHADED = {'trim', 'interior', 'metal', 'fabric', 'gloss', 'tyre'}

def material(name):
    found = bpy.data.materials.get(name)
    if found: return found
    m = bpy.data.materials.new(name); m.use_nodes = True
    shader = m.node_tree.nodes['Principled BSDF']
    color, metal, rough = LOOK.get(name, ((.8, .5, .3), 0, .4))
    shader.inputs['Base Color'].default_value = (*color, 1)
    shader.inputs['Metallic'].default_value = metal
    shader.inputs['Roughness'].default_value = rough
    if name in ('glass', 'lens', 'lens_red'): shader.inputs['Alpha'].default_value = .4
    if name in COLORED:
        node = m.node_tree.nodes.new('ShaderNodeVertexColor'); node.layer_name = 'Color'
        m.node_tree.links.new(node.outputs['Color'], shader.inputs['Base Color'])
    return m

def empty(name, parent=None):
    o = bpy.data.objects.new(name, None); scene.collection.objects.link(o); o.parent = parent
    return o

def mesh_object(name, kind, p, n, f, c):
    me = bpy.data.meshes.new(name)
    me.from_pydata(p.tolist(), [], f.tolist())
    me.polygons.foreach_set('use_smooth', [True] * len(f))
    me.normals_split_custom_set_from_vertices(n.tolist())
    if kind in COLORED:
        layer = me.color_attributes.new('Color', 'FLOAT_COLOR', 'POINT')
        layer.data.foreach_set('color', np.c_[c, np.ones(len(c))].astype(np.float32).ravel())
        me.color_attributes.active_color = layer
    me.materials.append(material(kind))
    o = bpy.data.objects.new(name, me); scene.collection.objects.link(o)
    return o

keys = sorted({k[:-2] for k in data.files if k.endswith('.p')})
parts = {}
for key in keys:
    node, kind = key.split('|')
    parts[node, kind] = mesh_object(f'{node}_{kind}', kind, *(data[f'{key}.{x}'] for x in 'pnfc'))

lean = float(data['steering.lean'])
column = Matrix.Translation(data['steering.position'].tolist()) @ Matrix.Rotation(-lean, 4, 'X')
for (node, kind), o in parts.items():
    if node == 'SteeringWheel': o.matrix_world = column
    # Out of the way of the body while shade is measured.
    if node == 'WheelSpin': o.location = (20, 0, 0)
    if node.startswith('Hub'): o.location = (24 if node == 'HubForward' else 28, 0, 0)

# ------------------------------------------------ shade where parts meet
scene.render.engine = 'CYCLES'
scene.cycles.samples = 48
scene.render.threads_mode = 'FIXED'; scene.render.threads = 6
scene.world = bpy.data.worlds.new('w'); scene.world.light_settings.distance = .35
see_through = [o for (node, kind), o in parts.items() if kind in ('glass', 'lens', 'lens_red', 'shadow')]
for o in see_through: o.hide_render = True
for (node, kind), o in parts.items():
    if kind not in SHADED: continue
    me = o.data
    shade = me.color_attributes.new('Shade', 'FLOAT_COLOR', 'POINT')
    me.color_attributes.active_color = shade
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
    bpy.ops.object.bake(type='AO', target='VERTEX_COLORS')
    n = len(me.vertices)
    a, c = np.empty(n * 4, np.float32), np.empty(n * 4, np.float32)
    me.color_attributes['Shade'].data.foreach_get('color', a); me.color_attributes['Color'].data.foreach_get('color', c)
    a, c = a.reshape(-1, 4), c.reshape(-1, 4)
    c[:, :3] *= (.25 + .75 * np.clip(a[:, :1], 0, 1))
    me.color_attributes['Color'].data.foreach_set('color', c.ravel())
    me.color_attributes.remove(me.color_attributes['Shade'])
    me.color_attributes.active_color = me.color_attributes['Color']
for o in see_through: o.hide_render = False

# ------------------------------------------------ simpler versions
KEEP = {  # share of triangles kept, for the middle and far versions. 0 leaves a part out.
    'paint': (.34, .09), 'gloss': (.28, .05), 'trim': (.26, .08), 'chrome': (.22, 0), 'fabric': (.35, .10), 'glass': (.35, .10),
    'lens': (.5, 0), 'lens_red': (.5, .25), 'interior': (.10, 0), 'tyre': (.20, .06), 'metal': (.42, .12),
    'lamp_head': (.5, .25), 'lamp_drl': (.3, .1), 'lamp_tail': (.25, .1), 'lamp_brake': (.5, .25), 'lamp_indicator': (.5, 0),
    'lamp_reverse': (1, 1), 'lamp_dials': (0, 0),
}
def simpler(o, share):
    copy = o.copy(); copy.data = o.data.copy(); scene.collection.objects.link(copy)
    bpy.ops.object.select_all(action='DESELECT'); copy.select_set(True); bpy.context.view_layer.objects.active = copy
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.mesh.remove_doubles(threshold=.0002); bpy.ops.object.mode_set(mode='OBJECT')
    change = copy.modifiers.new('d', 'DECIMATE'); change.ratio = share
    bpy.ops.object.modifier_apply(modifier='d')
    copy.data.validate()
    # Take normals from the full version, so that the simple one shades like it.
    change = copy.modifiers.new('n', 'DATA_TRANSFER'); change.object = o
    change.use_loop_data = True; change.data_types_loops = {'CUSTOM_NORMAL'}; change.loop_mapping = 'POLYINTERP_NEAREST'
    bpy.ops.object.modifier_apply(modifier='n')
    copy.data.validate(clean_customdata=False)
    return copy

for (node, kind), o in parts.items():
    if node == 'WheelSpin' or node.startswith('Hub'): o.location = (0, 0, 0)
root = empty('Car')
nodes = {}
total = [0, 0, 0]
def place(o, node, level, kind):
    name = node if node == 'Shadow' else f'{node}_LOD{level}'
    if name not in nodes:
        nodes[name] = empty(name, root)
        if node == 'SteeringWheel': nodes[name].matrix_world = column
    world = o.matrix_world.copy()
    o.parent = nodes[name]
    if node == 'SteeringWheel': o.matrix_parent_inverse = Matrix.Identity(4); o.matrix_basis = Matrix.Identity(4)
    o.name = f'{name}_{kind}'; o.data.name = o.name
    copies = 4 if node == 'WheelSpin' else 2 if node.startswith('Hub') else 1
    if node != 'Shadow': total[level] += len(o.data.polygons) * copies
for (node, kind), o in list(parts.items()):
    if node != 'Shadow':
        for level in (1, 2):
            share = KEEP[kind][level - 1]
            if node == 'SteeringWheel': share = .3 if level == 1 else 0
            if node.startswith('Hub') and level == 2: share = 0
            if share: place(simpler(o, share), node, level, kind)
    place(o, node, 0, kind)
print('triangles per version, with four wheels:', total)
bpy.ops.export_scene.gltf(filepath=target, export_format='GLB', export_yup=True, export_apply=False,
    export_normals=True, export_tangents=False, export_texcoords=False, export_materials='EXPORT',
    export_vertex_color='MATERIAL', export_animations=False, export_cameras=False, export_lights=False, export_extras=False)
