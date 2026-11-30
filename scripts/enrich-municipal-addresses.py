"""Match remaining municipal offices to additional civic and building records."""

import argparse
from collections import Counter, defaultdict
from datetime import date
import csv
import hashlib
import io
import json
from pathlib import Path
import re
import shutil
import tempfile
import zipfile

from shapely.geometry import Point, shape

from municipal_address import (
    address_key,
    municipal_civic_key,
    office_address_key,
    office_lookup_key,
    street_key,
)


SOURCE = {
    "id": "anncsu-indirizzario",
    "kind": "offices",
    "name": "Agenzia delle Entrate e ISTAT – ANNCSU indirizzario",
    "url": "https://www.anncsu.gov.it/it/consultazione-dellarchivio/open-data/index.html",
    "license": "CC BY 4.0",
    "licenseUrl": "https://creativecommons.org/licenses/by/4.0/",
    "referenceDate": None,
}


MUNICIPAL_BUILDING = re.compile(
    r"^(?:(?:il )?municipio|palazzo (?:comunale|municipale|del comune)|"
    r"(?:casa|sede) (?:comunale|municipale)|comune|rathaus|gemeindehaus|mairie|cesa de chemun)(?: di .+)?$"
)
WIKIDATA_ENTITY = re.compile(r"https?://www\.wikidata\.org/entity/(Q[1-9][0-9]*)$")
STREET_PARTICLES = {"di", "de", "del", "dei", "degli", "dell", "dello", "della", "delle"}


def wiki_addresses(value):
    value = re.split(r"(?:\s*[-–‒,]\s*|\s+)\d{5}\b", value.strip(), maxsplit=1)[0]
    value = re.split(r"\s+[-–‒]\s+", value, maxsplit=1)[0]
    value = re.sub(r"\s*\([^)]*\)\s*$", "", value).strip(" ,;-")
    parts = value.split(",")
    for length in range(1, len(parts) + 1):
        key = office_address_key(",".join(parts[:length]))
        if key:
            additional = {address_key(key[0], part) for part in parts[length:]}
            return {key} | (additional - {None})
    return {(street_key(value), None)}


def canonical_registry_street(value):
    value = re.sub(
        r"^(?:frazione|localita) .+? (?=(?:via|viale|piazza|piazzale|corso|vicolo) )",
        "", value,
    )
    value = re.sub(r"\bventitreesimo\b", "xxiii", value)
    return re.sub(r"\bpapa giovanni(?: xxiii)?$", "papa giovanni xxiii", value)


def office_registry_address(office):
    title = re.sub(
        r"^(?:comune|municipio) (?:di |del |della |dello |delle |dei |degli |d['’])?",
        "", office["name"], flags=re.IGNORECASE,
    )
    street = re.sub(rf"(?<=\d)\s+{re.escape(title.strip())}$", "", office["address"], flags=re.IGNORECASE)
    return office_lookup_key({**office, "address": street})


def wiki_street_match(expected, actual):
    expected = canonical_registry_street(expected)
    actual = canonical_registry_street(actual)
    if street_match(expected, actual):
        return True
    left, right = expected.split(), actual.split()
    if len(left) < 2 or len(right) < 2 or left[0] != right[0]:
        return False
    left = [token for token in left[1:] if token not in STREET_PARTICLES]
    right = [token for token in right[1:] if token not in STREET_PARTICLES]
    if not left or not right:
        return False
    if all(len(token) > 1 for token in left + right) and sorted(left) == sorted(right):
        return True
    shorter, longer = sorted((left, right), key=len)
    return len(shorter) < len(longer) and longer[-len(shorter):] == shorter


