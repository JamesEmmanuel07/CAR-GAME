"""Simple solid shapes for wheels, trim and interiors. All return `Mesh` objects with outward normals."""
import numpy as np
from surface import Mesh, grid_mesh, join


def closed_grid(grid, wrap_u=False, wrap_v=True):
    """Smooth-shaded mesh from a grid of points. Wrapped directions join up with themselves."""
    g = np.asarray(grid, float)
    if wrap_u: g = np.concatenate([g, g[:1]], 0)
    if wrap_v: g = np.concatenate([g, g[:, :1]], 1)
    def slope(axis, wrap):
        h = np.moveaxis(g, axis, 0)
        d = np.empty_like(h)
        d[1:-1] = h[2:] - h[:-2]
        if wrap: d[0] = d[-1] = h[1] - h[-2]
        else: d[0], d[-1] = h[1] - h[0], h[-1] - h[-2]
        return np.moveaxis(d, 0, axis)
    n = np.cross(slope(0, wrap_u), slope(1, wrap_v))
    size = np.linalg.norm(n, axis=2, keepdims=True)
    # At poles one direction has no length, so borrow the normal from the next ring.
    bad = size[..., 0] < 1e-10
    n = n / np.maximum(size, 1e-12)
    if bad[0].any(): n[0] = n[1].mean(0) / (np.linalg.norm(n[1].mean(0)) + 1e-12)
    if bad[-1].any(): n[-1] = n[-2].mean(0) / (np.linalg.norm(n[-2].mean(0)) + 1e-12)
    m = grid_mesh(g, n)
    a, b, c = m.p[m.f[:, 0]], m.p[m.f[:, 1]], m.p[m.f[:, 2]]
    face = np.cross(b - a, c - a)
    keep = np.linalg.norm(face, axis=1) > 1e-10
    m.f, face = m.f[keep], face[keep]
    flip = (face * m.n[m.f].mean(1)).sum(1) < 0
    m.f[flip] = m.f[flip][:, ::-1]
    return m


def outward(mesh):
    """Turns a closed shape the right way round."""
    a, b, c = mesh.p[mesh.f[:, 0]], mesh.p[mesh.f[:, 1]], mesh.p[mesh.f[:, 2]]
    return mesh.flipped() if (a * np.cross(b, c)).sum() < 0 else mesh


def superellipse(width, depth, power, count):
    t = np.linspace(0, 2 * np.pi, count, endpoint=False)
    c, s = np.cos(t), np.sin(t)
    return np.stack([np.sign(c) * np.abs(c) ** (2 / power) * width / 2, np.sign(s) * np.abs(s) ** (2 / power) * depth / 2], 1)


def loft(sections, count=24, caps=True):
    """Joins rounded cross-sections: (centre, width, depth, power, across axis, depth axis)."""
    rings = []
    for centre, width, depth, power, across, deep in sections:
        q = superellipse(width, depth, power, count)
        rings.append(np.asarray(centre, float) + q[:, :1] * np.asarray(across, float) + q[:, 1:] * np.asarray(deep, float))
    if caps:
        rings = [np.repeat(rings[0].mean(0)[None], count, 0)] + rings + [np.repeat(rings[-1].mean(0)[None], count, 0)]
    return outward(closed_grid(np.array(rings)))


