"""Resolve unlocated municipal offices against an offline OpenStreetMap extract."""

import argparse
from collections import Counter, defaultdict
from datetime import date
import csv
import gzip
import hashlib
import json
from math import cos, hypot, radians
from pathlib import Path
import re
import shutil
import tempfile

from shapely.geometry import Point, Polygon, shape
from shapely.prepared import prep

from municipal_address import address_key, office_address_key, office_lookup_key, street_key


OSM_SOURCE = {
    "id": "openstreetmap-addresses",
    "kind": "offices",
    "name": "OpenStreetMap – coordinate degli indirizzi",
    "url": "https://www.openstreetmap.org/",
    "license": "ODbL 1.0 © OpenStreetMap contributors",
    "licenseUrl": "https://www.openstreetmap.org/copyright",
    "referenceDate": None,
}

OSM_ARCHIVE_SOURCE = {
    **OSM_SOURCE,
    "id": "openstreetmap-address-archive",
    "name": "OpenStreetMap – archivio dei civici OpenStreetData",
    "url": "https://openstreetdata.org/#addresses",
}


TOWN_HALL_SOURCE = {
    **OSM_SOURCE,
    "id": "openstreetmap-townhall",
    "name": "OpenStreetMap – edificio del municipio",
}
TOWN_HALL_NAME = re.compile(
    r"^(?:municipio|comune|palazzo comunale|palazzo municipale) "
    r"(?:(?:di|del|della|delle|dello|dei|degli|d) )?"
)
GENERIC_TOWN_HALL_NAMES = {
    "", "municipio", "comune", "palazzo comunale", "palazzo municipale", "sede comunale"
}


def osm_address_keys(tags):
    number = tags.get("addr:housenumber")
    street = tags.get("addr:street")
    if street:
        keys = [address_key(street, number)] if number else []
        if tags.get("amenity") == "townhall":
            keys.append((street_key(street), None))
        return keys
    place = tags.get("addr:place")
    if not place or not number:
        return ()
    return tuple(
        address_key(prefix + place, number) for prefix in ("", "localita ", "frazione ")
    )


def add_candidate(keys, point, priority, object_id, targets, boundaries, matches):
    codes = {code for key in keys for code in targets.get(key, ())}
    containing = [code for code in codes if boundaries[code].covers(point)]
    if len(containing) != 1:
        return
    code = containing[0]
    for key in keys:
        if code in targets.get(key, ()):
            matches[code, key].append((priority, object_id, point.x, point.y))


def town_name(value):
    return TOWN_HALL_NAME.sub("", street_key(value))


def town_hall_keys(tags, town_halls_by_name):
    if tags.get("amenity") != "townhall" or tags.get("disused") == "yes":
        return ()
    name = tags.get("official_name") or tags.get("name") or ""
    if street_key(name) in GENERIC_TOWN_HALL_NAMES:
        identity = street_key(tags.get("addr:city") or "")
    else:
        identity = town_name(name)
    return town_halls_by_name.get(identity, ())


def add_town_hall(codes, tags, point, priority, object_id, town_halls, boundaries, matches):
    street = tags.get("addr:street")
    house_number = tags.get("addr:housenumber")
    containing = [code for code in codes if boundaries[code].covers(point)]
    if len(containing) != 1:
        return
    code = containing[0]
    expected_street, expected_number = town_halls[code]
    if street and street_key(street) != expected_street:
        return
    if expected_number and house_number:
        mapped_key = address_key(expected_street, house_number)
        if not mapped_key or mapped_key[1] != expected_number:
            return
    matches[code].append((priority, object_id, point.x, point.y))


