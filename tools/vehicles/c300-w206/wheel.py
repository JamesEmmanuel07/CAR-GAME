"""The 19 inch AMG multi-spoke wheel with a 225/40 tyre. Modelled for the right side: the outside faces +x."""
import numpy as np
from shapes import circle, closed_grid, lathe, loft, rounded_box, sweep
from surface import join

RADIUS, HALF_WIDTH, BEAD = .331, .1125, .2445
SPOKES = 20
AROUND = lambda a: np.array([0, np.cos(a), np.sin(a)])
ACROSS = lambda a: np.array([0, -np.sin(a), np.cos(a)])


def fix(mesh, inward=False):
    """Turned parts should face away from their axis, or towards it, and outwards from the car."""
    radial = mesh.p * [0, 1, 1]; radial /= np.linalg.norm(radial, axis=1, keepdims=True) + 1e-9
    score = (mesh.n * radial).sum() * (-1 if inward else 1) + mesh.n[:, 0].sum()
    return mesh if score > 0 else mesh.flipped()


def tyre():
    # Tread grooves are part of the profile. Cuts across the shoulders are narrow dark strips.
    blocks = 40
    a = np.arange(blocks) * 2 * np.pi / blocks
    angles = np.sort(np.r_[a, a + 2 * np.pi / blocks * .84])
    r = RADIUS
    half = [(.092, BEAD), (.106, .254), (.1095, .262), (.1125, .279), (.1105, .301), (.103, .319), (.092, .327), (.070, .3298)]
    grooves = []
    for x in (.050, .017, -.017, -.050):
        grooves += [(x + .005, r), (x + .004, r - .007), (x - .004, r - .007), (x - .005, r)]
    profile = np.array(half + grooves + [(-x, y) for x, y in half[::-1]])
    rubber, dark = np.array([.016, .016, .017]), np.array([.006, .006, .006])
    colors = []
    for a, b in zip(profile, profile[1:]):
        x, y = (a + b) / 2
        if y < r - .003 and abs(x) < .06: colors.append(dark)
        elif abs(x) > .072 and y > .318: colors.append(np.where((np.arange(len(angles)) % 2 == 1)[:, None], dark, rubber))
        # The maker's raised lettering reads as a lighter band from a distance.
        else: colors.append(rubber * (1.35 if .262 < y < .29 else 1))
    m = lathe(profile[::-1], angles=angles, normals_sharp=35, colors=colors[::-1])
    radial = m.p * [0, 1, 1]
    middle = radial / np.linalg.norm(radial, axis=1, keepdims=True) * .285
    return m if ((m.p - middle) * m.n).sum() > 0 else m.flipped()


