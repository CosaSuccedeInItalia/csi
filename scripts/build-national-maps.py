"""Produce a local national boundary and IPA headquarters bundle."""
import argparse
import collections
import csv
import hashlib
import io
import json
import re
import shutil
import tempfile
import zipfile
from pathlib import Path

import openpyxl
import shapefile
import shapely
from pyproj import Transformer
from shapely.geometry import MultiPolygon, Point, mapping, shape
from shapely.geometry.polygon import orient
from shapely.ops import transform, unary_union

parser = argparse.ArgumentParser()
parser.add_argument("--istat-boundaries", type=Path, required=True)
parser.add_argument("--istat-comuni", type=Path, required=True)
parser.add_argument("--ipa-enti", type=Path, required=True)
parser.add_argument("--output", type=Path, required=True)
parser.add_argument("--anncsu-zip", type=Path, action="append", default=[])
args = parser.parse_args()
if args.output.exists():
    raise SystemExit("Output already exists; choose a new directory")
workbook = openpyxl.load_workbook(args.istat_comuni, read_only=True, data_only=True)
sheet = workbook.worksheets[0]
rows = iter(sheet.values)
headers = list(next(rows))
code_col = headers.index("Codice Comune formato alfanumerico")
cat_col = headers.index("Codice Catastale del Comune")
name_col = headers.index("Denominazione in italiano")
comuni = {}
for row in rows:
    if row[code_col] is None:
        continue
    code = str(row[code_col]).zfill(6)
    comuni[code] = {"catastale": str(row[cat_col]).strip(), "name": str(row[name_col]).strip()}
if len(comuni) != 7894 or comuni.get("024129", {}).get("name") != "Castegnero Nanto":
    raise SystemExit("Unexpected ISTAT snapshot")
archive = zipfile.ZipFile(args.istat_boundaries)
root = "Com01012026_g/Com01012026_g_WGS84"
if "WGS_1984_UTM_Zone_32N" not in archive.read(root + ".prj").decode("ascii"):
    raise SystemExit("Unexpected CRS")
reader = shapefile.Reader(shp=io.BytesIO(archive.read(root+".shp")), shx=io.BytesIO(archive.read(root+".shx")), dbf=io.BytesIO(archive.read(root+".dbf")), encoding="latin1")
geometries = {}
names = {}
for record in reader.iterShapeRecords():
    fields = record.record.as_dict()
    code = fields["PRO_COM_T"]
    if code in geometries:
        raise ValueError("Duplicate geometry " + code)
    geometries[code] = shape(record.shape.__geo_interface__)
    names[code] = fields["COMUNE"]
if names.get("024027") != "Castegnero" or names.get("024071") != "Nanto":
    raise ValueError("Unexpected fusion predecessors")
geometries["024129"] = unary_union([geometries["024027"], geometries["024071"]])
if names.get("018082") != "Lirio" or names.get("018094") != "Montalto Pavese":
    raise ValueError("Unexpected incorporation predecessors")
geometries["018094"] = unary_union([geometries["018094"], geometries["018082"]])
projection = Transformer.from_crs(32632, 4326, always_xy=True).transform
source_boundary = {"id":"istat-confini-2026","kind":"boundary","name":"ISTAT – Confini generalizzati al 1 gennaio 2026","url":"https://www.istat.it/notizia/confini-delle-unita-amministrative-a-fini-statistici-al-1-gennaio-2018-2/","license":"CC BY 4.0","licenseUrl":"https://creativecommons.org/licenses/by/4.0/","referenceDate":"2026-01-01"}
source_ipa = {"id":"agid-ipa-enti","kind":"offices","name":"AgID – Indice dei domicili digitali, Enti","url":"https://indicepa.gov.it/ipa-dati/dataset/enti","license":"CC BY 4.0","licenseUrl":"https://creativecommons.org/licenses/by/4.0/","referenceDate":None}
fusion_source = {"id":"istat-fusione-2026","kind":"boundary","name":"ISTAT – Novità territoriali 2026","url":"https://www.istat.it/wp-content/uploads/2026/02/Novita-2026-2017-26febbraio2026.pdf","license":"CC BY 4.0","licenseUrl":"https://creativecommons.org/licenses/by/4.0/","referenceDate":"2026-02-21"}
groups = collections.defaultdict(list)
anomalies = collections.Counter()
with args.ipa_enti.open(encoding="utf-8-sig", newline="") as f:
    for row in csv.DictReader(f):
        if row["Codice_Categoria"] != "L6" or row["Tipologia"] != "Pubbliche Amministrazioni":
            continue
        code = row["Codice_comune_ISTAT"].strip()
        catastale = row["Codice_catastale_comune"].strip().upper()
        if code not in comuni or catastale != comuni[code]["catastale"]:
            anomalies["ipa_codice_non_riconciliato"] += 1
            continue
        if not row["Indirizzo"].strip() or not row["Codice_IPA"].strip():
            anomalies["ipa_indirizzo_o_id_assente"] += 1
            continue
        groups[code].append(row)