def find_osm_candidates(osm_file, targets, boundaries, town_halls, town_halls_by_name):
    import osmium

    matches = defaultdict(list)
    town_hall_matches = defaultdict(list)
    way_addresses = []
    required_nodes = osmium.IdTracker()
    way_stream = osmium.FileProcessor(osm_file, osmium.osm.WAY).with_filter(
        osmium.filter.KeyFilter("addr:housenumber", "amenity")
    )
    for way in way_stream:
        if not way.is_closed():
            continue
        if not way.tags.get("building") and way.tags.get("amenity") != "townhall":
            continue
        keys = tuple(key for key in osm_address_keys(way.tags) if key in targets)
        codes = town_hall_keys(way.tags, town_halls_by_name)
        if not keys and not codes:
            continue
        refs = tuple(node.ref for node in way.nodes)
        if len(refs) >= 4:
            tags = dict(way.tags) if codes else {}
            way_addresses.append((way.id, keys, refs, codes, tags))
            for ref in refs:
                required_nodes.add_node(ref)

    if way_addresses:
        locator = osmium.FileProcessor(osm_file, osmium.osm.NODE).with_filter(
            required_nodes.id_filter()
        )
        locations = {
            node.id: (node.location.lon, node.location.lat)
            for node in locator
            if node.location.valid()
        }
        for way_id, keys, refs, codes, tags in way_addresses:
            if not all(ref in locations for ref in refs):
                continue
            polygon = Polygon([locations[ref] for ref in refs])
            if polygon.is_valid and not polygon.is_empty:
                point = polygon.representative_point()
                if keys:
                    add_candidate(keys, point, 2, way_id, targets, boundaries, matches)
                if codes:
                    add_town_hall(
                        codes, tags, point, 2, way_id, town_halls, boundaries, town_hall_matches
                    )

    node_stream = osmium.FileProcessor(osm_file, osmium.osm.NODE).with_filter(
        osmium.filter.KeyFilter("addr:housenumber", "amenity")
    )
    for node in node_stream:
        keys = tuple(key for key in osm_address_keys(node.tags) if key in targets)
        codes = town_hall_keys(node.tags, town_halls_by_name)
        if (not keys and not codes) or not node.location.valid():
            continue
        point = Point(node.location.lon, node.location.lat)
        priority = 0 if node.tags.get("entrance") not in (None, "no") else 1
        if keys:
            add_candidate(keys, point, priority, node.id, targets, boundaries, matches)
        if codes:
            add_town_hall(
                codes, node.tags, point, priority, node.id, town_halls, boundaries, town_hall_matches
            )
    return matches, town_hall_matches


def find_address_table_candidates(osm_file, targets, boundaries):
    matches = defaultdict(list)
    with gzip.open(osm_file, "rt", encoding="utf-8", newline="") as stream:
        reader = csv.DictReader(stream, delimiter="\t")
        if not {"street", "house_number", "x", "y", "country"}.issubset(
            reader.fieldnames or ()
        ):
            raise ValueError("Expected an OpenStreetData houses table")
        for row in reader:
            if row["country"] != "IT" or not row["street"] or not row["house_number"]:
                continue
            key = address_key(row["street"], row["house_number"])
            if key not in targets:
                continue
            try:
                lon, lat = float(row["x"]), float(row["y"])
            except (TypeError, ValueError):
                continue
            if 6 <= lon <= 19 and 35 <= lat <= 48:
                add_candidate(
                    (key,), Point(lon, lat), 1, 0, targets, boundaries, matches
                )
    return matches


def select_point(candidates):
    if not candidates:
        return None
    _, _, lon, lat = min(candidates)
    # Small offsets can reflect entrances and a footprint at the same civic number.
    meters_per_lon = 111_320 * cos(radians(lat))
    if any(
        hypot((x - lon) * meters_per_lon, (y - lat) * 111_320) > 35
        for _, _, x, y in candidates
    ):
        return None
    return round(lon, 7), round(lat, 7)


def source_input(path, reference_date):
    with path.open("rb") as stream:
        checksum = hashlib.file_digest(stream, "sha256").hexdigest()
    return {"name": path.name, "sha256": checksum, "referenceDate": reference_date}


