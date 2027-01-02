"""Builds every part of the Mercedes-Benz C 300 (W206, AMG Line) as triangles and saves them for `assemble.py`.

Run with: python3 tools/vehicles/c300-w206/build.py <output.npz>
"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [HERE, os.path.dirname(HERE)]
import numpy as np
from body import AXLE, COLUMNS, ROWS, Photos, normals_of, solve
from interior import STEERING_WHEEL, interior
from shapes import circle, closed_grid, lathe, loft, rounded, rounded_box, sweep
from surface import Mesh, Sheet, cut, flange, grid_mesh, join, signed_distance, smooth_closed, smooth_open
from wheel import RADIUS as TYRE_RADIUS, star, wheel_parts

L, R = -1, 1  # sides of the car a photo shows
parts = {}
def add(node, material, *meshes, both=False):
    meshes = [m for m in meshes if m is not None]
    if both: meshes = [m.both() for m in meshes]
    parts.setdefault((node, material), []).extend(meshes)

# ---------------------------------------------------------------- the surface
grid, normals = solve()
photos = Photos(os.path.join(HERE, 'cameras.json'), grid, normals)
def press(distance, depth, soft):
    """Pushes the surface in where the distance is negative, with a soft edge."""
    t = np.clip(0.5 - distance / soft, 0, 1)
    return -depth * t * t * (3 - 2 * t)
flat = grid.reshape(-1, 3)
x, y, z = flat.T
move = np.zeros(len(flat))
# Number plate recess in the boot lid, hollows behind the handles.
move += np.where(y < -2.2, press(np.maximum(np.abs(x) - .30, np.abs(z - .775) - .085), .016, .05), 0)
HANDLES = ((-.020, .836), (-1.045, .868))
for at, height in HANDLES:
    move += press((np.hypot((y - at) / 1.9, z - height) - .036) * np.where(x > .6, 1, 99), .012, .03)
# Two ridges along the bonnet, and the hollow in the lower doors that catches the light.
ridge = x - np.interp(y, [.9, 1.5, 2.0], [.40, .45, .50])
move += .008 * np.exp(-(ridge / .045) ** 2) * np.clip((y - .95) / .3, 0, 1) * np.clip((1.98 - y) / .3, 0, 1) * (z > .7)
low = np.interp(y, [-1.0, .95], [.43, .35])
move -= .014 * np.exp(-((z - low) / .055) ** 2) * np.clip((1.02 - np.abs(y + .03)) / .35, 0, 1) * (x > .7)
# The spoiler edge on the boot lid.
move += .010 * np.exp(-((z - 1.018) / .016) ** 2) * (y < -2.16) * np.clip((.58 - x) / .12, 0, 1)
grid = grid + normals * move.reshape(grid.shape[:2])[..., None]
normals = normals_of(grid)
sheet = Sheet(grid, normals)
smooth = photos.sheet
body = grid_mesh(grid, normals)
TOP = grid.shape[1] - 1
LAST = len(grid) - 1
BEYOND = TOP + 3  # past the centre line, for outlines that cross it

def opening(mesh, outline, frame=0.014, material='paint', where=None):
    """Cuts an outline given in grid coordinates. Returns the rest and the piece that was inside."""
    near = signed_distance(mesh.t, outline)
    if where is not None: near = np.where(where, near, 9)
    outside, inside, edges = cut(mesh, near)
    if frame: add('Body', material, flange(edges, frame), both=True)
    return outside, inside
def centred(points, column):
    """Snaps the ends of a half outline to the centre line at the nose or the tail."""
    points = points.copy(); points[0, 0] = points[-1, 0] = column; return points
def across_nose(top, bottom):
    """An outline that reaches over the centre line of the nose."""
    top, bottom = top.copy(), bottom.copy(); top[0, 0] = bottom[-1, 0] = 0
    return np.concatenate([[[-3, top[0, 1]]], top, bottom, [[-3, bottom[-1, 1]]]])
def gap(coordinates, samples=90, mirrored=True, width=.0042, material='gap', lift=.0016):
    add('Body', material, sheet.ribbon(smooth_open(coordinates, samples), width, lift), both=mirrored)
def line_at(coordinates, depth, samples=24):
    q = smooth_open(coordinates, samples); return sheet.at(q) + sheet.normal_at(q) * depth
def over_centre(path):
    """Continues a path that starts on the centre line to the other side."""
    path = path.copy(); path[0, 0] = 0
    return np.concatenate([path[:0:-1] * [-1, 1, 1], path])

# ---------------------------------------------------------------- openings in the nose
arch = (np.hypot((np.abs(body.p[:, 1]) - AXLE) / .385, (body.p[:, 2] - TYRE_RADIUS) / .358) - 1) * .37
arch = np.where(body.p[:, 0] < .55, 1, arch)
body, _, edges = cut(body, arch)
add('Body', 'paint', flange(edges, .035, direction=(-1, 0, 0)), both=True)

head = smooth_closed(photos.trace('M', [(462,572),(480,560),(500,555),(560,545),(620,538),(648,538),(665,541),(683,549),(672,562),(655,578),(635,592),(605,604),(570,609),(520,609),(500,606),(480,592)], L), 130, sharp=(0, 7))
body, head_lens = opening(body, head, .035, 'gloss')
g1 = smooth_open(photos.trace('F', [(640,539),(700,540),(760,541),(820,543),(870,548),(905,560),(930,582),(950,606),(960,628)], L), 50)
g2 = smooth_open(photos.trace('F', [(960,628),(958,643),(948,653),(920,662),(860,674),(800,680),(720,685),(640,686)], L), 44)
body, grille_back = opening(body, across_nose(g1, g2[1:]), .050, 'gloss')
i1 = smooth_open(photos.trace('F', [(640,709),(720,709),(805,709),(850,706),(920,697),(960,684),(1000,677),(1050,674),(1085,677),(1100,686)], L), 50)
i2 = smooth_open(photos.trace('F', [(1100,686),(1107,712),(1111,750),(1108,794)], L), 20)
i3 = smooth_open(photos.trace('F', [(1108,794),(1060,797),(1030,797),(1000,786),(960,764),(930,747),(900,737),(870,734),(805,734),(720,734),(640,734)], L), 50)
body, intake_back = opening(body, across_nose(np.concatenate([i1, i2[1:]]), i3[1:]), .045, 'paint')
l1 = smooth_open(photos.trace('F', [(640,764),(720,764),(805,763),(850,764),(880,768),(905,777),(940,795),(980,820),(1003,833)], L), 44)
l2 = smooth_open(photos.trace('F', [(1003,833),(950,826),(900,822),(850,821),(740,822),(640,823)], L), 36)
body, lower_back = opening(body, across_nose(l1, l2[1:]), .045, 'paint')

# ---------------------------------------------------------------- openings in the tail
lamp = smooth_closed(photos.trace('Q', [(552,402),(600,395),(660,386),(720,378),(780,372),(838,370),(860,375),(878,392),(872,408),(850,430),(825,448),(810,456),(790,457),(740,449),(683,440),(620,424),(580,412)], R), 130, sharp=(0, 7))
body, lamp_cover = opening(body, lamp, .030, 'gloss')
reflector = smooth_closed(photos.trace('T', [(938,679),(980,678),(1030,679),(1080,681),(1105,687),(1092,693),(1030,693),(970,691),(952,688)], R), 60, sharp=(0, 4))
body, reflector_cover = opening(body, reflector, .006, 'gloss')
slit = smooth_closed(photos.trace('Q', [(846,560),(857,578),(866,610),(869,640),(865,655),(858,640),(851,608),(846,580)], R), 50, sharp=(0, 4))
body, slit_back = opening(body, slit, .03)
# The black lower part of the rear bumper, up to the wheel arch.
edge_line = np.concatenate([photos.trace('T', [(640,760),(760,760),(850,758),(900,748),(930,740),(980,738),(1060,738),(1090,744),(1115,762),(1138,793)], R), photos.trace('Q', [(838,699),(870,710),(926,722)], R)])
edge_line[0, 0] = LAST
edge_line = smooth_open(edge_line, 90)
# Trapezoid outlets, on both sides of the middle.
pipe = smooth_closed(photos.trace('T', [(935,789),(960,784),(1070,784),(1085,793),(1093,820),(1090,838),(1078,842),(972,841),(955,835),(940,808)], R), 64)
body, pipe_back = opening(body, pipe, .07, 'gloss')
diffuser_shape = np.concatenate([[[LAST + 3, edge_line[0, 1]]], edge_line, [[edge_line[-1, 0] - 2, -2]], [[LAST + 3, -2]]])
body, diffuser = opening(body, diffuser_shape, 0)
add('Body', 'plastic', diffuser, both=True)

# ---------------------------------------------------------------- glass
pane = photos.trace('S', [(470,449),(482,431),(500,416),(520,400),(545,384),(580,366),(610,356),(650,349),(700,346),(750,346),(800,349),(850,357),(890,367),(920,379),(945,395),(965,414),(977,433),(900,435),(760,438),(640,443),(540,447)], L)
pane = smooth_closed(pane, 150, sharp=(0, 16))
body, side_pane = opening(body, pane, .012, 'gloss')
COWL = sheet.locate([(0,.885,1.043),(.25,.870,1.036),(.45,.835,1.020),(.60,.785,.995),(.690,.735,.972)])
COWL[0, 1] = TOP
pillar = photos.trace('F', [(970,360),(955,337),(930,300),(900,259),(880,233),(866,214)], L)
header = sheet.locate([(.50,.055,1.392),(.33,.095,1.400),(.16,.112,1.404),(0,.118,1.405)])
header[-1, 1] = TOP
screen_shape = np.concatenate([[[COWL[0, 0], BEYOND]], smooth_open(COWL, 30), smooth_open(pillar, 30), smooth_open(header, 24), [[header[-1, 0], BEYOND]]])
body, screen = opening(body, screen_shape, .012, 'gloss')
r_front = header[::-1].copy() + [.9, 0]
rail = sheet.locate([(.522,-.02,1.392),(.522,-.25,1.402),(.520,-.5,1.408),(.514,-.75,1.402),(.505,-1.0,1.377),(.492,-1.155,1.352)])
r_back = sheet.locate([(.488,-1.165,1.349),(.25,-1.180,1.377),(0,-1.186,1.386)]); r_back[-1, 1] = TOP
roof_shape = np.concatenate([[[r_front[0, 0], BEYOND]], r_front, smooth_open(rail, 40), smooth_open(r_back, 20), [[r_back[-1, 0], BEYOND]]])
body, roof_glass = opening(body, roof_shape, .006, 'gloss')
b_top = smooth_open(photos.trace('T', [(640,182),(760,184),(860,196),(917,207),(945,221),(970,247),(1000,288),(1021,325)], R), 60)
b_low = smooth_open(photos.trace('T', [(1021,325),(960,322),(880,318),(800,315),(720,312),(640,311)], R), 40)
b_top[0, 1] = b_low[-1, 1] = TOP
back_shape = np.concatenate([[[b_top[0, 0], BEYOND]], b_top, b_low[1:], [[b_low[-1, 0], BEYOND]]])
body, back_pane = opening(body, back_shape, .012, 'gloss')
add('Body', 'paint', body, both=True)
add('Body', 'gloss', roof_glass, both=True)

# The side glass is divided by the black middle pillar and the bar in the rear door.
def strip(mesh, points):
    outline = photos.trace('S', points, L)
    near = signed_distance(mesh.t, outline)
    rest, piece, _ = cut(mesh, near); return rest, piece
side_pane, post = strip(side_pane, [(688,446),(712,340),(742,340),(734,446)])
side_pane, bar = strip(side_pane, [(893,442),(897,355),(903,355),(901,442)])
side_pane, flag = strip(side_pane, [(440,456),(512,455),(505,425),(500,408),(470,425)])
add('Body', 'gloss', post, bar, flag, both=True)
for pane_mesh in (side_pane, screen, back_pane): add('Body', 'glass', pane_mesh.offset(-.003), both=True)
# Black print around the fixed windows.
def border(outline, width):
    q = smooth_open(outline, 120); add('Body', 'gloss', sheet.ribbon(q, width, -.0015), both=True)
border(np.concatenate([smooth_open(COWL, 30), smooth_open(pillar, 30), smooth_open(header, 24)]), .050)
border(np.concatenate([b_top, b_low[1:]]), .040)
# The bright frame of the side windows.
gap(np.r_[pane, pane[:1]], 220, width=.013, material='chrome', lift=.003)

# ---------------------------------------------------------------- panel gaps
bonnet = photos.trace('F', [(640,467),(720,470),(800,478),(870,486),(925,489),(945,497),(962,506),(981,517)], L); bonnet[0, 0] = 0
gap(bonnet)
gap(photos.trace('M', [(636,538),(650,524),(700,497),(760,475),(800,461),(810,450),(816,434),(815,421)], L))
gap(sheet.locate([(.700,.745,.965),(.60,.800,.992),(.45,.850,1.018),(.25,.887,1.036),(0,.902,1.044)]), width=.012)
gap(photos.trace('S', [(470,420),(450,436),(434,452),(423,470),(417,500),(414,530),(415,560),(419,590),(423,615),(427,634)], L))
gap(photos.trace('S', [(339,637),(427,634),(560,631),(697,626),(800,622),(882,620)], L))
gap(photos.trace('S', [(712,442),(706,470),(700,500),(698,550),(698,590),(698,625)], L))
gap(photos.trace('S', [(986,441),(986,455),(975,472),(955,495),(930,518),(905,540),(890,560),(880,585),(874,605),(871,620)], L))
gap(photos.trace('M', [(683,549),(700,555),(713,563),(722,571)], L), 24)
gap(photos.trace('S', [(1056,543),(1085,537),(1110,528),(1122,519),(1135,505),(1146,486)], L), 40)
gap(photos.trace('T', [(1021,327),(1035,336),(1044,352),(1046,372),(1041,395),(1033,419)], R), 40)
lid = photos.trace('T', [(1005,490),(990,515),(970,548),(950,572),(925,588),(880,600),(800,609),(720,616),(640,619)], R); lid[-1, 0] = LAST
gap(lid)
gap(photos.trace('T', [(905,166),(911,186),(917,207)], R), 16)
fuel = smooth_closed(photos.trace('Q', [(897,357),(915,354),(930,358),(945,372),(962,395),(966,410),(960,420),(945,421),(932,411),(912,385)], R), 50)
gap(np.r_[fuel, fuel[:1]], 60, mirrored=False, width=.0036)

# ---------------------------------------------------------------- nose details
add('Body', 'gloss', grille_back.offset(-.046), both=True)
spot = lambda x, z: sheet.locate([(x, np.interp(x, [0, .3, .5], [2.225, 2.19, 2.11]), z)])[0]
edge_pts = np.concatenate([g1, g2[1:]])
half = np.stack([sheet.at(edge_pts)[:, 0], sheet.at(edge_pts)[:, 2]], 1)
half = np.concatenate([half, [[-.2, half[-1, 1]], [-.2, half[0, 1]]]])
STAR_Z = float(photos.sheet.at(photos.trace('F', [(640, 615)], L))[0, 2])
cells = []
for row in range(-9, 10):
    for column in range(0, 18):
        cells.append(((column + (row % 2) * .5) * .0325, STAR_Z + row * .0162))
cells = np.array(cells)
inside = signed_distance(cells, half) < -.008
keep = inside & (np.hypot(cells[:, 0], cells[:, 1] - STAR_Z) > .092) & (np.abs(cells[:, 1] - STAR_Z - .003) > .012)
turn_forward = np.array([[0, 1, 0], [1, 0, 0], [0, 0, 1.0]])
for cx, cz in cells[keep]:
    c = spot(cx, cz); at, n = sheet.at(c[None])[0], sheet.normal_at(c[None])[0]
    one = star((0, 0, 0), .0105, .0035, waist=.20).transformed(turn_forward)
    one = one.moved(at - n * .016)
    add('Body', 'chrome', one, both=cx > .001)
bar = np.array([sheet.at(spot(q, STAR_Z + .004)[None])[0] for q in np.linspace(.080, .462, 12)]) - [0, .004, 0]
add('Body', 'chrome', sweep(bar, rounded(.022, .020, 10, 3), up=(0, 1, 0), scale=np.linspace(1, .62, 12)), both=True)
nose_y = sheet.at(spot(0, STAR_Z)[None])[0, 1]
def emblem(at, size, normal, backing=True):
    """The maker's star in its ring."""
    n = np.asarray(normal, float); n /= np.linalg.norm(n)
    up = np.array([0, 0, 1.0]) - n * n[2]; up /= np.linalg.norm(up)
    m = np.stack([n, np.cross(up, n), up], 1)
    t = np.linspace(0, 2 * np.pi, 44, endpoint=False)
    ring = np.asarray(at) + size * .93 * (np.cos(t)[:, None] * m[:, 1] + np.sin(t)[:, None] * up)
    add('Body', 'chrome', sweep(ring, circle(size * .075, 8), up=n, closed=True))
    add('Body', 'chrome', star((0, 0, 0), size * .92, size * .13, waist=.19).transformed(m, at))
    if backing: add('Body', 'gloss', lathe([(-.012, size * .92), (-.002, size * .88), (-.001, .0001)], 36).transformed(m, at))
