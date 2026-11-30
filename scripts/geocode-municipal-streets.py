"""Locate remaining municipal addresses on mapped streets and localities."""

import argparse
from collections import Counter, defaultdict
import csv
from datetime import date
from functools import lru_cache
import hashlib
import io
import json
from math import cos, hypot, radians
from pathlib import Path
import re
import shutil
import tempfile
import zipfile
from urllib.parse import urlsplit

import osmium
from shapely.geometry import LineString, Point, Polygon, shape
from shapely.ops import linemerge, unary_union
from shapely.strtree import STRtree

from municipal_address import address_key, office_lookup_key, street_key


ROADS = {"via", "viale", "piazza", "piazzale", "corso", "vicolo", "largo", "strada"}
LOCALITIES = {"frazione", "localita", "borgata", "contrada"}
PLACES = {"hamlet", "village", "town", "suburb", "neighbourhood", "isolated_dwelling", "locality"}
NAME_TAGS = ("name", "official_name", "alt_name", "loc_name", "name:it", "name:de", "name:fr", "name:sl")
PARTICLES = {"di", "de", "del", "della", "dei", "delle", "degli", "dello"}
SOURCE = {
    "id": "openstreetmap-address-geometry",
    "kind": "offices",
    "name": "OpenStreetMap – strade, civici e località",
    "url": "https://www.openstreetmap.org/",
    "license": "ODbL 1.0 © OpenStreetMap contributors",
    "licenseUrl": "https://www.openstreetmap.org/copyright",
}


ANNCSU_SOURCE = {
    "id": "anncsu-address-geometry",
    "kind": "offices",
    "name": "Agenzia delle Entrate e ISTAT – civici della via in ANNCSU",
    "url": "https://www.anncsu.gov.it/it/consultazione-dellarchivio/open-data/index.html",
    "license": "CC BY 4.0",
    "licenseUrl": "https://creativecommons.org/licenses/by/4.0/",
}


def municipality_name(name):
    key = street_key(name)
    return re.sub(r"^(?:comune|municipio) (?:di |del |della |dello |delle |dei |degli |d )?", "", key)


@lru_cache(maxsize=200_000)
def road_key(value):
    value = street_key(value)
    value = re.sub(r"^(?:frazione|localita) .+? (?=(?:via|viale|piazza|piazzale|corso|vicolo|largo|strada) )", "", value)
    value = re.sub(r"\bventitreesimo\b", "xxiii", value)
    value = re.sub(r"(?<= )s (?=\w)", "san ", value)
    return re.sub(r"\bpapa giovanni(?: xxiii)?$", "papa giovanni xxiii", value)


def address_parts(office):
    town = municipality_name(office["name"])
    address = re.split(r"(?:\s*[-–‒,]\s*|\s+)\d{5}\b", office["address"], maxsplit=1)[0].strip(" ,")
    key = office_lookup_key({**office, "address": address})
    if key and key[1] is None:
        canonical = street_key(address)
        without_town = re.sub(rf"(?<=\d)\s+{re.escape(town)}$", "", canonical)
        key = office_lookup_key({**office, "address": without_town})
    first, house = key or ('', None)
    first = road_key(first)
    place_kind, _, place_name = first.partition(" ")
    if first == town or first in {"capoluogo", "frazione capoluogo", "localita capoluogo"}:
        locality = town
    elif place_kind in LOCALITIES and place_name:
        locality = place_name
    else:
        locality = None
    return first, house, locality


@lru_cache(maxsize=30_000)
def deletion_keys(word):
    return {word, *(word[:index] + word[index + 1:] for index in range(len(word)))}


def road_strength(expected, actual):
    if expected == actual:
        return 3
    left, right = expected.split(), actual.split()
    if len(left) < 2 or len(right) < 2:
        return 0
    if left[0] != right[0]:
        return 2 if {left[0], right[0]} <= ROADS and left[1:] == right[1:] else 0
    left = [word for word in left[1:] if word not in PARTICLES]
    right = [word for word in right[1:] if word not in PARTICLES]
    if not left or not right:
        return 0
    if left[-1] != right[-1]:
        if min(len(left[-1]), len(right[-1])) >= 6 and left[:-1] == right[:-1]:
            if deletion_keys(left[-1]) & deletion_keys(right[-1]):
                return 1
        return 0
    if len(left) == len(right) and all(
        a == b or (min(len(a), len(b)) == 1 and a[0] == b[0])
        for a, b in zip(left, right)
    ):
        return 2
    shorter, longer = sorted((left, right), key=len)
    return 1 if longer[-len(shorter):] == shorter else 0


