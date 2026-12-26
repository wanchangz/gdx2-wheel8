"""Eight-position teaching turret. Local metres, +Z towards the front viewer."""

import math
from pathlib import Path
import numpy as np
from geometry import box, cylinder, tube, merge, rot_y, rot_z, T
from glb import encode

ROOT = Path(__file__).resolve().parents[1]
COUNT = 8
PITCH = 360 / COUNT
CONTACT = 0.198
SHAFT = 0.045
HUB = 0.084
RIM = 0.300
SEG = 128


def angle(station):
    """Viewed from +Z, go counterclockwise from the left input."""
    return (180 + (station - 1) * PITCH) % 360


def sector(ri, ro, first, last, thickness, z):
    """Solid annular segment with the same edge tessellation as the cheek rings."""
    steps = round((last - first) * SEG / 360)
    vertices = []

    def quad(a, b, c, d):
        vertices.extend((a, b, c, a, c, d))

    def point(r, deg, sign):
        rad = math.radians(deg)
        return [r * math.cos(rad), r * math.sin(rad), z + sign * thickness / 2]

    pairs = []
    for a in np.linspace(first, last, steps + 1):
        pairs.append([point(ri, a, 1), point(ro, a, 1), point(ro, a, -1), point(ri, a, -1)])
    quad(*reversed(pairs[0]))
    quad(*pairs[-1])
    for left, right in zip(pairs, pairs[1:]):
        for i in range(4):
            j = (i + 1) % 4
            quad(left[i], left[j], right[j], right[i])
    return np.asarray(vertices)


def cheek(side):
    z = side * 0.055
    spokes = []
    for i in range(COUNT):
        mid = (i + 0.5) * PITCH
        spokes.append(sector(0.141, 0.282, mid - 5.625, mid + 5.625, 0.014, z))
    return merge(tube(RIM, 0.282, 0.014, SEG, z),
                 tube(0.141, HUB, 0.014, SEG, z), *spokes)


def fasteners(side):
    hardware = []
    for i in range(COUNT):
        a = (i + 0.5) * PITCH
        for x, r in [(0.290, 0.005), (0.124, 0.006)]:
            screw = merge(cylinder(r * 1.26, 0.002, 24, x, 0, side * 0.063),
                          cylinder(r, 0.006, 6, x, 0, side * 0.067))
            hardware.append(rot_z(screw, a))
    return merge(*hardware)


def cassette():
    """Two parallel cheeks, then four rails around a 36 x 46 mm through slot."""
    return merge(
        *[box(0.082, 0.008, 0.080, 0.239, s * 0.026, 0) for s in (1, -1)],
        *[box(0.012, 0.012, 0.080, 0.192, s * 0.024, 0) for s in (1, -1)],
        *[box(0.012, 0.036, 0.017, 0.192, 0, s * 0.0315) for s in (1, -1)],
    )


def make_parts():
    parts = []

    def add(code, role, vertices, finish, **metadata):
        suffix = "" if not metadata else "-" + "-".join(
            str(metadata[k]) for k in ("station", "side", "index") if k in metadata
        )
        parts.append((f"{code}-{role}{suffix}", vertices, finish,
                      dict(partId=code, role=role, **metadata)))

    add("E31", "shaft", cylinder(SHAFT, 0.400, 64), "alloy")
    add("E31", "hub", tube(HUB, SHAFT, 0.220, SEG), "steel")
    for side in (-1, 1):
        add("E31", "collar", tube(0.067, SHAFT, 0.012, 64, side * 0.116),
            "brass", side=side)
        add("E31", "end", tube(0.039, 0.018, 0.005, 64, side * 0.2025),
            "graphite", side=side)
        add("E32", "plate", cheek(side), "enamel", side=side)
        add("E32", "studs", fasteners(side), "brass", side=side)
        add("E32", "trim", tube(0.300, 0.297, 0.002, SEG, side * 0.063),
            "divider", side=side)

    for n in range(1, COUNT + 1):
        a = angle(n)
        # The dividers are halfway BETWEEN stations. Only the divider gets +PITCH/2.
        add("E32", "divider", rot_z(box(0.165, 0.008, 0.096, 0.204), a + PITCH / 2),
            "divider", index=n)
        add("E46", "pocket", rot_z(cassette(), a), "alloy", station=n, angle=a)
        catches = merge(*[
            cylinder(0.004, 0.003, 12, x, s * 0.026, 0.0415)
            for s in (1, -1) for x in (0.212, 0.268)
        ])
        add("E46", "caps", rot_z(catches, a), "steel", station=n, angle=a)

    # Fixed tooling. The rear bracket clears both moving cheeks.
    add("E33", "chute", merge(
        *[box(0.010, 0.180, 0.100, s * 0.055, -0.394, 0) for s in (-1, 1)],
        box(0.120, 0.180, 0.008, 0, -0.394, -0.054),
    ), "chute")
    add("E33", "bracket", merge(
        box(0.050, 0.027, 0.218, 0, -0.340, -0.167),
        box(0.050, 0.120, 0.020, 0, -0.288, -0.286),
    ), "steel")
    add("E33", "mouth", merge(*[
        box(0.006, 0.018, 0.100, s * 0.063, -0.313, 0) for s in (-1, 1)
    ]), "brass")

    # The stem represents a variable extension. Its fixed end is just outside the hub.
    base, shoe = 0.087, 0.010
    length = CONTACT - base - shoe
    rod = T(rot_y(cylinder(0.010, length, 32), 90), base + length / 2, 0, 0)
    add("E34", "stem", rod, "steel")
    add("E34", "shoe", box(shoe, 0.032, 0.042, CONTACT - shoe / 2), "brass")

    # One anonymous teaching sample at station 01. It moves with its pocket.
    add("DEMO", "sample", box(0.088, 0.023, 0.055, -0.242), "sample", station=1)
    return parts


if __name__ == "__main__":
    pieces = make_parts()
    path = ROOT / "assets/wheel8.glb"
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(encode(pieces))
    print(f"{path.name} · {len(pieces)} meshes · {sum(len(v)//3 for _, v, _, _ in pieces)} triangles")