emblem((0, nose_y + .006, STAR_Z), .084, (0, 1, .05))
front_badge = photos.trace('F', [(640, 488)], L)
emblem(sheet.at(front_badge)[0] * [0, 1, 1] + sheet.normal_at(front_badge)[0] * .003, .026, sheet.normal_at(front_badge)[0] * [0, 1, 1])

add('Body', 'plastic', intake_back.offset(-.040), lower_back.offset(-.042), both=True)
for pts in ([(925,750),(1000,746),(1060,741),(1094,736)], [(958,766),(1020,762),(1060,757),(1098,750)], [(850,722),(930,714),(1000,703),(1092,697)]):
    add('Body', 'plastic', sweep(line_at(photos.trace('F', pts, L), -.020, 14), rounded(.030, .006, 8, 3)), both=True)
for px in (720, 800, 850):
    q = line_at(photos.trace('F', [(px, 768), (px, 818)], L), -.022, 4)
    add('Body', 'plastic', sweep(q, rounded(.008, .030, 8, 3), up=(0, 1, 0)), both=True)
# The dark slot around the white fin at the corner, and the bright edge along the bottom.
gap(photos.trace('F', [(1103,683),(1118,696),(1129,722),(1134,755),(1131,785),(1118,805),(1095,816),(1060,824),(1030,829),(1003,832)], L), 60, width=.011, material='gloss')
chrome_lip = photos.trace('F', [(640,836),(760,835),(880,834),(920,836),(960,841),(1000,841),(1050,836),(1090,826),(1112,815)], L); chrome_lip[0, 0] = 0
gap(chrome_lip, 70, width=.010, material='chrome', lift=.004)

