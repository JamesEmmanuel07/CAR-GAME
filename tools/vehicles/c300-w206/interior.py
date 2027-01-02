"""A left-hand drive cabin with the upright centre screen and the free-standing instrument display."""
import numpy as np
from shapes import circle, closed_grid, lathe, loft, rounded, rounded_box, sweep
from surface import join, smooth_open

DRIVER = -.37
SOFT, LEATHER, CARPET, SILVER, WOOD = .026, .022, .012, .42, (.030, .024, .020)
X, Y, Z = (1, 0, 0), (0, 1, 0), (0, 0, 1)
# Where the steering wheel turns: position, and the lean of its column.
STEERING_WHEEL = dict(position=(DRIVER, .295, .850), lean=np.radians(23))


def turned(mesh, angle):
    c, s = np.cos(angle), np.sin(angle)
    return mesh.transformed([[1, 0, 0], [0, c, -s], [0, s, c]])


def seat(x):
    cushion = [((0, y, z), w, d, 3.4, X, Z) for y, z, w, d in [(.06, .455, .42, .05), (.04, .452, .49, .13), (-.08, .438, .52, .16), (-.25, .415, .53, .16), (-.42, .41, .50, .15), (-.47, .415, .44, .08)]]
    lean = np.radians(21)
    up = np.array([0, -np.sin(lean), np.cos(lean)]); deep = (0, np.cos(lean), np.sin(lean))
    start = np.array([0, -.42, .41])
    back = [(start + up * h, w, d, p, X, deep) for h, w, d, p in
            [(.00, .42, .06, 3), (.03, .50, .14, 3.2), (.18, .53, .16, 3.4), (.36, .525, .15, 3.4), (.50, .48, .135, 3.2), (.58, .36, .11, 3), (.60, .30, .05, 3)]]
    head = [(start + up * h + np.array(deep) * .01, w, d, 3, X, deep) for h, w, d in [(.625, .20, .05), (.64, .26, .09), (.72, .28, .10), (.79, .25, .085), (.815, .18, .04)]]
    pieces = [loft(cushion, 22).colored(LEATHER), loft(back, 24).colored(LEATHER), loft(head, 18).colored(LEATHER)]
    for h in np.linspace(.10, .46, 7):  # cross stitching of the AMG Line seats
        line = np.array([start + up * h + np.array(deep) * (.082 - .012 * abs(s)) + np.array([s * .15, 0, 0]) for s in (-1, -.5, 0, .5, 1)])
        pieces.append(sweep(line, circle(.0022, 4), up=deep).colored(LEATHER * 2.6))
    for side in (-.06, .06):
        pieces.append(sweep(np.array([start + up * .56 + [side, 0, 0], start + up * .66 + [side, 0, 0]]), circle(.006, 6), up=(0, 1, 0)).colored(SILVER))
    return join(pieces).moved((x, 0, 0))


def steering_wheel():
    """Centred on its own axis, in the x-z plane, with the driver on the -y side. Flat at the bottom."""
    t = np.linspace(0, 2 * np.pi, 44, endpoint=False)
    ring = np.stack([.184 * np.cos(t), 0 * t, np.maximum(.184 * np.sin(t), -.168)], 1)
    pieces = [sweep(ring, circle(.0160, 10), up=(0, 1, 0), closed=True).colored(LEATHER)]
    boss = loft([((0, y, z), w, h, 3, X, Z) for y, z, w, h in [(.045, 0, .12, .11), (-.01, 0, .145, .125), (-.030, .0, .135, .115), (-.038, 0, .09, .08)]], 26)
    pieces.append(boss.colored(LEATHER * 1.3))
    for a, w in ((np.radians(6), .030), (np.radians(174), .030), (np.radians(-14), .022), (np.radians(194), .022), (np.radians(262), .020), (np.radians(278), .020)):
        d = np.array([np.cos(a), 0, np.sin(a)])
        pieces.append(sweep(np.array([d * .06 + [0, -.014, 0], d * .12 + [0, -.008, 0], d * .176 * (1 if abs(d[2]) < .9 else .93)]), rounded(w, .012, 8, 3.5), up=(0, -1, 0)).colored(SILVER * .6))
    from wheel import star
    badge = star((0, 0, 0), .026, .003).transformed([[0, 1, 0], [-1, 0, 0], [0, 0, 1.0]]).moved((0, -.040, 0))
    pieces.append(badge.colored(.6))
    return join(pieces)


