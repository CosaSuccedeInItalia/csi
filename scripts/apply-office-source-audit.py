"""Replace or document unverified office coordinate sources in a municipal map bundle."""

import argparse
from collections import Counter, defaultdict
import hashlib
import json
from pathlib import Path
import shutil
import tempfile
from urllib.parse import urlsplit

from shapely.geometry import Point, shape


UNVERIFIED = "Da verificare"
PRECISIONS = {None, "building", "interpolated", "locality", "street"}


def validate_https(value):
    link = urlsplit(value)
    if link.scheme != "https" or not link.hostname:
        raise ValueError(f"Expected an HTTPS source URL: {value}")


def validate_source(source):
    if source["kind"] != "offices" or not source["license"] or source["license"] == UNVERIFIED:
        raise ValueError(f"Unverified source {source['id']}")
    for field in ("url", "licenseUrl"):
        validate_https(source[field])


def update_office(data, office, review, counts):
    source = review["source"]
    validate_source(source)
    if review["previousSourceId"] != office["locationSourceId"] or review["address"] != office["address"]:
        raise ValueError(f"The location or address changed for {office['id']}")
    old = (office["longitude"], office["latitude"])
    new = (review["longitude"], review["latitude"])
    point = Point(new)
    if not (6 <= point.x <= 19 and 35 <= point.y <= 48):
        raise ValueError(f"Invalid coordinate for {office['id']}")
    if old != new:
        if not shape(data["boundary"]).buffer(0.002).covers(point):
            raise ValueError(f"Replacement location outside {data['istatCode']}")
        counts["relocated"] += 1
    precision = review.get("locationPrecision")
    if precision not in PRECISIONS:
        raise ValueError(f"Invalid precision for {office['id']}")
    if precision != office.get("locationPrecision"):
        counts["precisionUpdated"] += 1
    office.update(longitude=point.x, latitude=point.y, locationSourceId=source["id"])
    if precision:
        office["locationPrecision"] = precision
    else:
        office.pop("locationPrecision", None)
    if "institutionalUrl" in review:
        validate_https(review["institutionalUrl"])
        office["url"] = review["institutionalUrl"]
    if "declaredAddress" in review:
        if not review["declaredAddress"].strip() or "institutionalUrl" not in review:
            raise ValueError(f"Missing official evidence for address change: {office['id']}")
        office["address"] = review["declaredAddress"]
        counts["addressesUpdated"] += 1
    if "addressNote" in review:
        office["addressNote"] = review["addressNote"]
    counts["locationsReviewed"] += 1


def build(base, review_file, output):
    if output.exists():
        raise ValueError(f"Output already exists: {output}")
    raw = review_file.read_bytes()
    reviews = defaultdict(dict)
    for record in json.loads(raw):
        by_office = reviews[record["municipalityCode"]]
        if record["officeId"] in by_office:
            raise ValueError(f"Duplicate review for {record['officeId']}")
        by_office[record["officeId"]] = record

    output.parent.mkdir(parents=True, exist_ok=True)
    staging = Path(tempfile.mkdtemp(prefix=".csi-office-source-audit-", dir=output.parent))
    counts = Counter()
    reviewed_sources = set()
    try:
        for file in base.glob("[0-9]*.json"):
            data = json.loads(file.read_bytes())
            expected = reviews.pop(file.stem, {})
            sources = {source["id"]: source for source in data["sources"]}
            pending = {
                office["id"]
                for office in data["offices"]
                if sources.get(office.get("locationSourceId"), {}).get("license") == UNVERIFIED
            }
            source_checks = {key for key, record in expected.items() if not record.get("additionalCorrection")}
            if source_checks != pending:
                raise ValueError(f"Reviews differ from unverified locations in {file.stem}")
            if not expected:
                shutil.copyfile(file, staging / file.name)
                continue
            for office in data["offices"]:
                if (review := expected.get(office["id"])) is None:
                    continue
                if office["id"] in pending:
                    reviewed_sources.add(sources[office["locationSourceId"]]["url"])
                else:
                    counts["additionalCorrections"] += 1
                update_office(data, office, review, counts)
                source = review["source"]
                if source["id"] in sources and sources[source["id"]] != source:
                    raise ValueError(f"Conflicting source metadata for {source['id']}")
                sources[source["id"]] = source
            missing_offices = set(expected) - {office["id"] for office in data["offices"]}
            if missing_offices:
                raise ValueError(f"Unknown offices in {file.stem}: {sorted(missing_offices)}")
            used = {office.get("locationSourceId") for office in data["offices"]}
            used.update(office["sourceId"] for office in data["offices"])
            data["sources"] = [
                source for source in sources.values()
                if source["license"] != UNVERIFIED or source["id"] in used
            ]
            (staging / file.name).write_text(
                json.dumps(data, ensure_ascii=False, separators=(",", ":")) + "\n",
                encoding="utf-8",
            )
        if reviews:
            raise ValueError(f"Unknown municipalities: {sorted(reviews)}")
        report = json.loads((base / "_coverage.json").read_bytes())
        report["officeLocationSourceAudit"] = {
            "counts": {**counts, "sourcesReviewed": len(reviewed_sources)},
            "input": {"name": review_file.name, "sha256": hashlib.sha256(raw).hexdigest()},
        }
        (staging / "_coverage.json").write_text(
            json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8",
        )
        staging.rename(output)
    except BaseException:
        shutil.rmtree(staging)
        raise
    print(json.dumps(report["officeLocationSourceAudit"]["counts"]))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--base", type=Path, required=True)
    parser.add_argument("--review", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    build(args.base, args.review, args.output)