# ---------------------------------------------------------------- headlights
add('Body', 'lens', head_lens, both=True)
add('Body', 'gloss', head_lens.offset(-.060), both=True)
def facing_lamp(centre, direction, profile, material, segments=24):
    """A turned shape whose axis points along `direction`."""
    d = np.asarray(direction, float); d /= np.linalg.norm(d)
    a = np.cross(d, [0, 0, 1.0]); a /= np.linalg.norm(a); b = np.cross(d, a)
    add('Body', material, lathe(profile, segments).transformed(np.stack([d, a, b], 1), centre), both=True)
for pixel, size in (((530, 582), 1.0), ((588, 576), .95)):
    c = photos.trace('M', [pixel], L)
    at = sheet.at(c)[0] - sheet.normal_at(c)[0] * .034
    facing_lamp(at, (.20, 1, .04), [(-.02, .027 * size), (.012, .027 * size), (.014, .023 * size), (.008, .021 * size)], 'chrome')
    facing_lamp(at, (.20, 1, .04), [(.006, .0215 * size), (.013, .016 * size), (.016, .008 * size), (.017, .0001)], 'lamp_head')
# Daytime light: the brow along the top edge with its hook at the inner end.
add('Body', 'lamp_drl', sweep(line_at(photos.trace('M', [(655,545),(620,545),(560,552),(505,562),(478,572)], L), -.010, 30), rounded(.010, .007, 6, 3)), both=True)
add('Body', 'lamp_drl', sweep(line_at(photos.trace('M', [(477,573),(488,587),(503,600)], L), -.010, 10), rounded(.008, .006, 6, 3)), both=True)
add('Body', 'lamp_indicator', sweep(line_at(photos.trace('M', [(652,553),(615,554),(560,561)], L), -.012, 16), rounded(.006, .005, 6, 3)), both=True)