def load_wikidata_points(path):
    rows_by_code = defaultdict(set)
    with path.open(encoding="utf-8-sig", newline="") as stream:
        for row in csv.DictReader(stream):
            entity = WIKIDATA_ENTITY.fullmatch(row["item"])
            if not entity:
                continue
            codes = []
            if re.fullmatch(r"[0-9]{6}", row["istat"]):
                codes.append(row["istat"])
            belfiore = row.get("belfiore", "").upper()
            if re.fullmatch(r"[A-Z][0-9]{3}", belfiore):
                codes.append(belfiore)
            if not codes:
                continue
            try:
                lon, lat = float(row["lon"]), float(row["lat"])
            except ValueError:
                continue
            if 6 <= lon <= 19 and 35 <= lat <= 48:
                record = (entity[1], row["label"], row["address"], lon, lat)
                for code in codes:
                    rows_by_code[code].add(record)
    return rows_by_code


def wikidata_point(rows, office, boundary, reference_date):
    if office["category"] != "sede-comunale":
        return None
    key = office_registry_address(office)
    if not key:
        return None
    street, number = key
    single_building = len({row[0] for row in rows}) == 1
    candidates = defaultdict(set)
    for entity, label, address, lon, lat in rows:
        if not boundary.covers(Point(lon, lat)):
            continue
        if address:
            civic_numbers = {
                candidate_number
                for candidate_street, candidate_number in wiki_addresses(address)
                if wiki_street_match(street, candidate_street)
            }
            if not civic_numbers:
                continue
            if number and number in civic_numbers:
                rank = 3
            elif number and civic_numbers != {None}:
                continue
            else:
                rank = 2
        elif single_building and MUNICIPAL_BUILDING.fullmatch(street_key(label)):
            rank = 1
        else:
            continue
        candidates[rank].add((entity, round(lon, 7), round(lat, 7)))
    if not candidates:
        return None
    rank = max(candidates)
    best = candidates[rank]
    if len(best) != 1:
        return None
    entity, lon, lat = next(iter(best))
    source = {
        "id": "wikidata-municipio",
        "kind": "offices",
        "name": "Wikidata – edificio del municipio",
        "url": f"https://www.wikidata.org/wiki/{entity}",
        "license": "CC0 1.0",
        "licenseUrl": "https://creativecommons.org/publicdomain/zero/1.0/",
        "referenceDate": reference_date,
    }
    method = {1: "buildingInRegistry", 2: "streetInRegistry", 3: "civicInRegistry"}[rank]
    return (lon, lat), source, method


def street_match(expected, actual):
    if expected == actual:
        return 2
    left, right = expected.split(), actual.split()
    if len(left) != len(right) or len(left) < 3 or left[-1] != right[-1]:
        return 0
    if all(a == b or (min(len(a), len(b)) == 1 and a[0] == b[0]) for a, b in zip(left, right)):
        return 1
    return 0


def search_archive(archive, targets):
    by_civic = defaultdict(set)
    for code, street, number in targets:
        by_civic[code, number].add(street)
    matches = defaultdict(lambda: defaultdict(set))
    with zipfile.ZipFile(archive) as archive_file:
        for member in archive_file.namelist():
            if not member.lower().endswith(".csv"):
                continue
            with archive_file.open(member) as raw:
                reader = csv.reader(io.TextIOWrapper(raw, encoding="utf-8-sig"), delimiter=";")
                positions = {name: i for i, name in enumerate(next(reader))}
                code_i, street_i, number_i, suffix_i, lon_i, lat_i = (
                    positions[name] for name in (
                        "CODICE_ISTAT", "ODONIMO", "CIVICO", "ESPONENTE",
                        "COORD_X_COMUNE", "COORD_Y_COMUNE",
                    )
                )
                exclusions = [positions[k] for k in ("SPECIFICITA", "METRICO", "PROGRESSIVO_SNC")]
                name_variants = [positions[k] for k in ("DIZIONE_LINGUA1", "DIZIONE_LINGUA2")]
                for row in reader:
                    code = row[code_i]
                    number = row[number_i]
                    if not number.isascii() or not number.isdigit():
                        continue
                    suffix = row[suffix_i].strip().casefold()
                    if suffix and suffix not in {"bis", "ter", "quater"} and not (
                        len(suffix) == 1 and suffix.isascii() and suffix.isalpha()
                    ):
                        continue
                    number = str(int(number)) + suffix
                    expected_streets = by_civic.get((code, number))
                    if not expected_streets or any(row[i].strip() for i in exclusions):
                        continue
                    primary_street = street_key(row[street_i])
                    names = [primary_street, *(street_key(row[i]) for i in name_variants if row[i])]
                    position = None
                    try:
                        lon = float(row[lon_i].replace(",", "."))
                        lat = float(row[lat_i].replace(",", "."))
                        if 6 <= lon <= 19 and 35 <= lat <= 48:
                            position = (lon, lat)
                    except ValueError:
                        pass
                    for expected in expected_streets:
                        strength = max(street_match(expected, actual) for actual in names)
                        if strength:
                            matches[code, expected, number][strength].add((primary_street, position))
    return matches