def build_bundle(base, osm_file, output, reference_date, archive, archive_date):
    if output.exists():
        raise ValueError(f"Output already exists: {output}")
    files = sorted(base.glob("[0-9][0-9][0-9][0-9][0-9][0-9].json"))
    if not files:
        raise ValueError(f"No municipal files in {base}")
    report = json.loads((base / "_coverage.json").read_text(encoding="utf-8"))
    if "osmGeocoding" in report:
        raise ValueError("Use the bundle produced before geocoding with OpenStreetMap")
    targets = defaultdict(set)
    town_halls = {}
    town_halls_by_name = defaultdict(set)
    boundaries = {}
    for file in files:
        data = json.loads(file.read_text(encoding="utf-8"))
        code = data["istatCode"]
        if code != file.stem:
            raise ValueError(f"Municipality differs from file name: {file.name}")
        for office in data["offices"]:
            if "longitude" in office:
                continue
            key = office_lookup_key(office, code)
            if not key:
                continue
            targets[key].add(code)
            if code not in boundaries:
                boundaries[code] = prep(shape(data["boundary"]))
            name = town_name(office["name"])
            if office["category"] == "sede-comunale" and name not in GENERIC_TOWN_HALL_NAMES:
                town_halls[code] = key
                town_halls_by_name[name].add(code)

    print(f"Searching {sum(map(len, targets.values()))} municipal addresses in {osm_file.name}", flush=True)
    town_hall_matches = {}
    if osm_file.name.endswith(".tsv.gz"):
        matches = find_address_table_candidates(osm_file, targets, boundaries)
    else:
        matches, town_hall_matches = find_osm_candidates(
            osm_file, targets, boundaries, town_halls, town_halls_by_name
        )
    archive_matches = {}
    if archive:
        archive_matches = find_address_table_candidates(archive, targets, boundaries)
    output.parent.mkdir(parents=True, exist_ok=True)
    staging = Path(tempfile.mkdtemp(prefix=".csi-osm-addresses-", dir=output.parent))
    counts = Counter()
    new_municipalities = set()
    sources = {
        OSM_SOURCE["id"]: {**OSM_SOURCE, "referenceDate": reference_date},
        OSM_ARCHIVE_SOURCE["id"]: {**OSM_ARCHIVE_SOURCE, "referenceDate": archive_date},
    }
    try:
        for file in files:
            data = json.loads(file.read_text(encoding="utf-8"))
            code = data["istatCode"]
            had_point = any("longitude" in office for office in data["offices"])
            counts["municipalitiesWithPointsBefore"] += had_point
            used_sources = set()
            for office in data["offices"]:
                if "longitude" in office:
                    continue
                key = office_lookup_key(office, code)
                candidates = matches.get((code, key), ())
                source_id = OSM_SOURCE["id"]
                if not candidates and (code, key) in archive_matches:
                    candidates = archive_matches[code, key]
                    source_id = OSM_ARCHIVE_SOURCE["id"]
                if not candidates and office["category"] == "sede-comunale":
                    candidates = town_hall_matches.get(code, ())
                    if candidates:
                        source_id = TOWN_HALL_SOURCE["id"]
                point = select_point(candidates)
                if point:
                    office["longitude"], office["latitude"] = point
                    office["locationSourceId"] = source_id
                    used_sources.add(source_id)
                    counts["officesGeocoded"] += 1
                    if key and key[1] is None and source_id == OSM_SOURCE["id"]:
                        counts["townHallsMatchedByStreet"] += 1
                    if source_id == OSM_ARCHIVE_SOURCE["id"]:
                        counts["officesGeocodedFromArchive"] += 1
                    if source_id == TOWN_HALL_SOURCE["id"]:
                        priority, object_id, _, _ = min(candidates)
                        object_type = "way" if priority == 2 else "node"
                        sources[source_id] = {
                            **TOWN_HALL_SOURCE,
                            "url": f"https://www.openstreetmap.org/{object_type}/{object_id}",
                            "referenceDate": reference_date,
                        }
                        counts["townHallBuildingsMatched"] += 1
                else:
                    counts["officesStillWithoutPoints"] += 1
                    if candidates:
                        reason = "ambiguous"
                    elif office_address_key(office["address"]):
                        reason = "unmatched"
                    else:
                        reason = "withoutMatchedCivic"
                    counts[reason] += 1
            counts["municipalitiesWithPointsAfter"] += had_point or bool(used_sources)
            if used_sources:
                if not had_point:
                    new_municipalities.add(code)
                data["sources"].extend(sources[source_id] for source_id in sorted(used_sources))
                (staging / file.name).write_text(
                    json.dumps(data, ensure_ascii=False, separators=(",", ":")) + "\n",
                    encoding="utf-8",
                )
            else:
                shutil.copyfile(file, staging / file.name)

        report["osmGeocoding"] = {
            "counts": dict(counts),
            "newMunicipalities": sorted(new_municipalities),
            "input": source_input(osm_file, reference_date),
            "license": OSM_SOURCE["licenseUrl"],
        }
        if archive:
            report["osmGeocoding"]["archiveInput"] = source_input(archive, archive_date)
        (staging / "_coverage.json").write_text(
            json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8",
        )
        staging.rename(output)
    except BaseException:
        shutil.rmtree(staging)
        raise
    print(json.dumps(counts, ensure_ascii=False))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--base", type=Path, required=True, help="Enriched bundle before OSM")
    parser.add_argument("--osm", type=Path, required=True, help="Offline OSM extract (.osm.pbf or OpenStreetData houses .tsv.gz)")
    parser.add_argument("--output", type=Path, required=True, help="New output directory")
    parser.add_argument(
        "--reference-date", type=date.fromisoformat, help="ISO date of the source",
    )
    parser.add_argument("--archive", type=Path, help="Supplemental OpenStreetData houses .tsv.gz")
    parser.add_argument("--archive-date", type=date.fromisoformat, help="ISO date of the archive")
    args = parser.parse_args()
    if bool(args.archive) != bool(args.archive_date):
        parser.error("--archive and --archive-date must be supplied together")
    if args.archive and (
        not args.archive.name.endswith(".tsv.gz") or args.osm.name.endswith(".tsv.gz")
    ):
        parser.error("--archive requires a primary PBF and a supplemental .tsv.gz")
    reference_date = args.reference_date.isoformat() if args.reference_date else None
    archive_date = args.archive_date.isoformat() if args.archive_date else None
    build_bundle(args.base, args.osm, args.output, reference_date, args.archive, archive_date)


if __name__ == "__main__":
    main()