# ---------------------------------------------------------------- tail lamps
add('Body', 'lens_red', lamp_cover, reflector_cover, both=True)
add('Body', 'gloss', lamp_cover.offset(-.028), both=True)
add('Body', 'lamp_tail', reflector_cover.offset(-.004).colored(.3), both=True)
def glow(points, width, material, depth=-.011, height=.006):
    add('Body', material, sweep(line_at(photos.trace('Q', points, R), depth, 22), rounded(width, height, 6, 3), up=(0, -1, 0)), both=True)
glow([(574,404),(640,395),(715,385),(780,379),(838,377),(862,388)], .007, 'lamp_tail')
glow([(590,411),(650,425),(715,440),(780,450),(812,449),(845,425),(864,396)], .007, 'lamp_tail')
glow([(700,396),(760,390),(835,388)], .008, 'lamp_tail')
glow([(690,408),(760,404),(838,402)], .013, 'lamp_brake')
glow([(720,423),(780,426),(828,421)], .013, 'lamp_indicator')
glow([(604,404),(630,403),(652,404)], .013, 'lamp_reverse')
q = photos.trace('Q', [(720,378),(683,440)], R)
gap(q, 14, width=.006, material='gloss', lift=.002)
high = sheet.at(sheet.locate(np.c_[np.linspace(0, .15, 8), np.full(8, -1.265), np.full(8, 1.355)])); high[0, 0] = 0
add('Body', 'lamp_brake', sweep(over_centre(high + [0, -.002, -.010]), rounded(.012, .010, 6, 3)))