# The IPA c_<Belfiore> institutional identifier disambiguates entities sharing a municipality.
for code, candidates in list(groups.items()):
    if len(candidates) > 1:
        exact = [row for row in candidates if row["Codice_IPA"].casefold() == "c_" + comuni[code]["catastale"].casefold()]
        if len(exact) == 1:
            groups[code] = exact
            anomalies["ipa_disambiguati_per_codice_ente"] += 1


# Match only a complete, unambiguous street and ordinary civic number.
def address_key(value):
    match = re.fullmatch(r"\s*(.+?)[,\s]+(?:n[.°º]?\s*)?(\d+)\s*", value, re.I)
    if not match:
        return None
    return (re.sub(r"\s+", " ", match.group(1)).strip(" ,").casefold(), str(int(match.group(2))))

targets = {}
for code, candidates in groups.items():
    if len(candidates) == 1:
        key = address_key(candidates[0]["Indirizzo"])
        if key:
            targets[(code, *key)] = []
for file in args.anncsu_zip:
    if not zipfile.is_zipfile(file):
        raise ValueError("ANNCSU input is not a ZIP")
    with zipfile.ZipFile(file) as z:
        for member in z.namelist():
            if not member.lower().endswith(".csv"):
                continue
            with z.open(member) as binary:
                stream = io.TextIOWrapper(binary, encoding="utf-8-sig", newline="")
                sample = stream.read(8192)
                stream.seek(0)
                dialect = csv.Sniffer().sniff(sample, delimiters=";,|")
                for row in csv.DictReader(stream, dialect=dialect):
                    code = (row.get("CODICE_ISTAT") or "").strip().zfill(6)
                    if any((row.get(key) or "").strip() for key in ("ESPONENTE", "SPECIFICITA", "METRICO", "PROGRESSIVO_SNC")):
                        continue
                    street = re.sub(r"\s+", " ", (row.get("ODONIMO") or "").strip()).casefold()
                    civic = (row.get("CIVICO") or "").strip()
                    if not civic.isdigit():
                        continue
                    key = (code, street, str(int(civic)))
                    if key not in targets:
                        continue
                    coordinate = None
                    try:
                        lon = float(row["COORD_X_COMUNE"].replace(",", "."))
                        lat = float(row["COORD_Y_COMUNE"].replace(",", "."))
                        if 6 <= lon <= 19 and 35 <= lat <= 48:
                            coordinate = (lon, lat)
                    except (ValueError, TypeError, KeyError):
                        pass
                    targets[key].append(coordinate)
source_anncsu = {"id":"anncsu-indirizzario","kind":"offices","name":"Agenzia delle Entrate e ISTAT – ANNCSU indirizzario","url":"https://www.anncsu.gov.it/it/consultazione-dellarchivio/open-data/index.html","license":"CC BY 4.0","licenseUrl":"https://creativecommons.org/licenses/by/4.0/","referenceDate":None}

# Independently checked individual ANNCSU records. Never issue batch lookup requests.
verified_path = Path(__file__).with_name("national-map-verified-points.json")
verified = json.loads(verified_path.read_text(encoding="utf-8"))

