"""Membangun height.png, cover.png, dan region.json di tools/terrain/ dari data terbuka.

Pakai:  python3 tools/build_terrain.py <folder_unduhan> tools/terrain/
        bun tools/cut_terrain.ts
Perintah kedua memotong hasilnya menjadi petak di data/ yang dimuat game.

Folder unduhan berisi petak Copernicus DEM GLO-30 (*.tif), ESA WorldCover 2021 (wc_*.tif),
dan runways.csv dari OurAirports.

height.png  16-bit abu-abu, satu satuan = HEIGHT_STEP meter; nilainya dibulatkan ke HEIGHT_ROUND meter
cover.png   RGB 8-bit: R = lahan terbangun, G = pepohonan, B = air (sisanya sawah/ladang)
"""
import csv, glob, json, math, sys, zlib, struct
import numpy as np, rasterio
from rasterio.merge import merge
from rasterio.transform import from_origin
from rasterio.warp import reproject, Resampling

SRC, OUT = sys.argv[1], sys.argv[2]
LAT0, LON0 = -6.2666, 106.8910            # titik acuan: Halim
M_LAT, M_LON = 110582.0, 111320.0 * math.cos(math.radians(LAT0)) * 1.0033
CELL = 100.0                               # meter per piksel
LAT_N, LAT_S, LON_W, LON_E = -5.90, -8.85, 106.36, 114.70
HEIGHT_STEP = 0.2
# Dibulatkan ke 1 m supaya PNG sekitar 0,8 MB lebih kecil. Satuan file tetap 0,2 m, jadi height.png lama dan baru
# sama-sama benar dengan region.json mana pun (service worker dan CDN bisa sesaat menyajikan campuran keduanya).
HEIGHT_ROUND = 1.0
# Kode seperti di runways.csv, yang masih memakai kode lama untuk Semarang, Solo, dan Adisutjipto, dan ID-0277 untuk Dhoho. Bandara tanpa koordinat landasan di sana (Purbalingga, Blora) belum ikut diratakan.
AIRPORTS = {"WIHH", "WICC", "WIII", "WIHP", "WICB", "WICA", "WICD", "WICM", "WICN", "WAHL", "WAHI", "WARJ", "WARQ", "WARS",
            "WARR", "WARA", "WARI", "WART", "WADY", "WARE", "ID-0277"}
# Landasan yang di runways.csv tidak ada koordinatnya, terlalu pendek, atau bergeser. Semarang sama seperti di src/config/airports.ts;
# yang lain diukur dari jejak landasan di WorldCover, dengan panjang resmi.
RUNWAY_FIXES = {code: dict(zip(("le_latitude_deg", "le_longitude_deg", "he_latitude_deg", "he_longitude_deg"), ends)) for code, ends in {
    "WARS": (-6.9623, 110.3633, -6.9773, 110.3810),
    "WARA": (-7.91839, 112.71181, -7.94036, 112.71716),
    "WARI": (-7.60366, 111.43252, -7.63123, 111.43442),
    "WART": (-7.01820, 113.88171, -7.02650, 113.89353),
    "WADY": (-8.31185, 114.32899, -8.30856, 114.35092),
    "WARE": (-8.24874, 113.69212, -8.23429, 113.69566),
}.items()}
# Dhoho dibangun setelah data medan direkam; ini rata-rata ketinggian kedua ambangnya di runways.csv (m).
LEVEL_FIXES = {"ID-0277": 100.0}
FLAT, BLEND = 450.0, 1500.0                # radius rata dan radius peralihan di sekitar landasan

w = int((LON_E - LON_W) * M_LON / CELL)
h = int((LAT_N - LAT_S) * M_LAT / CELL)
transform = from_origin(LON_W, LAT_N, CELL / M_LON, CELL / M_LAT)