def rounded_box(size, radius=0.01, steps=3, centre=(0, 0, 0)):
    """A box with rounded edges."""
    size = np.asarray(size, float); radius = min(radius, size.min() / 2 * 0.999)
    inner = size / 2 - radius
    t = np.concatenate([-1 + 0 * np.arange(1), np.linspace(-1, 1, 2)[1:]])
    parts = []
    a = np.linspace(-np.pi / 4, np.pi / 4, steps + 1)
    line = np.concatenate([np.tan(a[: steps // 2 + 1]), np.tan(a[steps // 2 + 1:])])
    for axis in range(3):
        for sign in (-1, 1):
            u, v = np.meshgrid(line, line, indexing='ij')
            d = np.zeros(u.shape + (3,)); d[..., axis] = sign; d[..., (axis + 1) % 3] = u; d[..., (axis + 2) % 3] = v
            n = d / np.linalg.norm(d, axis=2, keepdims=True)
            corner = np.where(np.abs(d) < 1e-9, 0, np.sign(d)) * inner
            corner[..., axis] = sign * inner[axis]
            parts.append(grid_mesh(corner + n * radius, n))
    return join(parts).moved(centre)


def lathe(profile, segments=48, axis='x', normals_sharp=40, angles=None, colors=None):
    """Turns a profile of (along axis, radius) points around an axis, keeping sharp edges sharp."""
    profile = np.asarray(profile, float)
    angles = np.linspace(0, 2 * np.pi, segments, endpoint=False) if angles is None else np.asarray(angles)
    angles = np.r_[angles, angles[0] + 2 * np.pi]
    d = np.diff(profile, axis=0); d /= np.linalg.norm(d, axis=1, keepdims=True) + 1e-12
    side = np.stack([-d[:, 1], d[:, 0]], 1)
    parts = []
    limit = np.cos(np.radians(normals_sharp))
    c, s = np.cos(angles), np.sin(angles)
    for k in range(len(d)):
        ends = []
        for e, other in ((k, k - 1), (k + 1, k + 1)):
            m = side[k]
            if 0 <= other < len(d) and side[k] @ side[other] > limit: m = side[k] + side[other]
            m = m / np.linalg.norm(m)
            q = profile[e]
            p = np.stack([np.full_like(c, q[0]), q[1] * c, q[1] * s], 1)
            n = np.stack([np.full_like(c, m[0]), m[1] * c, m[1] * s], 1)
            ends.append((p, n))
        mesh = grid_mesh(np.stack([ends[0][0], ends[1][0]], 0), np.stack([ends[0][1], ends[1][1]], 0))
        if colors is not None: mesh.c = np.repeat(np.asarray(colors[k], float)[None], len(mesh.p), 0) if np.ndim(colors[k]) == 1 else np.tile(np.r_[colors[k], colors[k][:1]], (2, 1))
        parts.append(mesh)
    m = join(parts)
    turn = {'x': np.eye(3), 'y': np.array([[0, -1, 0], [1, 0, 0], [0, 0, 1.0]]), 'z': np.array([[0, 0, -1], [0, 1, 0], [1, 0, 0.0]])}[axis]
    return m.transformed(turn)


def sweep(path, outline, up=(0, 0, 1), closed=False, caps=True, scale=None):
    """Drags a closed 2D outline (side, up) along a path."""
    path = np.asarray(path, float); outline = np.asarray(outline, float)
    along = np.roll(path, -1, 0) - np.roll(path, 1, 0) if closed else np.gradient(path, axis=0)
    along /= np.linalg.norm(along, axis=1, keepdims=True)
    up = np.broadcast_to(np.asarray(up, float), path.shape)
    side = np.cross(along, up); side /= np.linalg.norm(side, axis=1, keepdims=True)
    top = np.cross(side, along)
    k = np.ones(len(path)) if scale is None else np.asarray(scale)
    g = path[:, None] + outline[None, :, :1] * side[:, None] * k[:, None, None] + outline[None, :, 1:] * top[:, None] * k[:, None, None]
    if caps and not closed:
        g = np.concatenate([np.repeat(g[:1].mean(1, keepdims=True), len(outline), 1), g, np.repeat(g[-1:].mean(1, keepdims=True), len(outline), 1)])
    return outward(closed_grid(g, wrap_u=closed))


def circle(radius, count=10):
    return superellipse(radius * 2, radius * 2, 2, count)


def rounded(width, height, count=12, power=4):
    return superellipse(width, height, power, count)
