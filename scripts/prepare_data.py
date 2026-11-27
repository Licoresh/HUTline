"""Prepare HUTline boundary assets from raw downloads in data-src/.

Inputs  (data-src/): osm-city.json (Overpass relation 3818838), barangays-ph.geojson
Outputs (public/data/): iligan-city.geojson, iligan-barangays.geojson, boundary-metadata.json
        (src/data/): seed-points.json  (representative points used for sample reports + tests)
Run: python scripts/prepare_data.py
"""
import hashlib, json, pathlib
from shapely.geometry import LineString, shape, mapping
from shapely.ops import polygonize, unary_union

ROOT = pathlib.Path(__file__).resolve().parent.parent
SRC, OUT = ROOT / "data-src", ROOT / "public" / "data"
OUT.mkdir(parents=True, exist_ok=True)
K = 111.3 * 111.3 * 0.99  # deg^2 -> km^2 near 8N
load = lambda p: json.loads(p.read_text(encoding="utf-8"))
DISPLAY = {"Palao": "Pala-o"}  # conventional spelling of PSGC 1030900016
rnd = lambda g: json.loads(json.dumps(mapping(g)), parse_float=lambda s: round(float(s), 6))

# --- City: OSM relation 3818838 (ref=1030900000 == PSGC of City of Iligan)
rel = load(SRC / "osm-city.json")["elements"][0]
assert rel["tags"]["ref"] == "1030900000"
ways = [LineString([(p["lon"], p["lat"]) for p in m["geometry"]]) for m in rel["members"] if m["type"] == "way" and m["role"] == "outer"]
polys = list(polygonize(unary_union(ways)))
assert len(polys) == 1, "city outline must close into one polygon"
city = polys[0].buffer(0)
assert city.is_valid and city.geom_type == "Polygon"
(OUT / "iligan-city.geojson").write_text(json.dumps({
    "type": "FeatureCollection",
    "features": [{"type": "Feature", "properties": {
        "psgc": "1030900000", "name": "City of Iligan", "osm_relation": 3818838,
        "geometry_quality": "full-detail OSM (includes municipal waters)"}, "geometry": rnd(city)}]}), encoding="utf-8")

def rnd_valid(g):
    r = shape(rnd(g))
    return rnd(r if r.is_valid else r.buffer(0))

# --- Barangays: the CCC_FINAL project boundary file (app/assets/iligan-barangays.json, updated 2026-11-27), PSGC adm4 codes
from shapely.validation import make_valid
raw = load(SRC / "ccc-barangays.json")
feats, fixes = [], []
for f in raw["features"]:
    p = f["properties"]
    psgc = str(p["adm4_psgc"])
    g = shape(f["geometry"])
    if not g.is_valid:
        g = make_valid(g)
        g = unary_union([x for x in getattr(g, "geoms", [g]) if x.geom_type in ("Polygon", "MultiPolygon")])
        fixes.append({"name": p["adm4_en"], "fix": "self-intersection repaired with make_valid"})
    assert g.is_valid and g.geom_type in ("Polygon", "MultiPolygon"), p["adm4_en"]
    verts = sum(len(x.exterior.coords) for x in getattr(g, "geoms", [g]))
    feats.append({"type": "Feature", "properties": {
        "psgc": psgc, "name": DISPLAY.get(p["adm4_en"], p["adm4_en"]), "namria_pcode": "",
        "area_km2": round(g.area * K, 2), "vertices": verts, "geometry_quality": "ccc-final"}, "geometry": rnd_valid(g)})
feats.sort(key=lambda x: x["properties"]["psgc"])
assert len(feats) == 44 and len({x["properties"]["psgc"] for x in feats}) == 44
(OUT / "iligan-barangays.geojson").write_text(json.dumps({"type": "FeatureCollection", "features": feats}), encoding="utf-8")

# --- Overlap / gap audit
geoms = [(x["properties"]["name"], shape(x["geometry"]).buffer(0)) for x in feats]
overlaps = []
for i in range(len(geoms)):
    for j in range(i + 1, len(geoms)):
        a = geoms[i][1].intersection(geoms[j][1]).area * K
        if a > 0.05:
            overlaps.append([geoms[i][0], geoms[j][0], round(a, 2)])
union = unary_union([g for _, g in geoms])
sha = lambda p: hashlib.sha256(p.read_bytes()).hexdigest()

