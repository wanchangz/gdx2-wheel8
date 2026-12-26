"""Small glTF 2.0 writer for unindexed, flat-shaded triangles."""

import json
import struct
from pathlib import Path
import numpy as np

# sRGB, metalness, roughness
PALETTE = {
    "enamel": (0x579995, 0.26, 0.39),
    "divider": (0x2B646B, 0.22, 0.48),
    "alloy": (0xC7D2DB, 0.67, 0.34),
    "steel": (0x475362, 0.65, 0.34),
    "graphite": (0x243645, 0.52, 0.41),
    "brass": (0xE8AC52, 0.54, 0.35),
    "chute": (0xC65339, 0.17, 0.40),
    "sample": (0xFFB13A, 0.03, 0.42),
}


def linear(rgb):
    def convert(x):
        return round(x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4, 5)

    return [convert(((rgb >> shift) & 255) / 255) for shift in (16, 8, 0)]


def material(name):
    color, metal, rough = PALETTE[name]
    spec = dict(
        name=name,
        pbrMetallicRoughness=dict(
            baseColorFactor=linear(color) + [1.0],
            metallicFactor=metal,
            roughnessFactor=rough,
        ),
    )
    return spec


def normals(vertices):
    v = vertices.reshape(-1, 3, 3)
    n = np.cross(v[:, 1] - v[:, 0], v[:, 2] - v[:, 0])
    lengths = np.linalg.norm(n, axis=1, keepdims=True)
    if np.any(lengths <= 0):
        raise ValueError("Degenerate triangle")
    return np.repeat(n / lengths, 3, axis=0)


def encode(parts):
    data = bytearray()
    views, accessors, meshes, nodes = [], [], [], []

    def attribute(values, bounds=False):
        arr = np.asarray(values, dtype="<f4")
        if not np.isfinite(arr).all():
            raise ValueError("Non-finite vertex data")
        views.append(
            dict(buffer=0, byteOffset=len(data), byteLength=arr.nbytes, target=34962)
        )
        data.extend(arr.tobytes())
        acc = dict(
            bufferView=len(views) - 1, componentType=5126, count=len(arr), type="VEC3"
        )
        if bounds:
            acc.update(min=arr.min(axis=0).tolist(), max=arr.max(axis=0).tolist())
        accessors.append(acc)
        return len(accessors) - 1

    for name, vertices, finish, extras in parts:
        attributes = dict(
            POSITION=attribute(vertices, True), NORMAL=attribute(normals(vertices))
        )
        primitive = dict(attributes=attributes, material=list(PALETTE).index(finish))
        nodes.append(dict(name=name, mesh=len(meshes), extras=extras))
        meshes.append(dict(name=name, primitives=[primitive]))

    scene = dict(name="Wheel 8", nodes=list(range(len(nodes))))
    license_text = (Path(__file__).resolve().parents[1] / "LICENSE").read_text("utf8")
    doc = dict(
        asset=dict(
            version="2.0",
            generator="wheel8",
            copyright="Copyright (c) 2026 wanchangz",
            extras=dict(license="MIT", licenseText=license_text),
        ),
        scene=0,
        scenes=[scene],
        nodes=nodes,
        meshes=meshes,
        materials=[material(key) for key in PALETTE],
        buffers=[dict(byteLength=len(data))],
        bufferViews=views,
        accessors=accessors,
    )
    meta = json.dumps(doc, separators=(",", ":"), allow_nan=False).encode("utf8")
    meta += b" " * (-len(meta) % 4)
    return b"".join(
        [
            struct.pack("<4sII", b"glTF", 2, 28 + len(meta) + len(data)),
            struct.pack("<I4s", len(meta), b"JSON"),
            meta,
            struct.pack("<I4s", len(data), b"BIN\0"),
            data,
        ]
    )
