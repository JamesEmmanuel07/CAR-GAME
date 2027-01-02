"""Smooth car surfaces through measured points, and cutting holes in them.

A surface is a grid of points: `columns` run along the car and `rows` run up it.
Coordinates are metres: x to the right, y forwards, z up, origin on the ground
midway between the axles.
"""
import numpy as np
import scipy.sparse as sp
from scipy.interpolate import PchipInterpolator, RegularGridInterpolator
from scipy.sparse.linalg import splu


def fair_surface(control, column_steps, row_steps, mirror_start=False, mirror_end=False,
                 mirror_top=True, creases=(), stiffness=2e-5, guide=0.5):
    """Finds the surface with the least bending that passes (almost) through `control`.

    control: [columns][rows][3]. Mirror flags say which edges lie on the car's centre
    plane, where the surface must continue smoothly into its mirror image.
    creases: (row, first column, last column) in control indices, where it may fold.
    """
    control = np.asarray(control, float)
    nc, nr = control.shape[:2]
    cu = np.concatenate([[0], np.cumsum(column_steps)])
    cv = np.concatenate([[0], np.cumsum(row_steps)])
    nu, nv = cu[-1] + 1, cv[-1] + 1
    u, v = np.arange(nu), np.arange(nv)
    # Starting shape: monotone curves, which also give the spacing of the grid.
    rows = np.stack([PchipInterpolator(cu, control[:, j])(u) for j in range(nr)], 1)
    start = np.stack([PchipInterpolator(cv, rows[i])(v) for i in range(nu)], 0)
    index = lambda i, j: i * nv + j
    # Lengthwise curves through each row of points. They guide the surface between the columns.
    guides = np.stack([lengthwise(control[:, j], cu, mirror_start, mirror_end) for j in range(nr)], 1)

    flip = np.array([-1.0, 1.0, 1.0])
    systems = []
    for axis in range(3):
        R, C, D, B, k = [], [], [], [], 0
        def add(entries, value=0.0):
            nonlocal k
            for c, w in entries:
                R.append(k); C.append(c); D.append(w)
            B.append(value); k += 1
        fl = flip[axis]
        hu = np.linalg.norm(np.diff(start, axis=0), axis=2) + 1e-3
        hv = np.linalg.norm(np.diff(start, axis=1), axis=2) + 1e-3
        hu = np.maximum(hu, np.median(hu) * 0.35)
        hv = np.maximum(hv, np.median(hv) * 0.35)
        folded = set()
        for row, a, b in creases:
            for i in range(int(round(np.interp(a, range(nc), cu))), int(round(np.interp(b, range(nc), cu))) + 1):
                folded.add((i, cv[row]))
        s = np.sqrt(stiffness)
        for i in range(nu):
            for j in range(nv):
                if 0 < i < nu - 1:
                    a, b = hu[i - 1, j], hu[i, j]
                    w = s / np.sqrt((a + b) / 2)
                    add([(index(i - 1, j), w / a), (index(i, j), -w / a - w / b), (index(i + 1, j), w / b)])
                elif (i == 0 and mirror_start) or (i == nu - 1 and mirror_end):
                    o = 1 if i == 0 else nu - 2
                    a = hu[0 if i == 0 else nu - 2, j]
                    w = s / np.sqrt(a) / a
                    add([(index(o, j), w * (1 + fl)), (index(i, j), -2 * w)])
                if 0 < j < nv - 1:
                    if (i, j) in folded:
                        continue
                    a, b = hv[i, j - 1], hv[i, j]
                    w = s / np.sqrt((a + b) / 2)
                    add([(index(i, j - 1), w / a), (index(i, j), -w / a - w / b), (index(i, j + 1), w / b)])
                elif j == nv - 1 and mirror_top:
                    a = hv[i, nv - 2]
                    w = s / np.sqrt(a) / a
                    add([(index(i, nv - 2), w * (1 + fl)), (index(i, j), -2 * w)])
        for a in range(nc):
            for b in range(nr):
                if np.isfinite(control[a, b, axis]):
                    add([(index(cu[a], cv[b]), 1.0)], control[a, b, axis])
        for i in range(nu):
            for b in range(nr):
                add([(index(i, cv[b]), guide)], guide * guides[i, b, axis])
        if axis == 0:
            centre = []
            if mirror_start: centre += [(0, j) for j in range(nv)]
            if mirror_end: centre += [(nu - 1, j) for j in range(nv)]
            if mirror_top: centre += [(i, nv - 1) for i in range(nu)]
            for i, j in centre:
                add([(index(i, j), 100.0)])
        A = sp.csr_matrix((D, (R, C)), shape=(k, nu * nv))
        systems.append(splu((A.T @ A + 1e-10 * sp.identity(nu * nv)).tocsc()).solve(A.T @ np.array(B)))
    grid = np.stack(systems, 1).reshape(nu, nv, 3)
    if mirror_start: grid[0, :, 0] = 0
    if mirror_end: grid[-1, :, 0] = 0
    if mirror_top: grid[:, -1, 0] = 0
    return grid