# ---------------------------------------------------------------- tail details
add('Body', 'plastic', slit_back.offset(-.022), both=True)
trim = photos.trace('T', [(640,777),(760,777),(855,775),(900,768),(940,760),(1000,757),(1060,757),(1085,763),(1101,777),(1113,797)], R); trim[0, 0] = LAST
gap(trim, 80, width=.020, material='chrome', lift=.005)
gap(np.r_[pipe, pipe[:1]], 80, width=.012, material='chrome', lift=.006)
add('Body', 'gloss', pipe_back.offset(-.068), both=True)
for px in (700, 770, 840):
    q = line_at(photos.trace('T', [(px, 812), (px, 838)], R), .006, 4)
    add('Body', 'plastic', sweep(q, rounded(.012, .034, 8, 3), up=(0, -1, 0)), both=True)
rear_star = photos.trace('T', [(643, 390)], R)
emblem(sheet.at(rear_star)[0] * [0, 1, 1] + sheet.normal_at(rear_star)[0] * .004, .044, sheet.normal_at(rear_star)[0] * [0, 1, 1], backing=False)
# Model name, drawn as strokes. Coordinates are in letter heights.
LETTERS = {'C': [[(.62,.85),(.5,1),(.12,1),(0,.85),(0,.15),(.12,0),(.5,0),(.62,.15)]], '3': [[(0,1),(.62,1),(.62,0),(0,0)], [(.12,.52),(.62,.52)]], '0': [[(0,0),(0,1),(.62,1),(.62,0),(0,0)]]}
pen = 0
for letter in 'C300':
    for stroke in LETTERS[letter]:
        q = np.array(stroke, float)
        q = np.concatenate([np.linspace(a, b, 4)[:-1] for a, b in zip(q, q[1:])] + [q[-1:]])
        along, height = .560 - (pen + q[:, 0]) * .034, .960 + q[:, 1] * .031
        places = sheet.locate(np.c_[along, np.interp(along, [.40, .56], [-2.37, -2.31]), height])
        add('Body', 'chrome', sweep(sheet.at(places) + sheet.normal_at(places) * .002, rounded(.0045, .004, 6, 3), up=(0, -1, 0)).mirrored())
    pen += .95