def interior(add, sheet, cu, cv):
    part = lambda *m: add('Interior', 'interior', *m)
    lit = lambda *m: add('Interior', 'lamp_dials', *m)

    # Door panels follow the inside of the doors.
    inside = sheet.grid[cu[8] + 2:cu[14], 1:cv[5] + 1] - sheet.normals[cu[8] + 2:cu[14], 1:cv[5] + 1] * .07
    inside[..., 0] = np.minimum(inside[..., 0], .775); inside[..., 2] = np.minimum(inside[..., 2], .945)
    panel = closed_grid(inside, wrap_v=False)
    panel = panel if panel.n[:, 0].mean() < 0 else panel.flipped()
    part(panel.both().colored(SOFT))
    for front, back in ((.34, -.26), (-.52, -1.02)):
        rest = loft([((.70, y, z), .09, .055, 3.5, X, Z) for y, z in [(front, .70), (front - .05, .705), (back + .05, .715), (back, .71)]], 14)
        pull = sweep(np.array([[.715, front - .05, .79], [.700, front - .09, .81], [.700, front - .22, .81], [.715, front - .26, .79]]), rounded(.022, .012, 8, 3))
        strip = sweep(np.array([[.742, front + .10, .865], [.735, (front + back) / 2, .875], [.735, back, .88]]), rounded(.030, .008, 8, 4))
        part(rest.both().colored(SOFT * .8), pull.both().colored(SILVER * .7), strip.both().colored(WOOD))

    # Floor, tunnel and bulkheads.
    part(rounded_box((1.52, 2.35, .02), .005, 2, (0, -.32, .235)).colored(CARPET))
    part(rounded_box((1.46, .03, .62), .01, 2, (0, .84, .55)).colored(CARPET))
    part(loft([((0, y, z), w, h, 4, X, Z) for y, z, w, h in [(.62, .52, .30, .60), (.42, .47, .27, .52), (.20, .44, .25, .44), (-.30, .44, .24, .42), (-.55, .44, .24, .40), (-.62, .42, .22, .34)]], 20).colored(SOFT))
    part(rounded_box((.185, .46, .012), .005, 3, (0, .03, .660)).colored(WOOD))
    part(loft([((0, y, .675), .20, h, 4, X, Z) for y, h in [(-.22, .04), (-.24, .065), (-.52, .07), (-.55, .04)]], 16).colored(LEATHER))

    # Dashboard: a broad wing with round vents above the sloping centre screen.
    sections = []
    for x in np.linspace(-.735, .735, 19):
        ahead = .04 * (1 - (x / .735) ** 2)
        sections.append(((x, .60 + ahead, .825), .38, .20, 3.4, (0, 1, -.05), Z))
    part(loft(sections, 22).colored(SOFT))
    part(loft([((x, .418 + .035 * (1 - (x / .73) ** 2), .838), .026, .085, 3.4, Y, Z) for x in np.linspace(-.72, .72, 13)], 12).colored(WOOD))
    turn = np.array([[0, 1, 0], [-1, 0, 0], [0, 0, 1.0]])
    for x in (-.655, .655, -.105, 0, .105):
        r, y = (.046, .405) if abs(x) > .3 else (.034, .432)
        t = np.linspace(0, 2 * np.pi, 22, endpoint=False)
        part(sweep(np.stack([x + r * np.cos(t), 0 * t + y, .868 + r * np.sin(t)], 1), circle(.0055, 6), up=(0, 1, 0), closed=True).colored(SILVER))
        hole = lathe([(.0, r), (-.02, r * .8), (-.02, .0001)], 18).transformed(turn, (x, y, .868))
        part((hole if hole.n[:, 1].mean() < 0 else hole.flipped()).colored(.006))
        part(rounded_box((r * 1.7, .006, .006), .002, 2, (x, y - .002, .868)).colored(SILVER * .6))

    def display(width, height, lean, centre, rows):
        """A dark glass panel with lit graphics on it."""
        part(turned(rounded_box((width, .014, height), .006, 3), lean).moved(centre).colored(.006))
        for x, z, w, h, shade in rows:
            lit(turned(rounded_box((w, .0008, h), .0003, 2, (x, -.0078, z)), lean).moved(centre).colored(shade))
    # Instruments: two dials and a middle field.
    cluster = [(0, .010, .085, .050, 1), (0, -.034, .080, .006, 1)]
    display(.300, .118, np.radians(-14), (DRIVER, .440, .965), cluster)
    for side in (-.098, .098):
        t = np.linspace(np.radians(-40), np.radians(220), 20)
        arc = np.stack([side + .042 * np.cos(t), 0 * t - .0085, .004 + .042 * np.sin(t)], 1)
        lit(turned(sweep(arc, rounded(.006, .001, 4, 2), up=(0, -1, 0)), np.radians(-14)).moved((DRIVER, .440, .965)))
    # Centre screen, upright and leaning back into the console.
    icons = [(-.055 + .055 * i, .060 - .062 * j, .036, .036, 1) for i in range(3) for j in range(3)]
    display(.200, .262, np.radians(-32), (0, .345, .745), icons + [(0, -.108, .165, .012, 1), (0, .108, .165, .010, 1)])

    part(seat(DRIVER), seat(-DRIVER))
    # Rear bench.
    lean = np.radians(25)
    up, deep = np.array([0, -np.sin(lean), np.cos(lean)]), (0, np.cos(lean), np.sin(lean))
    part(loft([((0, y, z), w, d, 5, X, Z) for y, z, w, d in [(-.80, .44, 1.20, .06), (-.82, .44, 1.28, .15), (-1.05, .42, 1.30, .17), (-1.28, .40, 1.26, .15)]], 26).colored(LEATHER))
    part(loft([(np.array([0, -1.26, .42]) + up * h, w, .15, 5, X, deep) for h, w in [(0, 1.20), (.05, 1.27), (.35, 1.24), (.52, 1.12), (.56, 1.02)]], 26).colored(LEATHER))
    for x in (-.37, .37):
        part(loft([(np.array([x, -1.27, .42]) + up * h, w, .085, 3, X, deep) for h, w in [(.57, .18), (.59, .24), (.66, .24), (.69, .16)]], 16).colored(LEATHER))
    part(rounded_box((1.16, .34, .02), .008, 2, (0, -1.68, 1.000)).colored(CARPET * 1.5))
    # Mirror and its housing.
    part(rounded_box((.235, .035, .068), .014, 4, (0, .24, 1.265)).colored(.012), rounded_box((.11, .09, .05), .014, 3, (0, .32, 1.285)).colored(.012))
    add('SteeringWheel', 'interior', steering_wheel())