def lengthwise(points, positions, mirror_start, mirror_end):
    """A smooth curve through points, sampled at every whole position between them."""
    from scipy.interpolate import CubicSpline
    f = np.array([-1.0, 1, 1])
    q, at = points, np.asarray(positions, float)
    length = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(points, axis=0), axis=1))])
    d = length
    if mirror_start: q, d = np.vstack([points[3:0:-1] * f, q]), np.concatenate([-length[3:0:-1], d])
    if mirror_end:
        q = np.vstack([q, points[-2:-5:-1] * f]); d = np.concatenate([d, 2 * length[-1] - length[-2:-5:-1]])
    where = PchipInterpolator(at, length)(np.arange(at[0], at[-1] + 1))
    return CubicSpline(d, q)(where)


def grid_normals(grid, mirror_start=False, mirror_end=False, mirror_top=True, outward=1):
    """Normals from central differences, continued across the centre plane."""
    f = np.array([-1.0, 1, 1])
    g = np.pad(grid, ((1, 1), (1, 1), (0, 0)), mode='edge')
    g[0, 1:-1] = grid[1] * f if mirror_start else 2 * grid[0] - grid[1]
    g[-1, 1:-1] = grid[-2] * f if mirror_end else 2 * grid[-1] - grid[-2]
    g[1:-1, 0] = 2 * grid[:, 0] - grid[:, 1]
    g[1:-1, -1] = grid[:, -2] * f if mirror_top else 2 * grid[:, -1] - grid[:, -2]
    n = np.cross(g[2:, 1:-1] - g[:-2, 1:-1], g[1:-1, 2:] - g[1:-1, :-2]) * outward
    n /= np.linalg.norm(n, axis=2, keepdims=True) + 1e-12
    return n


class Mesh:
    """Triangles with per-vertex position `p`, normal `n` and grid coordinate `t`."""

    def __init__(self, p, n, f, t=None, c=None):
        self.p, self.n, self.f = np.asarray(p, float).reshape(-1, 3), np.asarray(n, float).reshape(-1, 3), np.asarray(f, int).reshape(-1, 3)
        self.t = np.zeros((len(self.p), 2)) if t is None else np.asarray(t, float)
        self.c = np.ones((len(self.p), 3)) if c is None else np.broadcast_to(np.asarray(c, float), (len(self.p), 3)).copy()

    def copy(self):
        return Mesh(self.p.copy(), self.n.copy(), self.f.copy(), self.t.copy(), self.c.copy())

    def colored(self, c):
        m = self.copy(); m.c[:] = c; return m

    def moved(self, by):
        m = self.copy(); m.p = m.p + np.asarray(by, float); return m

    def offset(self, distance):
        m = self.copy(); m.p = m.p + m.n * np.reshape(distance, (-1, 1)) if np.ndim(distance) else m.p + m.n * distance
        return m

    def flipped(self):
        m = self.copy(); m.f = m.f[:, ::-1]; m.n = -m.n; return m

    def transformed(self, matrix, by=(0, 0, 0)):
        matrix = np.asarray(matrix, float)
        m = self.copy(); m.p = m.p @ matrix.T + by
        m.n = m.n @ np.linalg.inv(matrix)
        m.n /= np.linalg.norm(m.n, axis=1, keepdims=True) + 1e-12
        if np.linalg.det(matrix) < 0: m.f = m.f[:, ::-1]
        return m

    def mirrored(self):
        return self.transformed(np.diag([-1.0, 1, 1]))

    def both(self):
        return join([self, self.mirrored()])

    def compact(self):
        used, inverse = np.unique(self.f, return_inverse=True)
        return Mesh(self.p[used], self.n[used], inverse.reshape(-1, 3), self.t[used], self.c[used])


def join(meshes):
    meshes = [m for m in meshes if m is not None and len(m.f)]
    base = np.cumsum([0] + [len(m.p) for m in meshes[:-1]])
    return Mesh(np.concatenate([m.p for m in meshes]), np.concatenate([m.n for m in meshes]),
                np.concatenate([m.f + b for m, b in zip(meshes, base)]),
                np.concatenate([m.t for m in meshes]), np.concatenate([m.c for m in meshes]))