def rim():
    bright, dark = np.array([.50, .49, .48]), np.array([.060, .058, .060])
    lip = [(.099, .2415), (.1035, .2500), (.1010, .2540), (.0965, .2525)]
    barrel = [(.0985, .2420), (.088, .2340), (.050, .2270), (-.060, .2300), (-.100, .2420)]
    parts = [fix(lathe(barrel, 56, normals_sharp=50), inward=True).colored(dark), fix(lathe(lip, 64, normals_sharp=40)).colored(bright)]
    s = np.array([0, .3, .65, 1.0])
    for k in range(SPOKES):
        angle = k * 2 * np.pi / SPOKES
        # Spokes lean alternately, which makes the pairs of the original.
        turn = angle + (-1) ** k * np.array([.045, .030, .010, -.012])
        reach = .055 + s * .187
        width = np.array([.015, .0125, .0125, .018])
        face = np.array([.066, .084, .096, .1005])
        thick = np.array([.030, .030, .026, .020])
        section = np.array([(-.62, -1), (-.5, -.10), (-.38, 0), (.38, 0), (.5, -.10), (.62, -1)])
        g = np.array([[AROUND(t) * q + ACROSS(t) * w * a + np.array([f + b * d, 0, 0]) for a, b in section]
                      for t, q, w, f, d in zip(turn, reach, width, face, thick)])
        for j in range(len(section) - 1):  # flat facets, each with its own normals
            strip = closed_grid(g[:, j:j + 2], wrap_v=False)
            if ((strip.p - (AROUND(angle) * .15 + [.07, 0, 0])) * strip.n).sum() < 0: strip = strip.flipped()
            parts.append(strip.colored(bright if 0 < j < 4 else dark))
    hub = [(.020, .066), (.060, .064), (.068, .056), (.069, .040), (.066, .034)]
    parts.append(fix(lathe(hub, 32, normals_sharp=30)).colored(dark * 2.2))
    for k in range(5):
        a = k * 2 * np.pi / 5 + .3
        hole = fix(lathe([(.0692, .0105), (.0694, .0001)], 10)).colored(.006)
        nut = fix(lathe([(.066, .0075), (.0715, .0070), (.0725, .0001)], 6, normals_sharp=20)).colored(.30)
        parts += [hole.moved(AROUND(a) * .050), nut.moved(AROUND(a) * .050)]
    parts.append(fix(lathe([(.066, .0335), (.073, .0320), (.0745, .026), (.0745, .0001)], 28)).colored(.012))
    parts.append(star((.0752, 0, 0), .023, .0022).colored(.66))
    parts.append(fix(lathe([(.0735, .0285), (.0765, .0265), (.0740, .0242)], 28)).colored(.60))
    return join(parts)


def star(centre, size, height, points=3, start=np.pi / 2, waist=.17):
    """A three-pointed star in the y-z plane, raised to a ridge along each arm."""
    from surface import Mesh
    meshes = []
    for k in range(points):
        a = start + k * 2 * np.pi / points
        tip, top = AROUND(a) * size, np.array([height, 0, 0])
        for side in (-1, 1):
            corner = AROUND(a + side * np.pi / points) * size * waist
            p = np.array([top, corner, tip]) if side < 0 else np.array([top, tip, corner])
            n = np.cross(p[1] - p[0], p[2] - p[0]); n /= np.linalg.norm(n)
            if n[0] < 0: p, n = p[::-1], -n
            meshes.append(Mesh(p, np.repeat(n[None], 3, 0), [[0, 1, 2]]))
    return join(meshes).moved(centre)


def disc():
    plate = [(-.012, .165), (.012, .165), (.012, .098), (.014, .092), (.036, .088), (.038, .050), (.036, .0001)]
    m = fix(lathe(plate, 48, normals_sharp=30)).moved((-.004, 0, 0))
    r = np.hypot(m.p[:, 1], m.p[:, 2])
    m.c[:] = np.where((r > .097)[:, None], .40, .13)
    return m


def caliper(behind):
    """`behind` puts it towards the rear of the car, as at the front axle."""
    sections = []
    for a in np.linspace(-.50, .50, 9):
        sections.append((AROUND(a) * .146 + np.array([.004, 0, 0]), .088, .064 * (1 - .25 * abs(a / .5) ** 3), 4.5, (1, 0, 0), tuple(AROUND(a))))
    arm = rounded_box((.05, .19, .08), .015, 3, (-.06, .05, 0))
    strut = sweep(np.array([[-.08, 0, -.02], [-.10, 0, .18], [-.13, 0, .40]]), circle(.026, 10), up=(0, 1, 0))
    link = sweep(np.array([[-.06, 0, -.08], [-.16, 0, -.095], [-.30, 0, -.09]]), circle(.018, 8))
    m = join([loft(sections, 16).colored(.30), arm.colored(.10), strut.colored(.03), link.colored(.05)])
    return m.transformed(np.diag([1.0, -1, 1])) if behind else m


def wheel_parts(add):
    add('WheelSpin', 'tyre', tyre())
    add('WheelSpin', 'rim', rim())
    add('WheelSpin', 'disc', disc())
    add('HubRearward', 'caliper', caliper(True))
    add('HubForward', 'caliper', caliper(False))