def pick_point(candidates, boundary):
    if not candidates:
        return None
    records = candidates[max(candidates)]
    if len({street for street, _ in records}) != 1:
        return None
    points = {point for _, point in records}
    if len(points) != 1 or None in points:
        return None
    point = next(iter(points))
    return point if boundary.covers(Point(point)) else None


OVERTURE_LICENSES = {
    "ccby40": ("CC BY 4.0", "https://creativecommons.org/licenses/by/4.0/"),
    "cc0": ("CC0 1.0", "https://creativecommons.org/publicdomain/zero/1.0/"),
    "cc010": ("CC0 1.0", "https://creativecommons.org/publicdomain/zero/1.0/"),
    "odbl10": ("ODbL 1.0", "https://opendatacommons.org/licenses/odbl/1-0/"),
    "cdlapermissive20": (
        "CDLA Permissive 2.0", "https://cdla.dev/permissive-2-0/",
    ),
}


def load_overture_points(path):
    rows_by_address = defaultdict(set)
    with path.open(encoding="utf-8-sig", newline="") as stream:
        for row in csv.DictReader(stream):
            license_code = re.sub(r"[^a-z0-9]", "", row["license"].lower())
            if license_code not in OVERTURE_LICENSES:
                continue
            try:
                lon, lat = float(row["lon"]), float(row["lat"])
            except ValueError:
                continue
            if 6 <= lon <= 19 and 35 <= lat <= 48:
                key = (row["code"], row["street"], row["civic"])
                rows_by_address[key].add((lon, lat, license_code, row["dataset"]))
    return rows_by_address


def overture_point(records, boundary, reference_date):
    inside = [record for record in records if boundary.covers(Point(record[0], record[1]))]
    if len({(row[0], row[1]) for row in inside}) != 1:
        return None
    lon, lat, license_code, dataset = min(inside)
    name, url = OVERTURE_LICENSES[license_code]
    return (lon, lat), {
        "id": f"overture-address-{license_code}-{dataset}",
        "kind": "offices",
        "name": f"Overture Maps – {dataset}",
        "url": "https://docs.overturemaps.org/guides/addresses/",
        "license": name,
        "licenseUrl": url,
        "referenceDate": reference_date,
    }