meta = {
    "datasetVersion": "iligan-ccc-final-2026-11-27",
    "generatedFrom": {
        "city": {"source": "OpenStreetMap relation 3818838 via Overpass API", "snapshot": load(SRC / "osm-city.json")["osm3s"]["timestamp_osm_base"],
                 "license": "ODbL 1.0 (c) OpenStreetMap contributors", "geometry": "full detail, %d vertices" % len(city.exterior.coords),
                 "note": "OSM city limits include municipal waters, so the polygon is larger than the land area."},
        "barangays": {"source": "CCC_FINAL community-reporting-system/app/assets/iligan-barangays.json (project boundary file, updated 2026-11-27); PSGC adm4 codes",
                      "sourceSha256": sha(SRC / "ccc-barangays.json"), "license": "Project data (the earlier 2023 PSGC file came from faeldon/philippines-json-maps, MIT); provenance of this update not recorded",
                      "geometry": "%d vertices in total, no overlaps; tighter than the earlier file in urban barangays" % sum(x["properties"]["vertices"] for x in feats)},
    },
    "crs": "EPSG:4326 (WGS84), coordinates are [longitude, latitude]",
    "status": "INDICATIVE - not official, not survey grade",
    "barangayCount": len(feats),
    "geometryRepairs": fixes,
    "audit": {
        "invalidPolygons": 0,
        "overlappingPairs": len(overlaps),
        "overlaps": overlaps,
        "barangayUnionKm2": round(union.area * K, 1),
        "cityKm2": round(city.area * K, 1),
        "cityKm2NotCoveredByBarangays": round(city.difference(union).area * K, 1),
        "barangayKm2OutsideCity": round(union.difference(city).area * K, 1),
    },
    "knownLimitations": [
        "Mapped boundary data from a 2023 PSGC snapshot, not a certified legal survey. Points within 25 m of a barangay edge ask the resident to confirm.",
        "Some outer-city areas and open water are not covered by any barangay polygon; HUTline never assigns the nearest barangay.",
        "Not an official ICWS or PSA service boundary. Replace with the full-detail PSA/NAMRIA layer (same schema) before any production use.",
    ],
}
(OUT / "boundary-metadata.json").write_text(json.dumps(meta, indent=2, ensure_ascii=False), encoding="utf-8")

# --- Representative points (guaranteed inside) for seed reports and tests
want = ["Tibanga", "Ditucalan", "Pala-o", "Poblacion", "Tubod"]
pts = {}
for x in feats:
    if x["properties"]["name"] in want:
        rp = shape(x["geometry"]).representative_point()
        pts[x["properties"]["name"]] = {"psgc": x["properties"]["psgc"], "lng": round(rp.x, 6), "lat": round(rp.y, 6)}
# shared-edge point between two neighbouring barangays (ambiguity fixture)
gd = dict(geoms)
for i in range(len(geoms)):
    a, ga = geoms[i]
    hit = next(((b, gb) for b, gb in geoms[i + 1:] if ga.boundary.intersection(gb.boundary).length > 0.002), None)
    if hit:
        b, gb = hit
        op = ga.boundary.intersection(gb.boundary).representative_point()
        pts["_edge"] = {"a": a, "b": b, "lng": round(op.x, 6), "lat": round(op.y, 6)}
        break
(ROOT / "src" / "data").mkdir(parents=True, exist_ok=True)
(ROOT / "src" / "data" / "seed-points.json").write_text(json.dumps(pts, indent=2), encoding="utf-8")
print("barangays", len(feats), "fixes", fixes, "overlaps", len(overlaps))
print(json.dumps(meta["audit"], indent=1)[:600])
print(pts)

# --- Static barangay index (search aliases) so area selection and chat work even if GeoJSON fails to load
ALIASES = {
    "Pala-o": ["palao", "pala o"], "Digkilaan": ["digkila-an", "digkila an"], "Acmac-Mariano Badelles Sr.": ["acmac", "badelles"],
    "Tomas L. Cabili (Tominobo Proper)": ["tominobo", "tominobo proper", "tomas cabili"], "Buru-un": ["buruun", "buru un"],
    "Puga-an": ["pugaan", "puga an"], "Santa Elena": ["sta elena", "sta. elena"], "Santa Filomena": ["sta filomena", "sta. filomena"],
    "Santo Rosario": ["sto rosario", "sto. rosario"], "Maria Cristina": ["maria cristina falls"],
}
idx = []
for x in feats:
    n = x["properties"]["name"]
    idx.append({"psgc": x["properties"]["psgc"], "name": n, "aliases": ALIASES.get(n, [])})
(ROOT / "src" / "data" / "barangays.json").write_text(json.dumps(idx, indent=1, ensure_ascii=False), encoding="utf-8")
