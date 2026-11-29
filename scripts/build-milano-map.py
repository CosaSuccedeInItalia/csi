"""Build the Milano map data from downloaded official resources."""
import argparse
import hashlib
import io
import json
import re
import zipfile
from pathlib import Path

import shapefile
from pyproj import Transformer
from shapely.geometry import MultiPolygon, Point, mapping, shape
from shapely.geometry.polygon import orient
from shapely.ops import transform

parser = argparse.ArgumentParser()
parser.add_argument("source_dir", type=Path)
parser.add_argument("output", type=Path)
args = parser.parse_args()
sources = {
    "istat.zip": "https://www.istat.it/storage/cartografia/confini_amministrativi/generalizzati/2026/Limiti01012026_g.zip",
    "ds549.json": "https://dati.comune.milano.it/dataset/fd54c20c-f677-402e-969d-f71ae189de75/resource/e4c5b3ac-6bf6-4d0d-bca7-87a49f496274/download/sportelli_di_quartiere_edit_layer_0_sedi_servizi_anagrafici_4326_final.geojson",
    "ds379.geojson": "https://dati.comune.milano.it/dataset/36ba21c2-8b48-43ce-bbe1-e236a8a49ff6/resource/99ecd085-0b04-4fb2-a66e-9795694d4fc4/download/ds379_municipi_label.geojson",
    "ds1299.json": "https://dati.comune.milano.it/dataset/a7f54a9a-8331-4825-bc52-6a69a10b0bd3/resource/6932eba6-77d0-4bc3-9608-9204f5b63576/download/ds1299_municipi_sedi.geojson",
}
for filename in sources:
    print(filename, hashlib.sha256((args.source_dir / filename).read_bytes()).hexdigest())

archive = zipfile.ZipFile(args.source_dir / "istat.zip")
root = "Com01012026_g/Com01012026_g_WGS84"
projection = archive.read(root + ".prj").decode("ascii")
if "WGS_1984_UTM_Zone_32N" not in projection:
    raise ValueError("Unexpected ISTAT coordinate system")
reader = shapefile.Reader(
    shp=io.BytesIO(archive.read(root + ".shp")),
    shx=io.BytesIO(archive.read(root + ".shx")),
    dbf=io.BytesIO(archive.read(root + ".dbf")),
    encoding="latin1",
)
records = list(reader.iterShapeRecords())
codes = [record.record.as_dict()["PRO_COM_T"] for record in records]
if len(set(codes)) != len(codes) or codes.count("015146") != 1:
    raise ValueError("Ambiguous ISTAT identifiers")
record = records[codes.index("015146")]
geometry = transform(
    Transformer.from_crs(32632, 4326, always_xy=True).transform,
    shape(record.shape.__geo_interface__),
)
if geometry.geom_type == "Polygon":
    geometry = orient(geometry, sign=1)
elif geometry.geom_type == "MultiPolygon":
    geometry = MultiPolygon([orient(part, sign=1) for part in geometry.geoms])
else:
    raise ValueError("Unexpected geometry")
if not geometry.is_valid:
    raise ValueError("Invalid boundary")

offices = []
for filename, source_id, category in [
    ("ds1299.json", "milano-ds1299", "municipio"),
    ("ds549.json", "milano-ds549", "anagrafe"),
]:
    data = json.loads((args.source_dir / filename).read_text(encoding="utf-8"))
    if data.get("crs", {}).get("properties", {}).get("name") != "urn:ogc:def:crs:OGC:1.3:CRS84":
        raise ValueError("Unexpected office CRS")
    for feature in data["features"]:
        props = feature["properties"]
        coords = feature["geometry"]["coordinates"]
        if feature["geometry"]["type"] != "Point" or not geometry.covers(Point(coords)):
            raise ValueError("Office point outside boundary")
        if category == "municipio":
            name = props["Municipio"].strip()
            address = " ".join([props["Indirizzo"].strip(), str(props["Civico"]).strip()])
        else:
            address = props["Indirizzo"].strip()
            title = props.get("titolo")
            name = "Servizi anagrafici - " + (title.strip() if title else address)
        slug = re.sub(r"[^a-z0-9]+", "-", address.lower()).strip("-")
        office = {
            "id": source_id + "-" + slug,
            "name": name,
            "category": category,
            "address": address,
            "longitude": coords[0],
            "latitude": coords[1],
            "sourceId": source_id,
        }
        if not name or not address:
            raise ValueError("Missing office data")
        # DS1299 conserva il vecchio indirizzo; la sede attuale è in via Dogana 2.
        # Coordinate del civico dal dataset comunale DS634, rilascio 2026-11-01.
        if office["id"] == "milano-ds1299-via-guglielmo-marconi-2":
            office["address"] = "Via Dogana 2"
            office["longitude"] = 9.189098
            office["latitude"] = 45.463342
            office["locationSourceId"] = "milano-ds634"
            if not geometry.covers(Point(office["longitude"], office["latitude"])):
                raise ValueError("Corrected Municipio 1 point outside boundary")
        offices.append(office)