def road_names(tags):
    return {road_key(value) for tag in NAME_TAGS for value in (tags.get(tag) or "").split(";") if value}


def metres(a, b):
    return hypot((a.x - b.x) * 111_320 * cos(radians((a.y + b.y) / 2)), (a.y - b.y) * 111_320)


def line_parts(geometry):
    if geometry.geom_type == "LineString":
        return [geometry] if not geometry.is_empty else []
    if geometry.geom_type in {"MultiLineString", "GeometryCollection"}:
        return [line for part in geometry.geoms for line in line_parts(part)]
    return []


def estimate_civic(number, civics, boundary):
    if not number or not number.isdigit():
        return None
    target = int(number)
    safe = {
        int(key): next(iter(points))
        for key, points in civics.items()
        if key.isdigit() and int(key) % 2 == target % 2 and len(points) == 1
    }
    before = max((value for value in safe if value < target), default=None)
    after = min((value for value in safe if value > target), default=None)
    if before is None or after is None or after - before > 24:
        return None
    first, second = Point(safe[before]), Point(safe[after])
    if metres(first, second) > 200:
        return None
    point = LineString([first, second]).interpolate((target - before) / (after - before), normalized=True)
    return point if boundary.covers(point) else None


def resolve_geometry(target, roads, civics, halls, localities, hall_conflict=False):
    boundary, _, house, _ = target
    known = civics.get(house, set())
    if len(known) == 1:
        return Point(next(iter(known))), None

    lines = []
    squares = []
    if roads:
        best = max(rank for rank, _, _ in roads)
        top = [(name, geometry) for rank, name, geometry in roads if rank == best]
        if len({name for name, _ in top}) == 1:
            for _, geometry in top:
                clipped = geometry.intersection(boundary)
                if geometry.geom_type == "Polygon":
                    if not clipped.is_empty:
                        squares.append(clipped.representative_point())
                else:
                    lines.extend(line_parts(clipped))

    # Town halls with incomplete names can be matched when they sit on the requested street.
    along_street = [
        point for point in halls
        if any(metres(point, square) <= 70 for square in squares)
        or any(metres(point, line.interpolate(line.project(point))) <= 45 for line in lines)
    ]
    if along_street and all(metres(along_street[0], point) <= 30 for point in along_street):
        return along_street[0], "building"

    estimate = estimate_civic(house, civics, boundary)
    if estimate is not None:
        return estimate, "interpolated"

    if halls and not hall_conflict and all(metres(halls[0], point) <= 30 for point in halls):
        return halls[0], "building"

    if squares and all(metres(squares[0], point) <= 120 for point in squares):
        return squares[0], "street"

    if lines:
        merged = unary_union(lines)
        if merged.geom_type == "MultiLineString":
            merged = linemerge(merged)
        parts = line_parts(merged)
        if parts:
            main = max(parts, key=lambda line: line.length)
            if all(metres(part.interpolate(0.5, normalized=True), main.interpolate(main.project(part.interpolate(0.5, normalized=True)))) <= 110 for part in parts):
                return main.interpolate(0.5, normalized=True), "street"

    if localities and all(metres(localities[0], point) <= 180 for point in localities):
        return localities[0], "locality"
    return None