def warp(paths, dtype, resampling, select=None):
    out = np.zeros((h, w), dtype)
    for p in paths:
        with rasterio.open(p) as src:
            tmp = np.zeros((h, w), dtype)
            if select is None:
                source = rasterio.band(src, 1)
                reproject(source, tmp, dst_transform=transform, dst_crs="EPSG:4326", resampling=resampling, dst_nodata=0)
            else:
                win = rasterio.windows.from_bounds(max(LON_W, src.bounds.left), max(LAT_S, src.bounds.bottom),
                                                   min(LON_E, src.bounds.right), min(LAT_N, src.bounds.top), src.transform)
                shape = (int(win.height // 3), int(win.width // 3))
                data = src.read(1, window=win, out_shape=shape, resampling=Resampling.nearest)
                tf = src.window_transform(win) * rasterio.Affine.scale(win.width / shape[1], win.height / shape[0])
                mask = np.isin(data, select).astype("float32")
                reproject(mask, tmp, src_transform=tf, src_crs=src.crs, dst_transform=transform,
                          dst_crs="EPSG:4326", resampling=resampling)
            out = np.maximum(out, tmp)
    return out


def write_png(path, arr):
    """Tulis PNG dengan filter yang hasilnya paling kecil: terbaik per baris atau satu filter untuk semua baris. Mendukung 16-bit abu-abu dan RGB 8-bit."""
    if arr.ndim == 2:
        raw = arr.astype(">u2").view("u1").reshape(arr.shape[0], -1); bpp, depth, ctype = 2, 16, 0
    else:
        raw = arr.astype("u1").reshape(arr.shape[0], -1); bpp, depth, ctype = 3, 8, 2
    prev = np.zeros(raw.shape[1], "i2"); rows = {k: [] for k in ("best", 0, 1, 2, 3, 4)}
    for line in raw.astype("i2"):
        left = np.concatenate([np.zeros(bpp, "i2"), line[:-bpp]])
        ul = np.concatenate([np.zeros(bpp, "i2"), prev[:-bpp]])
        p = left + prev - ul; pa, pb, pc = abs(p - left), abs(p - prev), abs(p - ul)
        paeth = np.where((pa <= pb) & (pa <= pc), left, np.where(pb <= pc, prev, ul))
        cands = [line, line - left, line - prev, line - (left + prev) // 2, line - paeth]
        cost = [np.abs(((c + 128) % 256) - 128).sum() for c in cands]
        k = int(np.argmin(cost)); rows["best"].append(bytes([k]) + (cands[k] % 256).astype("u1").tobytes()); prev = line
        for f in range(5): rows[f].append(bytes([f]) + (cands[f] % 256).astype("u1").tobytes())
    data = min((zlib.compress(b"".join(r), 9) for r in rows.values()), key=len)
    chunk = lambda t, d: struct.pack(">I", len(d)) + t + d + struct.pack(">I", zlib.crc32(t + d))
    with open(path, "wb") as f:
        f.write(b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", arr.shape[1], arr.shape[0], depth, ctype, 0, 0, 0))
                + chunk(b"IDAT", data) + chunk(b"IEND", b""))


def flatten_airports(height, water):
    """Ratakan medan di sekitar landasan: DEM memuat pohon dan gedung, jadi aslinya bergelombang."""
    runways = {}
    for r in csv.DictReader(open(f"{SRC}/runways.csv")):
        code = r["airport_ident"]
        if code not in AIRPORTS: continue
        r.update(RUNWAY_FIXES.get(code, {}))
        runways.setdefault(code, []).append([np.array([(float(r[f"{e}_longitude_deg"]) - LON_W) * M_LON, (LAT_N - float(r[f"{e}_latitude_deg"])) * M_LAT]) for e in ("le", "he")])
    elev = {}
    for code, lines in runways.items():
        # Hanya kotak di sekitar bandara yang dihitung, supaya memorinya tidak ikut membesar bersama wilayah.
        ends = np.array(lines).reshape(-1, 2)
        (x0, y0), (x1, y1) = ((ends.min(0) - BLEND) // CELL).astype(int), ((ends.max(0) + BLEND) // CELL).astype(int) + 1
        box = np.s_[max(y0, 0):min(y1, h), max(x0, 0):min(x1, w)]
        ys, xs = np.mgrid[box]
        px = (xs + .5) * CELL; py = (ys + .5) * CELL
        q = np.full(px.shape, np.inf)
        for a, b in lines:
            d = b - a; t = np.clip(((px - a[0]) * d[0] + (py - a[1]) * d[1]) / (d @ d), 0, 1)
            q = np.minimum(q, np.hypot(px - a[0] - t * d[0], py - a[1] - t * d[1]))
        level = LEVEL_FIXES.get(code) or round(float(np.median(height[box][q < 80])) / HEIGHT_ROUND) * HEIGHT_ROUND
        k = np.clip((q - FLAT) / (BLEND - FLAT), 0, 1); k = k * k * (3 - 2 * k)
        height[box] = level * (1 - k) + height[box] * k; elev[code] = round(level, 1)
        water[box][q < FLAT] = 0
    return elev


height = np.maximum(warp(sorted(glob.glob(f"{SRC}/Copernicus*.tif")), "float32", Resampling.average), 0)
wc = sorted(glob.glob(f"{SRC}/wc_*.tif"))
built, trees, water = (warp(wc, "float32", Resampling.average, c) for c in ([50], [10, 20, 95], [80]))
elev = flatten_airports(height, water)
water[(height < .4) & (built < .1) & (trees < .1)] = 1

write_png(f"{OUT}/height.png", np.round(np.round(height / HEIGHT_ROUND) * HEIGHT_ROUND / HEIGHT_STEP).astype("u2"))
write_png(f"{OUT}/cover.png", (np.dstack([built, trees, water]) * 15).round() * 17)
json.dump({"lat0": LAT0, "lon0": LON0, "metersPerLat": M_LAT, "metersPerLon": round(M_LON, 2), "latNorth": LAT_N, "lonWest": LON_W,
           "cell": CELL, "width": w, "height": h, "heightStep": HEIGHT_STEP, "airportElevation": elev},
          open(f"{OUT}/region.json", "w"), indent=2)
print(w, h, "maks", height.max(), elev)