plate = rounded_box((.305, .008, .152), .004, 2)
c = sheet.locate([(0, -2.44, .775)])[0]; n = sheet.normal_at(c[None])[0]; tip = np.arctan2(n[2], -n[1])
cs, sn = np.cos(-tip), np.sin(-tip); lean = np.array([[1, 0, 0], [0, cs, -sn], [0, sn, cs]])
at = sheet.at(c[None])[0] * [0, 1, 1] + n * [0, .006, .006]
add('Body', 'plate', plate.transformed(lean, at)); add('Body', 'plastic', rounded_box((.320, .006, .166), .004, 2).transformed(lean, at - n * .003))

# ---------------------------------------------------------------- doors: mirrors and handles
mirror = []
for s, (w, h) in zip(np.linspace(0, 1, 9), [(.07, .05), (.15, .095), (.195, .125), (.212, .138), (.216, .142), (.212, .141), (.206, .138), (.198, .133), (.190, .127)]):
    mirror.append(((.910 - .012 * s, .565 - .135 * s, 1.038), w, h, 2.8, (1, .14, 0), (0, 0, 1)))
shell = loft(mirror, 28)
upper, under, _ = cut(shell, shell.p[:, 2] - 1.000)
add('Body', 'paint', upper, both=True); add('Body', 'gloss', under, both=True)
add('Body', 'reflector', loft([((.898, .4285, 1.038), .172, .110, 2.9, (1, .14, 0), (0, 0, 1)), ((.898, .4265, 1.038), .170, .108, 2.9, (1, .14, 0), (0, 0, 1))], 26), both=True)
add('Body', 'gloss', loft([((.770, .47, .952), .15, .030, 3, (0, 1, 0), (0, 0, 1)), ((.815, .485, .958), .11, .028, 3, (0, 1, 0), (0, 0, 1)), ((.865, .50, .978), .075, .034, 3, (0, 1, 0), (.3, 0, 1))], 16), both=True)
add('Body', 'lamp_indicator', sweep(np.array([[.86, .628 - .04, 1.006], [.94, .605 - .035, 1.006], [1.012, .555 - .03, 1.006]]), rounded(.010, .010, 6, 3)), both=True)
for at, height in HANDLES:
    ys = np.linspace(at + .115, at - .115, 13)
    q = smooth.at(smooth.locate(np.c_[np.full(13, .87), ys, np.full(13, height)]))
    bulge = np.sin(np.linspace(0, np.pi, 13))
    add('Body', 'paint', sweep(q + np.c_[.006 + .018 * bulge ** .5, 0 * ys, 0 * ys], rounded(.030, .014, 12, 2.6), up=(1, 0, 0), scale=.62 + .38 * bulge ** .5), both=True)
    add('Body', 'chrome', sweep(q + np.c_[.014 + .018 * bulge ** .5, 0 * ys, 0 * ys - .004], rounded(.005, .004, 6, 3), up=(1, 0, 0)), both=True)
