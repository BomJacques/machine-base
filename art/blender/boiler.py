# The boiler module, modelled for a flat-on render. Run:
#   blender --background --factory-startup --python art/blender/boiler.py
# Writes boiler-body, -flames, -grate and -needle (.webp) beside this file, and boiler.blend.
# Then: node art/blender/embed.mjs
# Game metres: x across, y up (Blender z). The camera looks along Blender +y, so a smaller y is nearer.
import bpy, math, os, random
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__))
PPM = 256          # pixels to a game metre
LINE = 0.016       # width of the dark outline

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene

# ---------------------------------------------------------------------------------------------- materials
def linear(hex_):
    c = [int(hex_[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return [v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4 for v in c] + [1.0]

def material(name, hex_, rough=0.45, metal=0.0, glow=None):
    m = bpy.data.materials.new(name); m.use_nodes = True
    nodes = m.node_tree.nodes; links = m.node_tree.links; nodes.clear()
    out = nodes.new('ShaderNodeOutputMaterial')
    if glow is not None:
        s = nodes.new('ShaderNodeEmission'); s.inputs['Color'].default_value = linear(hex_); s.inputs['Strength'].default_value = glow
    else:
        s = nodes.new('ShaderNodeBsdfPrincipled'); s.inputs['Base Color'].default_value = linear(hex_)
        s.inputs['Roughness'].default_value = rough; s.inputs['Metallic'].default_value = metal
    links.new(s.outputs[0], out.inputs['Surface'])
    return m

INK = material('ink', '#2a2520', glow=1.0)
IRON = material('iron', '#6a7382', 0.38, 0.35)
IRON_DARK = material('iron dark', '#464d59', 0.5, 0.3)
BRASS = material('brass', '#e0ac43', 0.28, 0.65)
COPPER = material('copper', '#d27a46', 0.3, 0.6)
SOOT = material('soot', '#3a3d45', 0.6, 0.2)
CREAM = material('cream', '#f4ecd6', glow=0.95)
RED = material('red', '#cf4a3c', glow=1.0)
MORTAR = material('mortar', '#cdb9a2', 0.9)
BRICKS = [material(f'brick {i}', c, 0.85) for i, c in enumerate(['#a4503c', '#b25a43', '#933f31', '#aa5640'])]
HEARTH = material('hearth', '#2a1712', glow=1.0)
FLAME = [material('flame outer', '#ff5a1f', glow=1.0), material('flame middle', '#ff9d26', glow=1.0), material('flame inner', '#ffe27a', glow=1.0)]

# ---------------------------------------------------------------------------------------------- shapes
group = None  # the collection new objects go into

def add(name, verts, faces, mat, smooth=False):
    me = bpy.data.meshes.new(name); me.from_pydata(verts, [], faces); me.update()
    if smooth:
        for p in me.polygons: p.use_smooth = True
    ob = bpy.data.objects.new(name, me); me.materials.append(mat); group.objects.link(ob); return ob

def rounded(w, h, r, steps=10):
    r = max(0.0005, min(r, w / 2, h / 2)); pts = []
    for cx, cy, a0 in ((w / 2 - r, h / 2 - r, 0), (-w / 2 + r, h / 2 - r, 90), (-w / 2 + r, -h / 2 + r, 180), (w / 2 - r, -h / 2 + r, 270)):
        for i in range(steps + 1):
            a = math.radians(a0 + 90 * i / steps); pts.append((cx + r * math.cos(a), cy + r * math.sin(a)))
    return pts

def circle(r, n=48): return [(r * math.cos(2 * math.pi * i / n), r * math.sin(2 * math.pi * i / n)) for i in range(n)]

def slab(name, pts, x, z, front, back, mat, bevel=0.0):
    """A flat outline (x, z) pulled from depth `front` back to depth `back`, with its edges rounded."""
    n = len(pts)
    verts = [(x + px, front, z + pz) for px, pz in pts] + [(x + px, back, z + pz) for px, pz in pts]
    faces = [list(range(n)), list(range(2 * n - 1, n - 1, -1))] + [[i, i + n, (i + 1) % n + n, (i + 1) % n] for i in range(n)]
    ob = add(name, verts, faces, mat)
    if bevel > 0:
        m = ob.modifiers.new('round', 'BEVEL'); m.width = bevel; m.segments = 4; m.limit_method = 'ANGLE'; m.angle_limit = math.radians(40)
        for p in ob.data.polygons: p.use_smooth = True
    return ob

def box(name, x, z, w, h, front, back, mat, round_=0.02, bevel=0.012, line=True):
    slab(name, rounded(w, h, round_), x, z, front, back, mat, bevel)
    if line: slab(name + ' line', rounded(w + 2 * LINE, h + 2 * LINE, round_ + LINE), x, z, back + 0.001, back + 0.002, INK)

def disc(name, x, z, r, front, back, mat, bevel=0.008, line=True):
    slab(name, circle(r), x, z, front, back, mat, bevel)
    if line: slab(name + ' line', circle(r + LINE), x, z, back + 0.001, back + 0.002, INK)

def ball(name, x, y, z, r, mat, squash=1.0):
    n, m = 16, 8; verts = []; faces = []
    for j in range(m + 1):
        b = math.pi * j / m - math.pi / 2
        for i in range(n):
            a = 2 * math.pi * i / n; verts.append((x + r * math.cos(b) * math.cos(a), y + r * squash * math.cos(b) * math.sin(a), z + r * math.sin(b)))
    for j in range(m):
        for i in range(n): faces.append([j * n + i, j * n + (i + 1) % n, (j + 1) * n + (i + 1) % n, (j + 1) * n + i])
    return add(name, verts, faces, mat, True)

def turned(name, profile, centre, axis, mat, n=64):
    """A shape turned on a lathe: profile is [(along, radius)], about the x or z axis through `centre`."""
    cx, cy, cz = centre; verts = []; faces = []
    for along, r in profile:
        for i in range(n):
            a = 2 * math.pi * i / n; u, v = r * math.cos(a), r * math.sin(a)
            verts.append((cx + along, cy + u, cz + v) if axis == 'x' else (cx + u, cy + v, cz + along))
    for j in range(len(profile) - 1):
        for i in range(n): faces.append([j * n + i, j * n + (i + 1) % n, (j + 1) * n + (i + 1) % n, (j + 1) * n + i])
    faces.append(list(range(n - 1, -1, -1))); faces.append([(len(profile) - 1) * n + i for i in range(n)])
    ob = add(name, verts, faces, mat, True)
    return ob

def collection(name):
    global group
    group = bpy.data.collections.new(name); scene.collection.children.link(group); return group

# ---------------------------------------------------------------------------------------------- the body
body = collection('body')
DX, DZ, LONG, RAD, END = -0.12, 0.06, 1.38, 0.41, 0.34

def drum_radius(d):
    over = abs(d) - (LONG / 2 - END)
    return RAD if over <= 0 else RAD - END + math.sqrt(max(0.0, END * END - over * over))

# the drum, with rounded ends, and its outline behind
along = [-LONG / 2 + LONG * i / 120 for i in range(121)]
turned('drum', [(d, drum_radius(d)) for d in along], (DX, 0, DZ), 'x', IRON)
slab('drum line', rounded(LONG + 2 * LINE, 2 * RAD + 2 * LINE, END + LINE, 24), DX, DZ, RAD + 0.01, RAD + 0.012, INK)

# bands with rivets
for bx in (-0.55, -0.12, 0.31):
    r = drum_radius(bx - DX)
    turned(f'band {bx} line', [(-0.04, r + 0.004), (0.04, r + 0.004)], (bx, 0, DZ), 'x', INK)
    turned(f'band {bx}', [(-0.028, r + 0.012), (-0.02, r + 0.018), (0.02, r + 0.018), (0.028, r + 0.012)], (bx, 0, DZ), 'x', IRON_DARK)
    for k in range(-3, 4):
        a = k * math.radians(22)
        ball(f'rivet {bx} {k}', bx, -(r + 0.018) * math.cos(a), DZ + (r + 0.018) * math.sin(a), 0.014, BRASS)

# saddles the drum rests on
for sx in (-0.66, 0.42):
    box(f'saddle {sx}', sx, -0.38, 0.13, 0.2, -0.36, -0.3, IRON_DARK, 0.025)
    box(f'foot {sx}', sx, -0.505, 0.2, 0.06, -0.38, -0.31, SOOT, 0.012)

# a safety valve on top
box('valve neck', 0.17, 0.495, 0.07, 0.07, -0.05, 0.05, BRASS, 0.01)
turned('valve dome', [(0.0, 0.062), (0.02, 0.06), (0.04, 0.045), (0.052, 0.022), (0.056, 0.004)], (0.17, 0, 0.515), 'z', BRASS)
slab('valve line', [(-0.062 - LINE, 0.0), (0.062 + LINE, 0.0), (0.06 + LINE, 0.025), (0.043 + LINE * 0.7, 0.05), (0.022, 0.056 + LINE), (-0.022, 0.056 + LINE), (-0.043 - LINE * 0.7, 0.05), (-0.06 - LINE, 0.025)], 0.17, 0.515, 0.07, 0.072, INK)
box('whistle cock', -0.5, 0.5, 0.05, 0.09, -0.04, 0.04, COPPER, 0.012)
box('whistle bar', -0.5, 0.545, 0.14, 0.03, -0.05, 0.03, COPPER, 0.012)

# the flue: an elbow from the drum, the chimney and its cap
box('elbow', 0.585, 0.2, 0.16, 0.11, -0.08, 0.08, COPPER, 0.045, 0.04)
turned('chimney', [(0.0, 0.088), (0.52, 0.088)], (0.68, 0.0, 0.16), 'z', SOOT)
slab('chimney line', rounded(0.176 + 2 * LINE, 0.52 + 2 * LINE, 0.02), 0.68, 0.42, 0.1, 0.102, INK)
for rz, rr in ((0.2, 0.104), (0.5, 0.098)):
    turned(f'chimney ring {rz}', [(-0.022, rr - 0.006), (-0.014, rr), (0.014, rr), (0.022, rr - 0.006)], (0.68, 0.0, rz), 'z', IRON_DARK)
turned('cap', [(0.0, 0.1), (0.012, 0.13), (0.05, 0.13), (0.07, 0.1)], (0.68, 0.0, 0.682), 'z', BRASS)
slab('cap line', rounded(0.26 + 2 * LINE, 0.07 + 2 * LINE, 0.025), 0.68, 0.717, 0.135, 0.137, INK)

# the firebox: brickwork round an arched mouth
FX, FZ, FW, FH = -0.12, -0.42, 0.86, 0.27
box('mortar', FX, FZ, FW, FH, -0.5, -0.45, MORTAR, 0.025)
random.seed(7)
rows, rh = 4, FH / 4
for row in range(rows):
    z = FZ - FH / 2 + rh * (row + 0.5); x = FX - FW / 2; first = True
    while x < FX + FW / 2 - 0.01:
        w = 0.065 if (first and row % 2) else 0.13; w = min(w, FX + FW / 2 - x)
        box(f'brick {row} {x:.2f}', x + w / 2, z, w - 0.012, rh - 0.012, -0.527, -0.49, random.choice(BRICKS), 0.008, 0.008, False)
        x += w; first = False
box('lintel', FX, FZ + FH / 2 + 0.002, FW + 0.05, 0.04, -0.56, -0.47, IRON_DARK, 0.012)

def arch(w, h):
    r = w / 2; spring = max(0.0, h - r * 0.42); pts = [(-r, 0), (r, 0)]
    pts += [(r * math.cos(math.pi * i / 24), spring + r * 0.42 * math.sin(math.pi * i / 24)) for i in range(25)]
    return pts

MX, MZ, MW, MH = -0.12, -0.54, 0.74, 0.215
slab('frame line', arch(MW + 0.1, MH + 0.045), MX, MZ - 0.006, -0.532, -0.53, INK)
slab('frame', arch(MW + 0.07, MH + 0.03), MX, MZ - 0.003, -0.546, -0.533, IRON, 0.008)
slab('mouth', arch(MW, MH), MX, MZ, -0.55, -0.548, HEARTH)

# the pressure dial on the front of the drum
GX, GZ, GR = -0.12, 0.1, 0.24
turned_y = -RAD - 0.012
disc('bezel', GX, GZ, GR, turned_y - 0.05, turned_y, BRASS, 0.022)
disc('face', GX, GZ, GR * 0.8, turned_y - 0.056, turned_y - 0.05, CREAM, 0.002)
for i in range(13):
    a = math.pi * 1.25 - (i / 12) * math.pi * 1.5; long_ = i % 3 == 0
    r0, r1, w = GR * (0.55 if long_ else 0.63), GR * 0.73, (0.011 if long_ else 0.006)
    c, s = math.cos(a), math.sin(a)
    pts = [(c * r0 + s * w / 2, s * r0 - c * w / 2), (c * r1 + s * w / 2, s * r1 - c * w / 2), (c * r1 - s * w / 2, s * r1 + c * w / 2), (c * r0 - s * w / 2, s * r0 + c * w / 2)]
    slab(f'tick {i}', pts, GX, GZ, turned_y - 0.06, turned_y - 0.058, RED if i >= 10 else INK)
text = bpy.data.curves.new('steam', 'FONT'); text.body = 'STEAM'; text.align_x = 'CENTER'; text.align_y = 'CENTER'; text.size = 0.048; text.offset = 0.001
label = bpy.data.objects.new('label', text); label.location = (GX, turned_y - 0.062, GZ - 0.066); label.rotation_euler = (math.pi / 2, 0, 0); text.materials.append(INK); group.objects.link(label)
for i in range(6):
    a = math.pi / 6 + i * math.pi / 3
    ball(f'bezel screw {i}', GX + math.cos(a) * GR * 0.9, turned_y - 0.05, GZ + math.sin(a) * GR * 0.9, 0.011, IRON_DARK)

# ---------------------------------------------------------------------------------------------- bars in front of the fire
grate = collection('grate')
for i in range(7):
    x = MX - MW / 2 + MW * (i + 0.5) / 7
    box(f'bar {i}', x, MZ + 0.024, 0.016, 0.048, -0.575, -0.56, IRON_DARK, 0.008, 0.006, True)
box('bar rail', MX, MZ + 0.048, MW - 0.02, 0.012, -0.59, -0.578, IRON, 0.007, 0.005, True)

# ---------------------------------------------------------------------------------------------- six frames of fire
flames = collection('flames')
FRAMES, CELL = 6, 0.28
random.seed(11)

def tongue(x, z, w, h, lean, depth, mat):
    pts = []
    for i in range(13):      # up the right side
        t = i / 12; half = w / 2 * math.sin(math.pi * (0.5 + 0.5 * t)) ** 0.8 * (1 + 0.25 * math.sin(math.pi * t))
        pts.append((half + lean * t * t, h * t))
    for i in range(11, -1, -1):
        t = i / 12; half = w / 2 * math.sin(math.pi * (0.5 + 0.5 * t)) ** 0.8 * (1 + 0.25 * math.sin(math.pi * t))
        pts.append((-half + lean * t * t, h * t))
    slab('tongue', pts, x, z, depth, depth + 0.001, mat)

for f in range(FRAMES):
    base = -f * CELL        # frame f sits in its own row, the first at the top
    for i in range(7):
        x = -0.3 + i * 0.1 + random.uniform(-0.012, 0.012)
        h = random.uniform(0.09, 0.2) * (1.0 - abs(i - 3) * 0.07); lean = random.uniform(-0.035, 0.035)
        tongue(x, base, 0.12, h, lean, 0.0 + i * 0.002, FLAME[0])
        tongue(x + random.uniform(-0.008, 0.008), base, 0.08, h * 0.7, lean * 0.7, -0.02 - i * 0.002, FLAME[1])
        tongue(x + random.uniform(-0.008, 0.008), base, 0.044, h * 0.4, lean * 0.4, -0.04 - i * 0.002, FLAME[2])

# ---------------------------------------------------------------------------------------------- the needle, pointing right
needle = collection('needle')
reach = GR * 0.66
shape = [(-0.05, -0.014), (0.0, -0.018), (reach, -0.003), (reach, 0.003), (0.0, 0.018), (-0.05, 0.014)]
slab('needle line', [(-0.058, -0.022), (0.0, -0.027), (reach + 0.008, -0.01), (reach + 0.008, 0.01), (0.0, 0.027), (-0.058, 0.022)], 0, 0, 0.01, 0.011, INK)
slab('needle', shape, 0, 0, -0.01, 0.0, RED)
disc('hub', 0, 0, 0.03, -0.05, -0.02, BRASS, 0.014)

# ---------------------------------------------------------------------------------------------- light and camera
world = bpy.data.worlds.new('room'); scene.world = world; world.use_nodes = True
bg = world.node_tree.nodes['Background']; bg.inputs['Color'].default_value = (0.8, 0.82, 0.86, 1); bg.inputs['Strength'].default_value = 0.55

def sun(name, towards, power, colour):
    light = bpy.data.lights.new(name, 'SUN'); light.energy = power; light.color = colour; light.angle = math.radians(18)
    ob = bpy.data.objects.new(name, light); ob.rotation_euler = Vector(towards).normalized().to_track_quat('-Z', 'Y').to_euler(); scene.collection.objects.link(ob)

sun('key', (0.55, 0.62, -0.6), 2.6, (1.0, 0.95, 0.86))     # from the upper left
sun('rim', (-0.7, 0.35, 0.25), 0.8, (0.75, 0.84, 1.0))

cam_data = bpy.data.cameras.new('flat'); cam_data.type = 'ORTHO'; cam_data.sensor_fit = 'HORIZONTAL'
cam = bpy.data.objects.new('flat', cam_data); cam.rotation_euler = (math.pi / 2, 0, 0); scene.collection.objects.link(cam); scene.camera = cam

scene.render.engine = 'CYCLES'; scene.cycles.samples = 96; scene.cycles.use_denoising = True; scene.cycles.filter_width = 1.2
scene.cycles.transparent_max_bounces = 16
scene.render.film_transparent = True
scene.view_settings.view_transform = 'Standard'; scene.view_settings.look = 'None'
# WebP keeps the pictures about a fifth of the size of PNG, which matters inside a one-file game
scene.render.image_settings.file_format = 'WEBP'; scene.render.image_settings.color_mode = 'RGBA'; scene.render.image_settings.quality = 86

def render(name, only, cx, cz, w, h):
    for c in (body, grate, flames, needle): c.hide_render = c != only
    scene.render.resolution_x = round(w * PPM); scene.render.resolution_y = round(h * PPM)
    cam_data.ortho_scale = scene.render.resolution_x / PPM; cam.location = (cx, -10, cz)
    scene.render.filepath = os.path.join(HERE, name + '.webp'); bpy.ops.render.render(write_still=True)

# (centre and size in game metres; the game draws each picture back at the same place)
render('boiler-body', body, 0.0, 0.0, 2.0, 1.6015625)
render('boiler-grate', grate, MX, MZ + 0.05, 0.8125, 0.125)
render('boiler-flames', flames, 0.0, CELL - CELL * FRAMES / 2, 0.8125, CELL * FRAMES)
render('boiler-needle', needle, 0.0, 0.0, 0.375, 0.375)
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(HERE, 'boiler.blend'), compress=True)
print('BOILER DONE')