def enrich(base, source_path, output, reference_date, report_key):
    use_wikidata = report_key in {"wikidataTownHallEnrichment", "wikidataTownHallRefinement"}
    use_overture = report_key == "overtureCivicEnrichment"
    if output.exists():
        raise ValueError(f"Output already exists: {output}")
    files = sorted(base.glob("[0-9][0-9][0-9][0-9][0-9][0-9].json"))
    if not files:
        raise ValueError(f"No municipal files in {base}")
    report = json.loads((base / "_coverage.json").read_text(encoding="utf-8"))
    if report_key in report:
        raise ValueError("Start from the bundle before this enrichment pass")
    if use_wikidata:
        matches = load_wikidata_points(source_path)
        print(f"Checking the Wikidata city hall registry ({len(matches)} identifiers)", flush=True)
    elif use_overture:
        matches = load_overture_points(source_path)
        print(f"Checking {len(matches)} address matches from Overture Maps", flush=True)
    else:
        targets = set()
        for file in files:
            municipality = json.loads(file.read_text(encoding="utf-8"))
            for office in municipality["offices"]:
                if "longitude" in office:
                    continue
                key = municipal_civic_key(file.stem, office["address"])
                if key:
                    targets.add((file.stem, *key))
        print(f"Checking {len(targets)} remaining civics against {source_path.name}", flush=True)
        matches = search_archive(source_path, targets)
    output.parent.mkdir(parents=True, exist_ok=True)
    staging = Path(tempfile.mkdtemp(prefix=".csi-additional-addresses-", dir=output.parent))
    counts = Counter()
    new_municipalities = []
    try:
        for file in files:
            data = json.loads(file.read_text(encoding="utf-8"))
            had_point = any("longitude" in office for office in data["offices"])
            boundary = None
            seen_sources = {source["id"] for source in data["sources"]}
            added = False
            for office in data["offices"]:
                if "longitude" in office:
                    continue
                if use_wikidata:
                    belfiore = office["id"].removeprefix("ipa-c_").upper()
                    records = matches.get(file.stem, set()) | matches.get(belfiore, set())
                else:
                    key = municipal_civic_key(file.stem, office["address"])
                    records = matches.get((file.stem, *key)) if key else None
                if not records:
                    continue
                if boundary is None:
                    boundary = shape(data["boundary"])
                if use_wikidata:
                    result = wikidata_point(records, office, boundary, reference_date)
                    if not result:
                        continue
                    point, source, method = result
                    counts[method] += 1
                elif use_overture:
                    result = overture_point(records, boundary, reference_date)
                    if not result:
                        continue
                    point, source = result
                else:
                    point = pick_point(records, boundary)
                    if point is None:
                        continue
                    source = {**SOURCE, "referenceDate": reference_date}
                office["longitude"], office["latitude"] = point
                office["locationSourceId"] = source["id"]
                if source["id"] not in seen_sources:
                    data["sources"].append(source)
                    seen_sources.add(source["id"])
                counts["officesGeocoded"] += 1
                added = True
            counts["municipalitiesWithPointsBefore"] += had_point
            counts["municipalitiesWithPointsAfter"] += had_point or added
            if not added:
                shutil.copyfile(file, staging / file.name)
                continue
            if not had_point:
                new_municipalities.append(file.stem)
            (staging / file.name).write_text(
                json.dumps(data, ensure_ascii=False, separators=(",", ":")) + "\n",
                encoding="utf-8",
            )
        with source_path.open("rb") as stream:
            checksum = hashlib.file_digest(stream, "sha256").hexdigest()
        report[report_key] = {
            "counts": dict(counts),
            "newMunicipalities": new_municipalities,
            "source": {"name": source_path.name, "sha256": checksum, "referenceDate": reference_date},
        }
        (staging / "_coverage.json").write_text(
            json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
        )
        staging.rename(output)
    except BaseException:
        shutil.rmtree(staging)
        raise
    print(json.dumps(counts, ensure_ascii=False))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--base", type=Path, required=True)
    sources = parser.add_mutually_exclusive_group(required=True)
    sources.add_argument("--anncsu-zip", type=Path)
    sources.add_argument("--wikidata-csv", type=Path)
    sources.add_argument("--overture-csv", type=Path)
    parser.add_argument("--refine-registry", action="store_true")
    parser.add_argument("--reference-date", type=date.fromisoformat, required=True)
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    if args.refine_registry and not args.wikidata_csv:
        parser.error("--refine-registry requires --wikidata-csv")
    source_path = args.anncsu_zip or args.wikidata_csv or args.overture_csv
    report_key = "exactAddressEnrichment"
    if args.overture_csv:
        report_key = "overtureCivicEnrichment"
    elif args.wikidata_csv:
        report_key = "wikidataTownHallRefinement" if args.refine_registry else "wikidataTownHallEnrichment"
    enrich(args.base, source_path, args.output, args.reference_date.isoformat(), report_key)


if __name__ == "__main__":
    main()
