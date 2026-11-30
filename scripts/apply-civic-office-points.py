"""Apply checked civic locations to offices in an existing municipal map bundle."""

import argparse
from collections import Counter, defaultdict
from datetime import date
import hashlib
import json
from pathlib import Path
import shutil
import tempfile
from urllib.parse import urlsplit

from shapely.geometry import Point, shape


PRECISIONS = {None, "building", "interpolated", "street"}


def add_location(data, office, record, sources):
    point = Point(record["longitude"], record["latitude"])
    precision = record.get("locationPrecision")
    if not (6 <= point.x <= 19 and 35 <= point.y <= 48) or precision not in PRECISIONS:
        raise ValueError(f"Invalid location for {office['id']}")
    # The simplified ISTAT outline can omit buildings immediately along the boundary.
    if not shape(data["boundary"]).buffer(0.002).covers(point):
        raise ValueError(f"Location outside {data['istatCode']} for {office['id']}")
    source_id = record["locationSourceId"]
    if source_id == office["sourceId"]:
        raise ValueError(f"Location needs its own source for {office['id']}")
    if not any(source["id"] == source_id and source["kind"] == "offices" for source in data["sources"]):
        source = sources[source_id]
        if urlsplit(source["url"]).scheme != "https":
            raise ValueError(f"Invalid source URL for {office['id']}")
        data["sources"].append({"id": source_id, "kind": "offices", **source})
    office.update(longitude=point.x, latitude=point.y, locationSourceId=source_id)
    if precision:
        office["locationPrecision"] = precision


def build(base, points_file, output, report_key):
    if output.exists():
        raise ValueError(f"Output already exists: {output}")
    raw_points = points_file.read_bytes()
    payload = json.loads(raw_points)
    records = defaultdict(dict)
    for row in payload["points"]:
        by_office = records[row["municipalityCode"]]
        office_id = row["officeId"]
        if office_id in by_office:
            raise ValueError(f"Duplicate location for {office_id}")
        by_office[office_id] = row

    output.parent.mkdir(parents=True, exist_ok=True)
    staging = Path(tempfile.mkdtemp(prefix=".csi-civic-offices-", dir=output.parent))
    counts = Counter()
    try:
        report = json.loads((base / "_coverage.json").read_bytes())
        for file in base.glob("[0-9]*.json"):
            expected = records.pop(file.stem, None)
            if not expected:
                shutil.copyfile(file, staging / file.name)
                continue
            data = json.loads(file.read_bytes())
            for office in data["offices"]:
                record = expected.pop(office["id"], None)
                if record is None:
                    continue
                if office["address"] != record["address"]:
                    raise ValueError(f"Address changed for {office['id']}")
                official_url = record.get("institutionalUrl")
                if official_url:
                    link = urlsplit(official_url)
                    if link.scheme != "https" or not link.hostname:
                        raise ValueError(f"Invalid institutional URL for {office['id']}")
                    office["url"] = official_url
                    if address_note := record.get("addressNote"):
                        office["addressNote"] = address_note
                    if record.get("declaredAddress") and office["address"] != record["declaredAddress"]:
                        if "longitude" in office:
                            raise ValueError(f"Review the existing location before changing {office['id']}")
                        office["address"] = record["declaredAddress"]
                        counts["addressesUpdated"] += 1
                    counts["addressesReviewed"] += 1
                if "longitude" not in record:
                    if not official_url:
                        raise ValueError(f"Missing location for {office['id']}")
                    continue
                if "longitude" in office:
                    counts["alreadyLocated"] += 1
                    continue
                add_location(data, office, record, payload["sources"])
                counts[record.get("locationPrecision", "civic")] += 1
            if expected:
                raise ValueError(f"Unknown offices in {file.stem}: {sorted(expected)}")
            (staging / file.name).write_text(
                json.dumps(data, ensure_ascii=False, separators=(",", ":")) + "\n",
                encoding="utf-8",
            )
        if records:
            raise ValueError(f"Unknown municipalities: {sorted(records)}")
        report[report_key] = {
            "counts": dict(counts),
            "input": {"name": points_file.name, "sha256": hashlib.sha256(raw_points).hexdigest()},
        }
        (staging / "_coverage.json").write_text(
            json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8",
        )
        staging.rename(output)
    except BaseException:
        shutil.rmtree(staging)
        raise
    print(json.dumps(counts, ensure_ascii=False))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--base", type=Path, required=True)
    parser.add_argument("--points", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--official-review", action="store_true")
    args = parser.parse_args()
    report_key = "municipalOfficeAddressReview" if args.official_review else "civicOfficePoints"
    build(args.base, args.points, args.output, report_key)
