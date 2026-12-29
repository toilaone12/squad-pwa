from pathlib import Path
import struct, zlib

def make_png(path: Path, size: int, bg=(30, 41, 59), fg=(37, 99, 235)):
    def chunk(tag: bytes, data: bytes) -> bytes:
        crc = zlib.crc32(tag + data) & 0xFFFFFFFF
        return struct.pack("!I", len(data)) + tag + data + struct.pack("!I", crc)

    raw = bytearray()
    cx = cy = size / 2.0
    r_outer = size * 0.42
    r_inner = size * 0.22
    for y in range(size):
        raw.append(0)
        for x in range(size):
            d = ((x - cx) ** 2 + (y - cy) ** 2) ** 0.5
            color = fg if d <= r_outer and (d >= r_inner or abs(x - cx) < size * 0.06) else bg
            raw.extend((*color, 255))

    ihdr = struct.pack("!IIBBBBB", size, size, 8, 6, 0, 0, 0)
    idat = zlib.compress(bytes(raw), level=9)
    png = b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", ihdr) + chunk(b"IDAT", idat) + chunk(b"IEND", b"")
    path.write_bytes(png)

out_dir = Path("icons")
out_dir.mkdir(parents=True, exist_ok=True)
make_png(out_dir / "icon-192.png", 192)
make_png(out_dir / "icon-512.png", 512)
print("Đã tạo icons/icon-192.png và icons/icon-512.png")