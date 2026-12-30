from pathlib import Path
import math, struct, zlib

def make_png(path: Path, size: int, bg=(13, 58, 39), fg=(255, 201, 60)):
    def chunk(tag: bytes, data: bytes) -> bytes:
        crc = zlib.crc32(tag + data) & 0xFFFFFFFF
        return struct.pack("!I", len(data)) + tag + data + struct.pack("!I", crc)

    # Ngôi sao vàng 5 cánh trên nền xanh, lấy mẫu 3x3 mỗi điểm cho mịn cạnh
    c = size / 2.0
    pts = []
    for k in range(10):
        r = size * (0.36 if k % 2 == 0 else 0.1375)
        a = math.pi * k / 5
        pts.append((c + r * math.sin(a), size * 0.525 - r * math.cos(a)))

    def inside(x, y):
        hit = False
        for (x1, y1), (x2, y2) in zip(pts, pts[1:] + pts[:1]):
            if (y1 > y) != (y2 > y) and x < (x2 - x1) * (y - y1) / (y2 - y1) + x1:
                hit = not hit
        return hit

    raw = bytearray()
    for y in range(size):
        raw.append(0)
        for x in range(size):
            t = sum(inside(x + (i + 0.5) / 3, y + (j + 0.5) / 3) for i in range(3) for j in range(3)) / 9
            raw.extend((*(round(b + (f - b) * t) for b, f in zip(bg, fg)), 255))

    ihdr = struct.pack("!IIBBBBB", size, size, 8, 6, 0, 0, 0)
    idat = zlib.compress(bytes(raw), level=9)
    png = b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", ihdr) + chunk(b"IDAT", idat) + chunk(b"IEND", b"")
    path.write_bytes(png)

out_dir = Path("icons")
out_dir.mkdir(parents=True, exist_ok=True)
make_png(out_dir / "icon-192.png", 192)
make_png(out_dir / "icon-512.png", 512)
print("Đã tạo icons/icon-192.png và icons/icon-512.png")