# Sill blade of the AMG Line.
sill = grid[COLUMNS[7] - 1:COLUMNS[14] + 3, 0]
sill = sill[np.abs(np.abs(sill[:, 1]) - AXLE) > .375]
add('Body', 'paint', sweep(sill + [.004, 0, .012], rounded(.050, .030, 10, 3.5), up=(0, 0, 1)), both=True)
add('Body', 'plastic', sweep(sill + [-.02, 0, -.008], rounded(.05, .018, 8, 3)), both=True)
# Wipers and the tray below the windscreen.
tray = sheet.at(smooth_open(COWL, 24))
tray = closed_grid(np.stack([tray + [0, .035, -.002], tray + [0, .0, -.016], tray + [0, -.05, -.05]], 1), wrap_v=False)
add('Body', 'plastic', tray if tray.n[:, 2].mean() > 0 else tray.flipped(), both=True)
for a, b in (((-.56, .66), (.04, .80)), ((.02, .80), (.58, .62))):
    s = np.linspace(0, 1, 10)
    pts = np.c_[np.abs(a[0] + (b[0] - a[0]) * s), a[1] + (b[1] - a[1]) * s, np.full(10, 1.06)]
    c = sheet.locate(pts); q = sheet.at(c) + sheet.normal_at(c) * .008; q[:, 0] = a[0] + (b[0] - a[0]) * s
    add('Body', 'plastic', sweep(q, rounded(.012, .012, 6, 3)))

# ---------------------------------------------------------------- underneath
t = np.linspace(np.radians(-25), np.radians(205), 26)
for axle in (AXLE, -AXLE):
    ring = np.stack([0 * t, axle + np.cos(t) * .383, TYRE_RADIUS + np.sin(t) * .356], 1)
    ring[:, 2] = np.maximum(ring[:, 2], .18)
    shell = closed_grid(np.stack([ring + [.88, 0, 0], ring + [.72, 0, 0], ring + [.52, 0, 0]], 1), wrap_v=False)
    shell = shell if shell.n[39, 2] < 0 else shell.flipped()
    wall = closed_grid(np.stack([ring + [.52, 0, 0], np.broadcast_to([.52, axle, .32], ring.shape)], 1), wrap_v=False)
    wall = wall if wall.n[:, 0].mean() > 0 else wall.flipped()
    # The edge of the liner follows the body, which is narrower towards the bumpers.
    shell.p[:, 0] = np.minimum(shell.p[:, 0], np.interp(np.abs(shell.p[:, 1]), [1.0, 1.43, 1.65, 1.85], [.86, .885, .860, .80]))
    add('Body', 'fabric', shell, wall, both=True)
