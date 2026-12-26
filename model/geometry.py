"""Triangle primitives in metres. Z is the turret axis."""

import math
import numpy as np


def _tri(a, b, c):
    return np.array([a, b, c], dtype=np.float64)


def _quad(a, b, c, d):
    return np.array([a, b, c, a, c, d], dtype=np.float64)


def box(sx, sy, sz, cx=0.0, cy=0.0, cz=0.0):
    hx, hy, hz = sx / 2, sy / 2, sz / 2
    v = np.array(
        [
            [-hx, -hy, hz],
            [hx, -hy, hz],
            [hx, hy, hz],
            [-hx, hy, hz],
            [-hx, -hy, -hz],
            [-hx, hy, -hz],
            [hx, hy, -hz],
            [hx, -hy, -hz],
        ]
    ) + np.array([cx, cy, cz])
    q = [
        (0, 1, 2, 3),
        (4, 5, 6, 7),
        (0, 3, 5, 4),
        (1, 7, 6, 2),
        (3, 2, 6, 5),
        (4, 7, 1, 0),
    ]
    out = [_quad(*[v[i] for i in f]) for f in q]
    return np.vstack(out)


def _cyl_v(r, h, seg, cy=0.0):
    """沿 Y 轴的圆柱侧壁+端帽 角点"""
    ang = np.linspace(0, 2 * math.pi, seg + 1)
    xs, zs = r * np.cos(ang), r * np.sin(ang)
    top, bot = [], []
    y0, y1 = cy - h / 2, cy + h / 2
    for i in range(seg):
        p = [
            np.array([xs[i], y0, zs[i]]),
            np.array([xs[i + 1], y0, zs[i + 1]]),
            np.array([xs[i + 1], y1, zs[i + 1]]),
            np.array([xs[i], y1, zs[i]]),
        ]
        # 侧面
        top.append(_quad(p[3], p[2], p[1], p[0]))
        # 端帽扇形
        bot.append(_tri(np.array([0, y0, 0]), p[0], p[1]))
        top.append(_tri(np.array([0, y1, 0]), p[2], p[3]))
    return np.vstack([*top, *bot])


def cylinder(r, h, seg=48, cx=0.0, cy=0.0, cz=0.0):
    return T(rot_x(_cyl_v(r, h, seg), -90), cx, cy, cz)


def tube(ro, ri, h, seg=48, cz=0.0):
    """圆环（法兰/套筒）"""
    ang = np.linspace(0, 2 * math.pi, seg + 1)
    co, si = ro * np.cos(ang), ro * np.sin(ang)
    ci2, si2 = ri * np.cos(ang), ri * np.sin(ang)
    out = []
    for i in range(seg):
        o0d = np.array([co[i], -h / 2, si[i]])
        o1d = np.array([co[i + 1], -h / 2, si[i + 1]])
        o0u = np.array([co[i], h / 2, si[i]])
        o1u = np.array([co[i + 1], h / 2, si[i + 1]])
        i0d = np.array([ci2[i], -h / 2, si2[i]])
        i1d = np.array([ci2[i + 1], -h / 2, si2[i + 1]])
        i0u = np.array([ci2[i], h / 2, si2[i]])
        i1u = np.array([ci2[i + 1], h / 2, si2[i + 1]])
        out.append(_quad(o0u, o1u, o1d, o0d))  # 外壁
        out.append(_quad(i1u, i0u, i0d, i1d))  # 内壁
        out.append(_quad(i0u, i1u, o1u, o0u))  # 上环面
        out.append(_quad(i1d, i0d, o0d, o1d))  # 下环面
    v = np.vstack(out)
    return T(rot_x(v, -90), 0, 0, cz)


def rot_x(v, deg):
    a = math.radians(deg)
    c, s = math.cos(a), math.sin(a)
    m = np.array([[1, 0, 0], [0, c, -s], [0, s, c]])
    return v @ m.T


def rot_y(v, deg):
    a = math.radians(deg)
    c, s = math.cos(a), math.sin(a)
    m = np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]])
    return v @ m.T


def rot_z(v, deg):
    a = math.radians(deg)
    c, s = math.cos(a), math.sin(a)
    m = np.array([[c, -s, 0], [s, c, 0], [0, 0, 1]])
    return v @ m.T


def T(v, dx, dy, dz):
    v = v.copy()
    v[:, 0] += dx
    v[:, 1] += dy
    v[:, 2] += dz
    return v


def merge(*geoms):
    return np.vstack([np.asarray(g, dtype=np.float64) for g in geoms])
