#!/usr/bin/env python3
"""Generate crisp RGBA PNG icons for LeetForces (16, 32, 48, 128) with zero deps."""
import math
import os
import struct
import zlib

OUT_DIR = os.path.join(os.path.dirname(__file__), "..", "public", "icons")
os.makedirs(OUT_DIR, exist_ok=True)


def write_png(path: str, width: int, height: int, pixels: bytes) -> None:
    def chunk(tag: bytes, data: bytes) -> bytes:
        crc = zlib.crc32(tag + data) & 0xFFFFFFFF
        return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", crc)

    raw = bytearray()
    stride = width * 4
    for y in range(height):
        raw.append(0)
        raw.extend(pixels[y * stride : (y + 1) * stride])

    ihdr = struct.pack(">IIBBBBB", width, height, 8, 6, 0, 0, 0)
    png = b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", ihdr) + chunk(b"IDAT", zlib.compress(bytes(raw), 9)) + chunk(b"IEND", b"")
    with open(path, "wb") as f:
        f.write(png)


def sd_rounded_box(px: float, py: float, bx: float, by: float, r: float) -> float:
    qx = abs(px) - bx + r
    qy = abs(py) - by + r
    return math.hypot(max(qx, 0.0), max(qy, 0.0)) + min(max(qx, qy), 0.0) - r


def mix(c1, c2, t: float):
    t = max(0.0, min(1.0, t))
    return tuple(c1[i] * (1 - t) + c2[i] * t for i in range(4))


def render_icon(size: int) -> bytes:
    buf = bytearray(size * size * 4)
    # Supersample 2x2 for crisp anti-aliasing
    samples = [(0.25, 0.25), (0.75, 0.25), (0.25, 0.75), (0.75, 0.75)]
    bg = (10, 10, 12, 255)
    border_col = (44, 48, 56, 255)
    gold = (255, 161, 22, 255)     # LeetCode amber
    cyan = (56, 189, 248, 255)     # Codeforces blue/cyan
    emerald = (52, 211, 153, 255)  # AC emerald
    white = (244, 244, 246, 255)

    for y in range(size):
        for x in range(size):
            r = g = b = a = 0.0
            for sx, sy in samples:
                nx = (x + sx) / size - 0.5
                ny = (y + sy) / size - 0.5
                d_bg = sd_rounded_box(nx, ny, 0.46, 0.46, 0.20)
                if d_bg > 0:
                    continue
                col = bg
                if d_bg > -0.03:
                    col = border_col

                # Subtle diagonal glow top-right
                glow = max(0.0, 1.0 - math.hypot(nx - 0.25, ny + 0.25) * 2.2) * 0.16
                col = mix(col, cyan, glow)

                # Three stylized CF+LC bars forming an upward "< / >" glyph
                # Left vertical bar (L shape / amber)
                d_l_v = sd_rounded_box(nx + 0.20, ny, 0.055, 0.24, 0.025)
                d_l_h = sd_rounded_box(nx + 0.12, ny - 0.185, 0.135, 0.055, 0.025)
                if min(d_l_v, d_l_h) <= 0:
                    col = gold

                # Right F shape (cyan/blue top & mid, emerald dot)
                d_f_v = sd_rounded_box(nx - 0.08, ny, 0.055, 0.24, 0.025)
                d_f_t = sd_rounded_box(nx - 0.17, ny + 0.185, 0.145, 0.055, 0.025)
                d_f_m = sd_rounded_box(nx - 0.15, ny + 0.01, 0.12, 0.052, 0.024)
                if min(d_f_v, d_f_t, d_f_m) <= 0:
                    col = cyan

                # Small AC emerald accent pill bottom-right
                d_dot = math.hypot(nx - 0.24, ny - 0.185) - 0.058
                if d_dot <= 0:
                    col = emerald

                # Highlight rim on L
                if min(d_l_v, d_l_h) <= 0 and ny < -0.18:
                    col = mix(col, white, 0.18)

                r += col[0]
                g += col[1]
                b += col[2]
                a += col[3]

            idx = (y * size + x) * 4
            buf[idx] = int(r / 4)
            buf[idx + 1] = int(g / 4)
            buf[idx + 2] = int(b / 4)
            buf[idx + 3] = int(a / 4)
    return bytes(buf)


for sz in (16, 32, 48, 128):
    write_png(os.path.join(OUT_DIR, f"icon{sz}.png"), sz, sz, render_icon(sz))
print("Generated icons in", OUT_DIR)