edge = grid[:, 0].copy()
near_wheel = np.abs(np.abs(edge[:, 1]) - AXLE) < .40
edge[near_wheel, 0] = np.minimum(edge[near_wheel, 0], .52)
floor = closed_grid(np.stack([edge + [0, 0, -.002], edge * [.5, 1, 1] + [0, 0, -.012], edge * [0, 1, 1] + [0, 0, -.012]], 1), wrap_v=False)
add('Body', 'plastic', floor if floor.n[:, 2].mean() < 0 else floor.flipped(), both=True)

# ---------------------------------------------------------------- inside and wheels
# The roof lining is the inside of what remains between the windows.
whole = join([body, post])
lining = cut(whole, np.minimum(whole.p[:, 2] - .955, 1.20 - np.abs(whole.p[:, 1] + .55)))[0]
add('Interior', 'interior', lining.offset(-.018).flipped().colored(.055), both=True)
add('Interior', 'interior', roof_glass.offset(-.020).flipped().colored(.045), both=True)
interior(add, sheet, COLUMNS, ROWS)
wheel_parts(add)

# A closed, simple shape that casts the car's shadow.
coarse = lambda g, a, b: np.concatenate([g[:-1:a], g[-1:]])[:, np.r_[np.arange(0, g.shape[1] - 1, b), g.shape[1] - 1]]
shadow = grid_mesh(coarse(grid - normals * .012, 5, 5), coarse(normals, 5, 5))
hole = np.where(shadow.p[:, 0] < .55, 1, (np.hypot((np.abs(shadow.p[:, 1]) - AXLE) / .385, (shadow.p[:, 2] - TYRE_RADIUS) / .358) - 1))
add('Shadow', 'shadow', cut(shadow, hole)[0], both=True)

# ---------------------------------------------------------------- output
output = {'steering.position': np.array(STEERING_WHEEL['position']), 'steering.lean': STEERING_WHEEL['lean']}
# Parts that differ only in colour share a material, because every material costs a draw call.
SAME = {
    ('Body', 'gap'): ('Body', 'trim', .05), ('Body', 'plastic'): ('Body', 'trim', .45), ('Body', 'plate'): ('Body', 'trim', 8),
    ('Body', 'reflector'): ('Body', 'chrome', .8), ('Interior', 'lamp_dials'): ('Body', 'lamp_dials', 1),
    ('WheelSpin', 'rim'): ('WheelSpin', 'metal', 1), ('WheelSpin', 'disc'): ('WheelSpin', 'metal', 1),
    ('HubRearward', 'caliper'): ('HubRearward', 'metal', 1), ('HubForward', 'caliper'): ('HubForward', 'metal', 1),
}
TRIM = .05  # base colour of matt black parts
merged, total = {}, 0
for key, meshes in parts.items():
    node, material, shade = SAME.get(key, (*key, 1))
    if material == 'trim': meshes = [m.colored(np.minimum(m.c * shade * TRIM, .8)) for m in meshes]
    elif material == 'chrome': meshes = [m.colored(m.c * shade * .75) for m in meshes]
    merged.setdefault((node, material), []).extend(meshes)
for (node, material), meshes in merged.items():
    m = join(meshes)
    a, b, c = (m.p[m.f[:, k]] for k in range(3))
    m.f = m.f[np.linalg.norm(np.cross(b - a, c - a), axis=1) > 1e-10]
    assert np.isfinite(m.p).all() and np.isfinite(m.n).all(), (node, material)
    key = f'{node}|{material}'
    output |= {key + '.p': m.p, key + '.n': m.n, key + '.f': m.f, key + '.c': m.c}
    total += len(m.f)
    print(f'{key:28s}{len(m.f):7d} triangles')
print('total', total)
np.savez(sys.argv[1], **output)