def scan_osm(path, targets):
    codes = list(targets)
    boundary_tree = STRtree([targets[code][0] for code in codes])
    names_by_last_word = defaultdict(set)
    near_names = defaultdict(set)
    for _, expected, _, _ in targets.values():
        if expected:
            last = expected.split()[-1]
            names_by_last_word[last].add(expected)
            if len(last) >= 6:
                for alias in deletion_keys(last):
                    near_names[alias].add(expected)

    def names_with_shared_ending(name):
        last = name.split()[-1]
        candidates = names_by_last_word.get(last, set()).copy()
        if len(last) >= 6:
            for alias in deletion_keys(last):
                candidates.update(near_names.get(alias, ()))
        return candidates

    def road_matches(names):
        return {
            (expected, name, strength)
            for name in names
            if name
            for expected in names_with_shared_ending(name)
            if (strength := road_strength(expected, name))
        }

    ways = []
    refs = osmium.IdTracker()
    stream = osmium.FileProcessor(path, osmium.osm.WAY).with_filter(
        osmium.filter.KeyFilter("highway", "place", "amenity")
    )
    for way in stream:
        square = way.tags.get("place") == "square"
        hall = way.tags.get("amenity") == "townhall" and way.tags.get("disused") != "yes"
        matches = road_matches(road_names(way.tags)) if square or "highway" in way.tags else set()
        if not matches and not hall:
            continue
        nodes = tuple(node.ref for node in way.nodes)
        if len(nodes) < 2:
            continue
        tags = dict(way.tags) if hall else {}
        ways.append((nodes, square, hall, matches, tags))
        for node in nodes:
            refs.add_node(node)

    stream = osmium.FileProcessor(path, osmium.osm.NODE).with_filter(refs.id_filter())
    locations = {
        node.id: (node.location.lon, node.location.lat)
        for node in stream
        if node.location.valid()
    }
    roads, halls = defaultdict(list), defaultdict(list)
    hall_conflicts = set()

    def add_hall(point, tags):
        if re.search(r"\b(ex|vecchio|antico)\b", street_key(tags.get("name") or "")):
            return
        for index in boundary_tree.query(point, predicate="intersects"):
            code = codes[index]
            _, expected, number, _ = targets[code]
            street = tags.get("addr:street")
            civic = tags.get("addr:housenumber")
            if street and not road_strength(expected, road_key(street)):
                hall_conflicts.add(code)
                continue
            if civic and number:
                key = address_key(expected, civic)
                if not key or key[1] != number:
                    hall_conflicts.add(code)
                    continue
            halls[code].append(point)

    for nodes, square, hall, matches, tags in ways:
        if not all(node in locations for node in nodes):
            continue
        positions = [locations[node] for node in nodes]
        geometry = Polygon(positions) if (square or hall) and len(nodes) >= 4 and nodes[0] == nodes[-1] else LineString(positions)
        if geometry.is_empty or not geometry.is_valid:
            continue
        if hall and geometry.geom_type == "Polygon":
            add_hall(geometry.representative_point(), tags)
        if matches:
            for index in boundary_tree.query(geometry, predicate="intersects"):
                code = codes[index]
                expected = targets[code][1]
                for target_name, actual, strength in matches:
                    if target_name == expected:
                        roads[code].append((strength, actual, geometry))

    civics = defaultdict(lambda: defaultdict(set))
    localities = defaultdict(list)
    stream = osmium.FileProcessor(path, osmium.osm.NODE).with_filter(
        osmium.filter.KeyFilter("addr:housenumber", "place", "amenity")
    )
    for node in stream:
        if not node.location.valid():
            continue
        tags = node.tags
        place = tags.get("place") in PLACES
        hall = tags.get("amenity") == "townhall" and tags.get("disused") != "yes"
        street = tags.get("addr:street")
        number = tags.get("addr:housenumber")
        named_street = road_key(street) if street and number else ""
        candidates = names_by_last_word.get(named_street.split()[-1], set()) if named_street else set()
        if not candidates and not place and not hall:
            continue
        point = Point(node.location.lon, node.location.lat)
        if hall:
            add_hall(point, tags)
        for index in boundary_tree.query(point, predicate="intersects"):
            code = codes[index]
            _, expected, _, wanted_place = targets[code]
            if expected in candidates and road_strength(expected, named_street) >= 2:
                key = address_key(expected, number)
                if key:
                    civics[code][key[1]].add((point.x, point.y))
            if place and wanted_place and wanted_place in road_names(tags):
                localities[code].append(point)

    return roads, civics, halls, localities, hall_conflicts


def scan_anncsu(path, targets):
    streets = defaultdict(dict)
    address_names = {}
    with zipfile.ZipFile(path) as archive:
        csv_members = [name for name in archive.namelist() if name.lower().endswith(".csv")]
        for name in csv_members:
            with archive.open(name) as raw:
                reader = csv.reader(io.TextIOWrapper(raw, encoding="utf-8-sig"), delimiter=";")
                positions = {field: index for index, field in enumerate(next(reader))}
                code_i, street_id_i, street_i, number_i, suffix_i, lon_i, lat_i = (
                    positions[field] for field in (
                        "CODICE_ISTAT", "PROGRESSIVO_NAZIONALE", "ODONIMO", "CIVICO",
                        "ESPONENTE", "COORD_X_COMUNE", "COORD_Y_COMUNE",
                    )
                )
                exclusions = [positions[field] for field in ("SPECIFICITA", "METRICO", "PROGRESSIVO_SNC")]
                for row in reader:
                    code = row[code_i]
                    if code not in targets or any(row[index].strip() for index in exclusions):
                        continue
                    boundary, expected, _, _ = targets[code]
                    street_id = row[street_id_i]
                    key = (code, street_id)
                    if key not in address_names:
                        address_names[key] = road_strength(expected, road_key(row[street_i]))
                    rank = address_names[key]
                    if not rank:
                        continue
                    if street_id not in streets[code]:
                        streets[code][street_id] = (rank, defaultdict(set))
                    civic = address_key(expected, row[number_i] + row[suffix_i])
                    if not civic:
                        continue
                    try:
                        lon = float(row[lon_i].replace(",", "."))
                        lat = float(row[lat_i].replace(",", "."))
                    except ValueError:
                        continue
                    if not (6 <= lon <= 19 and 35 <= lat <= 48 and boundary.covers(Point(lon, lat))):
                        continue
                    streets[code][street_id][1][civic[1]].add((lon, lat))
    return streets