def grid_mesh(grid, normals):
    nu, nv = grid.shape[:2]
    i, j = np.meshgrid(np.arange(nu - 1), np.arange(nv - 1), indexing='ij')
    a = (i * nv + j).ravel(); b = a + nv; c = b + 1; d = a + 1
    p = grid.reshape(-1, 3)
    # Split each cell along its shorter diagonal, for a smoother outline.
    short = np.linalg.norm(p[a] - p[c], axis=1) < np.linalg.norm(p[b] - p[d], axis=1)
    f = np.where(short[:, None, None], np.stack([np.c_[a, b, c], np.c_[a, c, d]], 1),
                 np.stack([np.c_[a, b, d], np.c_[b, c, d]], 1)).reshape(-1, 3)
    uv = np.stack(np.meshgrid(np.arange(nu), np.arange(nv), indexing='ij'), 2).reshape(-1, 2)
    m = Mesh(p, normals.reshape(-1, 3), f, uv)
    face = np.cross(p[f[:, 1]] - p[f[:, 0]], p[f[:, 2]] - p[f[:, 0]])
    if np.median((face * m.n[f[:, 0]]).sum(1)) < 0: m.f = m.f[:, ::-1]
    return m


def smooth_closed(points, samples=96, sharp=()):
    """A closed smooth curve through points, with optional sharp corners by index."""
    points = np.asarray(points, float)
    n = len(points)
    if not sharp:
        from scipy.interpolate import CubicSpline
        q = np.vstack([points, points[:1]])
        d = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(q, axis=0), axis=1) ** 0.5)])
        return CubicSpline(d, q, bc_type='periodic')(np.linspace(0, d[-1], samples, endpoint=False))
    sharp = sorted(sharp)
    out = []
    for a, b in zip(sharp, sharp[1:] + [sharp[0] + n]):
        out.append(smooth_open(points[np.arange(a, b + 1) % n], max(4, samples * (b - a) // n))[:-1])
    return np.concatenate(out)


def smooth_open(points, samples=40):
    from scipy.interpolate import CubicSpline
    points = np.asarray(points, float)
    if len(points) == 2:
        return points[0] + (points[1] - points[0]) * np.linspace(0, 1, samples)[:, None]
    d = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(points, axis=0), axis=1) ** 0.5)])
    return CubicSpline(d, points, bc_type='natural')(np.linspace(0, d[-1], samples))


def signed_distance(points, polygon):
    """Distance to a closed polygon in 2D. Negative inside."""
    a = polygon; b = np.roll(polygon, -1, 0); e = b - a
    w = points[:, None] - a[None]
    t = np.clip((w * e).sum(2) / ((e * e).sum(1) + 1e-15), 0, 1)
    d = np.sqrt((((w - t[..., None] * e)) ** 2).sum(2)).min(1)
    # Inside, the outline winds once around the point. Counting crossings instead
    # goes wrong where a grid line meets a corner of the outline exactly.
    v = points[:, None] - b[None]
    angle = np.arctan2(w[..., 0] * v[..., 1] - w[..., 1] * v[..., 0], (w * v).sum(2)).sum(1)
    return np.where(np.abs(angle) > np.pi, -d, d)


def cut(mesh, field):
    """Splits a mesh where `field` (one value per vertex) is zero.

    Returns the part with positive values, the part with negative values, and the
    cut itself as pairs of (position, normal), ordered with the positive part on the left.
    """
    field = np.where(np.abs(field) < 1e-9, 1e-9, field)
    p, n, t, c = [list(a) for a in (mesh.p, mesh.n, mesh.t, mesh.c)]
    made = {}
    def split(a, b):
        key = (min(a, b), max(a, b))
        if key not in made:
            s = field[a] / (field[a] - field[b])
            # Snapping to an end would bend the outline, so only avoid degenerate slivers.
            s = min(max(s, 0.002), 0.998)
            made[key] = len(p)
            p.append(mesh.p[a] + (mesh.p[b] - mesh.p[a]) * s)
            m = mesh.n[a] + (mesh.n[b] - mesh.n[a]) * s
            n.append(m / np.linalg.norm(m)); t.append(mesh.t[a] + (mesh.t[b] - mesh.t[a]) * s)
            c.append(mesh.c[a] + (mesh.c[b] - mesh.c[a]) * s)
        return made[key]
    side = field[mesh.f] > 0
    count = side.sum(1)
    outside, inside, edges = [mesh.f[count == 3]], [mesh.f[count == 0]], []
    extra_out, extra_in = [], []
    for face, s in zip(mesh.f[(count == 1) | (count == 2)], side[(count == 1) | (count == 2)]):
        lone = int(np.argmax(s)) if s.sum() == 1 else int(np.argmin(s))
        a, b, d = face[lone], face[(lone + 1) % 3], face[(lone + 2) % 3]
        ab, ad = split(a, b), split(a, d)
        one, two = [[a, ab, ad]], [[ab, b, d], [ab, d, ad]]
        if s[lone]: extra_out += one; extra_in += two; edges.append((ab, ad))
        else: extra_in += one; extra_out += two; edges.append((ad, ab))
    p, n, t, c = map(np.array, (p, n, t, c))
    build = lambda parts, extra: Mesh(p, n, np.concatenate(parts + ([np.array(extra)] if extra else [])), t, c).compact()
    e = np.array(edges).reshape(-1, 2)
    return build(outside, extra_out), build(inside, extra_in), (p[e], n[e])