args.output.parent.mkdir(parents=True, exist_ok=True)
staging = Path(tempfile.mkdtemp(prefix=".csi-national-", dir=args.output.parent))
counts = collections.Counter()
try:
    invalid_codes = []
    repaired_codes = []
    for code in sorted(comuni):
        if code == "015146":
            counts["milano_override"] += 1
            continue
        if code not in geometries:
            counts["confine_assente"] += 1
            continue
        original = geometries[code]
        if not original.is_valid:
            repaired = shapely.make_valid(original)
            if (repaired.geom_type not in ("Polygon", "MultiPolygon") or not repaired.is_valid
                    or abs(repaired.area - original.area) > max(original.area * 1e-10, 1e-6)):
                invalid_codes.append(code)
                counts["confine_non_valido"] += 1
                continue
            original = repaired
            repaired_codes.append(code)
        g = transform(projection, original)
        if g.geom_type == "Polygon":
            g = orient(g, sign=1)
        elif g.geom_type == "MultiPolygon":
            g = MultiPolygon([orient(x, sign=1) for x in g.geoms])
        else:
            raise ValueError("Unexpected geometry " + code)
        if not g.is_valid or g.is_empty:
            invalid_codes.append(code)
            counts["confine_non_valido"] += 1
            continue
        offices = []
        if len(groups[code]) == 1:
            row = groups[code][0]
            office = {"id":"ipa-"+row["Codice_IPA"],"name":row["Denominazione_ente"].strip(),"category":"sede-comunale","address":row["Indirizzo"].strip(),"sourceId":"agid-ipa-enti"}
            site = row["Sito_istituzionale"].strip()
            if re.match(r"^https://", site, re.I):
                office["url"] = site
            # Mail fields may identify individuals. Omit them without independent functional verification.
            point = verified.get(code)
            if point and row["Codice_IPA"] == point["ipaId"] and row["Indirizzo"].strip().casefold() == point["address"].casefold():
                if not g.covers(Point(point["longitude"], point["latitude"])):
                    raise ValueError("Verified point outside boundary " + code)
                office["longitude"] = point["longitude"]
                office["latitude"] = point["latitude"]
                office["locationSourceId"] = "anncsu-" + code
                counts["coordinate_verificate"] += 1
            key = address_key(row["Indirizzo"])
            matches = targets.get((code, *key), []) if key else []
            if not point and len(matches) == 1 and matches[0] is not None and g.covers(Point(matches[0])):
                office["longitude"], office["latitude"] = matches[0]
                office["locationSourceId"] = "anncsu-indirizzario"
                counts["coordinate_verificate"] += 1
            elif len(matches) > 1:
                anomalies["anncsu_corrispondenze_multiple"] += 1
            elif len(matches) == 1 and matches[0] is not None:
                anomalies["anncsu_fuori_confine"] += 1
            offices.append(office)
            counts["sedi_indirizzo"] += 1
        elif len(groups[code]) > 1:
            anomalies["ipa_multipli_stesso_comune"] += 1
        else:
            counts["senza_sede"] += 1
        sources = [source_boundary]
        if offices:
            sources.append(source_ipa)
        if offices and offices[0].get("locationSourceId"):
            if offices[0]["locationSourceId"] == "anncsu-indirizzario":
                sources.append(source_anncsu)
            else:
                sources.append({**source_anncsu, "id": "anncsu-" + code, "url": verified[code]["url"]})
        if code in ("024129", "018094"):
            sources.append(fusion_source)
        result = {"istatCode":code,"boundary":mapping(g),"offices":offices,"sources":sources}
        (staging/(code+".json")).write_text(json.dumps(result,ensure_ascii=False,separators=(",",":"))+"\n",encoding="utf8")
        counts["file"] += 1
    anncsu_inputs = [{"name": item.name, "sha256": hashlib.file_digest(item.open("rb"), "sha256").hexdigest()} for item in args.anncsu_zip]
    report = {"anncsuInputs":anncsu_inputs,"counts":dict(counts),"anomalies":dict(anomalies),"istatComuni":len(comuni),"geometriesOriginal":len(geometries)-1,"excludedBoundaryCodes":sorted(set(geometries)-set(comuni)),"missingBoundaryCodes":sorted(set(comuni)-set(geometries)),"repairedBoundaryCodes":repaired_codes,"invalidBoundaryCodes":invalid_codes,"derivedBoundaryCodes":["018094","024129"],"coordinatesVerified":counts["coordinate_verificate"],"inputs":{name:hashlib.sha256(path.read_bytes()).hexdigest() for name,path in [("istat_boundaries",args.istat_boundaries),("istat_comuni",args.istat_comuni),("ipa_enti",args.ipa_enti)]},"notes":["Milano usa override locale","IPA solo preparazione locale, pubblicazione soggetta ad approvazione del riuso","Nessun recapito o coordinata inferito","ANNCSU: usare solo ZIP ufficiali, corrispondenza esatta e univoca per indirizzo"]}
    (staging/"_coverage.json").write_text(json.dumps(report,ensure_ascii=False,indent=2)+"\n",encoding="utf8")
    staging.rename(args.output)
    print(json.dumps(report,ensure_ascii=False))
except BaseException:
    shutil.rmtree(staging)
    raise