details_path = Path(__file__).resolve().parents[1] / "apps/frontend/src/features/comuni/maps/data/015146.details.json"
details = json.loads(details_path.read_text(encoding="utf-8"))
office_ids = {office["id"] for office in offices}
if not set(details).issubset(office_ids):
    raise ValueError("Editorial details reference an unknown office")
for office in offices:
    if office["id"] in details:
        office["details"] = details[office["id"]]

if len({item["id"] for item in offices}) != len(offices):
    raise ValueError("Duplicate office identifiers")
district_data = json.loads((args.source_dir / "ds379.geojson").read_text(encoding="utf-8"))
if district_data.get("crs", {}).get("properties", {}).get("name") != "EPSG:4326":
    raise ValueError("Unexpected district CRS")
districts = []
for feature in sorted(district_data["features"], key=lambda item: item["properties"]["MUNICIPIO"]):
    number = feature["properties"]["MUNICIPIO"]
    district_geometry = feature["geometry"]
    district_shape = shape(district_geometry)
    if district_geometry["type"] not in ("Polygon", "MultiPolygon") or not district_shape.is_valid or district_shape.has_z or district_shape.is_empty:
        raise ValueError("Invalid district geometry")
    districts.append({"name": f"Municipio {number}", "geometry": district_geometry})
if [district["name"] for district in districts] != [f"Municipio {i}" for i in range(1, 10)]:
    raise ValueError("Expected nine municipalities")
license_url = "https://creativecommons.org/licenses/by/4.0/deed.it"
result = {
    "istatCode": "015146",
    "boundary": mapping(geometry),
    "offices": offices,
    "districts": districts,
    "sources": [
        {"id": "istat-confini-2026", "kind": "boundary", "name": "Istat – Confini delle unità amministrative a fini statistici, generalizzati", "url": sources["istat.zip"], "license": "CC BY 4.0", "licenseUrl": license_url, "referenceDate": "2026-01-01"},
        {"id": "milano-ds1299", "kind": "offices", "name": "Comune di Milano – Sedi municipi nel Comune di Milano (DS1299)", "url": "https://dati.comune.milano.it/dataset/ds1299-sedi-municipi-nel-comune-di-milano", "license": "CC BY 4.0", "licenseUrl": license_url, "referenceDate": "2023-03-07"},
        {"id": "milano-ds549", "kind": "offices", "name": "Comune di Milano – Sedi dei servizi anagrafici (DS549)", "url": "https://dati.comune.milano.it/dataset/ds549-sedi-dei-servizi-anagrafici", "license": "CC BY 4.0", "licenseUrl": license_url, "referenceDate": "2026-01-28"},
        {"id": "milano-ds634", "kind": "offices", "name": "Comune di Milano – Numeri civici con coordinate geografiche (DS634)", "url": "https://dati.comune.milano.it/dataset/ds634-numeri-civici-coordinate", "license": "CC BY 4.0", "licenseUrl": license_url, "referenceDate": "2026-11-01"},
        {"id": "milano-ds379", "kind": "districts", "name": "Comune di Milano – Territorio: superficie dei Municipi (DS379)", "url": "https://dati.comune.milano.it/dataset/ds379-infogeo-municipi-superficie", "license": "CC BY 4.0", "licenseUrl": license_url, "referenceDate": None},
    ],
}
args.output.parent.mkdir(parents=True, exist_ok=True)
args.output.write_text(json.dumps(result, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
print("istat features", len(records), "offices", len(offices))