def flange(edges, depth, direction=None, lean=0.0):
    """A wall going inwards from a cut, which gives panels and openings their thickness."""
    p, n = edges
    if len(p) == 0: return None
    inward = -n if direction is None else np.broadcast_to(direction, n.shape)
    q = p + inward * depth
    along = p[:, 1] - p[:, 0]
    wall = np.cross(inward[:, 0], along)  # faces the opening
    wall /= np.linalg.norm(wall, axis=1, keepdims=True) + 1e-12
    k = len(p)
    # Average the wall's direction between neighbours, so that it shades smoothly.
    key = np.round(p.reshape(-1, 3), 6)
    _, inv = np.unique(key, axis=0, return_inverse=True)
    inv = inv.ravel(); total = np.zeros((inv.max() + 1, 3))
    np.add.at(total, inv, np.repeat(wall, 2, 0))
    m = total[inv]; m /= np.linalg.norm(m, axis=1, keepdims=True) + 1e-12
    m = m.reshape(k, 2, 3)
    verts = np.stack([p[:, 0], p[:, 1], q[:, 1], q[:, 0]], 1).reshape(-1, 3)
    norms = np.stack([m[:, 0], m[:, 1], m[:, 1], m[:, 0]], 1).reshape(-1, 3)
    b = np.arange(k) * 4
    return Mesh(verts, norms, np.concatenate([np.c_[b, b + 2, b + 1], np.c_[b, b + 3, b + 2]]))


class Sheet:
    """A solved grid that can be looked up at any grid coordinate."""

    def __init__(self, grid, normals):
        self.grid, self.normals = grid, normals
        axes = (np.arange(grid.shape[0]), np.arange(grid.shape[1]))
        self.at = RegularGridInterpolator(axes, grid, bounds_error=False, fill_value=None)
        self.normal_at = RegularGridInterpolator(axes, normals, bounds_error=False, fill_value=None)

    def locate(self, points):
        """Grid coordinates of the surface points nearest to some points in space."""
        out = []
        for q in np.atleast_2d(points):
            d = ((self.grid - q) ** 2).sum(2)
            best = np.array(np.unravel_index(d.argmin(), d.shape), float)
            for size in (0.5, 0.25, 0.12, 0.06, 0.03, 0.015):
                offsets = np.stack(np.meshgrid([-2, -1, 0, 1, 2], [-2, -1, 0, 1, 2], indexing='ij'), 2).reshape(-1, 2) * size
                tries = np.clip(best + offsets, 0, np.array(self.grid.shape[:2]) - 1)
                best = tries[((self.at(tries) - q) ** 2).sum(1).argmin()]
            out.append(best)
        return np.array(out)

    def on_triangles(self, coordinates):
        """Points on the flat triangles that `grid_mesh` makes, not on the curve they stand for."""
        g = self.grid
        cell = np.clip(np.floor(coordinates).astype(int), 0, np.array(g.shape[:2]) - 2)
        s, t = (coordinates - cell).T[..., None]
        i, j = cell.T
        a, b, c, d = g[i, j], g[i + 1, j], g[i + 1, j + 1], g[i, j + 1]
        short = (np.linalg.norm(a - c, axis=1) < np.linalg.norm(b - d, axis=1))[:, None]
        one = np.where(s > t, a + (b - a) * s + (c - b) * t, a + (d - a) * t + (c - d) * s)
        two = np.where(s + t < 1, a + (b - a) * s + (d - a) * t, c + (d - c) * (1 - s) + (b - c) * (1 - t))
        return np.where(short, one, two)

    def ribbon(self, coordinates, width=0.0042, lift=0.0016):
        """A thin strip lying on the surface along a line of grid coordinates: a panel gap."""
        p = self.on_triangles(coordinates); n = self.normal_at(coordinates)
        n /= np.linalg.norm(n, axis=1, keepdims=True)
        along = np.gradient(p, axis=0)
        side = np.cross(along, n); side /= np.linalg.norm(side, axis=1, keepdims=True) + 1e-12
        a = p + side * width / 2 + n * lift; b = p - side * width / 2 + n * lift
        k = len(p); i = np.arange(k - 1)
        f = np.concatenate([np.c_[i, i + 1, i + k + 1], np.c_[i, i + k + 1, i + k]])
        m = Mesh(np.r_[a, b], np.r_[n, n], f)
        face = np.cross(m.p[f[0, 1]] - m.p[f[0, 0]], m.p[f[0, 2]] - m.p[f[0, 0]])
        if face @ n[0] < 0: m.f = m.f[:, ::-1]
        return m