def resolve_anncsu(target, streets):
    if not streets:
        return None
    boundary, _, number, _ = target
    top = max(rank for rank, _ in streets.values())
    candidates = [points for rank, points in streets.values() if rank == top]
    if len(candidates) != 1:
        return None
    civics = candidates[0]
    exact = civics.get(number, set())
    if len(exact) == 1:
        return Point(next(iter(exact))), None if top >= 2 else "street"
    estimated = estimate_civic(number, civics, boundary)
    if estimated is not None:
        return estimated, "interpolated"

    unique = sorted(
        (int(key), next(iter(points)))
        for key, points in civics.items()
        if key.isdigit() and len(points) == 1
    )
    if not unique:
        return None
    if number and number.isdigit():
        distances = [(abs(civic - int(number)), position) for civic, position in unique]
        distance, point = min(distances)
        if distance > 18 or sum(item[0] == distance for item in distances) != 1:
            return None
    else:
        point = unique[len(unique) // 2][1]
    return Point(point), "street"


def build(base, source_path, output, reference_date, use_anncsu=False, use_official=False):
    if output.exists():
        raise ValueError(f"Output already exists: {output}")
    files = sorted(base.glob("[0-9][0-9][0-9][0-9][0-9][0-9].json"))
    report = json.loads((base / "_coverage.json").read_text(encoding="utf-8"))
    targets, headquarters = {}, {}
    target_files = files
    if use_official:
        for key in ("manualMunicipalPointReview", "directAddressGeocoding", "officialMunicipalPointEnrichment", "addressPositionPreview"):
            if key in report:
                missing = set(report[key]["municipalitiesWithoutPoint"])
                target_files = [file for file in files if file.stem in missing]
                break
    for file in target_files:
        data = json.loads(file.read_text(encoding="utf-8"))
        if any("longitude" in office for office in data["offices"]):
            continue
        seat = next((office for office in data["offices"] if office["category"] == "sede-comunale"), None)
        if not seat:
            continue
        street, number, locality = address_parts(seat)
        targets[file.stem] = shape(data["boundary"]), street, number, locality
        headquarters[file.stem] = seat["id"]

    print(f"Locating remaining headquarters in {len(targets)} municipalities", flush=True)
    if use_official:
        official_points = json.loads(source_path.read_text(encoding="utf-8"))
        official_exceptions = json.loads(
            Path(__file__).with_name("national-map-official-exceptions.json").read_text(encoding="utf-8")
        )
        providers = {record.get("provider") for record in official_points.values()}
        if "reviewed" in providers:
            report_key = "manualMunicipalPointReview"
        elif providers - {None}:
            report_key = "directAddressGeocoding"
        else:
            report_key = "officialMunicipalPointEnrichment"
    elif use_anncsu:
        anncsu_streets = scan_anncsu(source_path, targets)
        source = ANNCSU_SOURCE
        report_key = "anncsuStreetGeometryEnrichment"
    else:
        roads, civics, halls, localities, hall_conflicts = scan_osm(source_path, targets)
        source = SOURCE
        report_key = "streetGeometryRefinement" if "streetGeometryEnrichment" in report else "streetGeometryEnrichment"

    output.parent.mkdir(parents=True, exist_ok=True)
    staging = Path(tempfile.mkdtemp(prefix=".csi-street-coordinates-", dir=output.parent))
    counts, missing = Counter(), []
    try:
        for file in files:
            code = file.stem
            resolution = None
            if code in targets:
                if use_official:
                    if code in official_points:
                        record = official_points[code]
                        point = Point(record["longitude"], record["latitude"])
                        url = urlsplit(record["url"])
                        expected_host = {
                            "anncsu": "anncsu.open.agenziaentrate.gov.it",
                            "photon": "www.openstreetmap.org",
                        }.get(record.get("provider"))
                        outside_source = record.get("outsideAddressSource")
                        exception = official_exceptions.get(code, {})
                        official_seat_outside_boundary = (
                            outside_source
                            and outside_source == exception.get("sourceUrl")
                            and record["address"] == exception.get("office", {}).get("address")
                            and record["officeId"] == exception.get("office", {}).get("id")
                        )
                        reviewed_address = urlsplit(record.get("addressSource", ""))
                        reviewed_outside_boundary = (
                            record.get("provider") == "reviewed"
                            and record.get("outsideBoundary") is True
                            and reviewed_address.scheme == "https"
                            and reviewed_address.hostname
                        )
                        if (
                            (
                                not targets[code][0].covers(point)
                                and not official_seat_outside_boundary
                                and not reviewed_outside_boundary
                            )
                            or not (-180 <= point.x <= 180 and -90 <= point.y <= 90)
                            or url.scheme != "https"
                            or not url.hostname
                            or (expected_host and url.hostname != expected_host)
                        ):
                            raise ValueError(f"Invalid point or source for {code}")
                        precision = record.get("locationPrecision")
                        if precision not in (None, "street", "locality", "building", "interpolated"):
                            raise ValueError(f"Invalid precision for {code}")
                        resolution = (point, precision)
                elif use_anncsu:
                    resolution = resolve_anncsu(targets[code], anncsu_streets[code])
                else:
                    resolution = resolve_geometry(
                        targets[code], roads[code], civics[code], halls[code], localities[code],
                        code in hall_conflicts,
                    )
            if not resolution:
                shutil.copyfile(file, staging / file.name)
                if code in targets:
                    missing.append(code)
                continue
            point, precision = resolution
            data = json.loads(file.read_text(encoding="utf-8"))
            office = next(item for item in data["offices"] if item["id"] == headquarters[code])
            if use_official:
                record = official_points[code]
                if office["id"] != record["officeId"] or office["address"] != record["address"]:
                    raise ValueError(f"The official point no longer matches the address for {code}")
                provider = record.get("provider")
                if provider == "anncsu":
                    source = {
                        **ANNCSU_SOURCE,
                        "id": "anncsu-address-direct",
                        "name": "Agenzia delle Entrate e ISTAT – consultazione puntuale ANNCSU",
                        "url": record["url"],
                    }
                elif provider == "photon":
                    source = {
                        **SOURCE,
                        "id": "openstreetmap-photon",
                        "name": "OpenStreetMap – indirizzo individuato con Photon",
                        "url": record["url"],
                    }
                elif provider == "reviewed":
                    source = {
                        "id": "reviewed-municipal-location",
                        "kind": "offices",
                        "name": record["sourceName"],
                        "url": record["url"],
                        "license": record.get("license", "Da verificare"),
                        "licenseUrl": record.get("licenseUrl", record["url"]),
                    }
                    if record.get("addressSource"):
                        reviewed_address_source = urlsplit(record["addressSource"])
                        if reviewed_address_source.scheme != "https" or not reviewed_address_source.hostname:
                            raise ValueError(f"Invalid institutional address source for {code}")
                        office["url"] = record["addressSource"]
                else:
                    source = {
                        "id": "official-municipal-location",
                        "kind": "offices",
                        "name": "Comune – ubicazione della sede municipale",
                        "url": record["url"],
                        "license": "Da verificare",
                        "licenseUrl": record["url"],
                    }
            office["longitude"], office["latitude"] = point.x, point.y
            office["locationSourceId"] = source["id"]
            if precision:
                office["locationPrecision"] = precision
            data["sources"].append({**source, "referenceDate": reference_date})
            counts[precision or "civic"] += 1
            (staging / file.name).write_text(
                json.dumps(data, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8"
            )
        with source_path.open("rb") as raw:
            checksum = hashlib.file_digest(raw, "sha256").hexdigest()
        report[report_key] = {
            "counts": dict(counts),
            "municipalitiesWithoutPoint": missing,
            "input": {"name": source_path.name, "sha256": checksum, "referenceDate": reference_date},
        }
        (staging / "_coverage.json").write_text(
            json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
        )
        staging.rename(output)
    except BaseException:
        shutil.rmtree(staging)
        raise
    print(json.dumps({"added": sum(counts.values()), "counts": counts, "remaining": len(missing)}))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--base", type=Path, required=True)
    sources = parser.add_mutually_exclusive_group(required=True)
    sources.add_argument("--osm", type=Path)
    sources.add_argument("--anncsu-zip", type=Path)
    sources.add_argument("--official-points", "--geocoded-points", type=Path)
    parser.add_argument("--reference-date", type=date.fromisoformat, required=True)
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    build(
        args.base, args.osm or args.anncsu_zip or args.official_points,
        args.output, args.reference_date.isoformat(),
        use_anncsu=bool(args.anncsu_zip), use_official=bool(args.official_points),
    )


if __name__ == "__main__":
    main()
