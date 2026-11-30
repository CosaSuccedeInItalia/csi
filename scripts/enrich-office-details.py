"""Add public IPA contacts and confirmed municipal office details to a map bundle."""

import argparse
from collections import Counter, defaultdict
import csv
import hashlib
import json
from pathlib import Path
import re
import shutil
import tempfile
from urllib.parse import urlsplit


IPA_ENTI = "https://indicepa.gov.it/ipa-dati/dataset/enti"
IPA_UO = "https://indicepa.gov.it/ipa-dati/dataset/unita-organizzative"
FUNCTIONAL_MAIL = re.compile(
    r"(?:pec|comune|protocollo|urp|anagrafe|anagrafico|demografia|demografici|"
    r"servizi[._-]?demografici|statocivile|elettorale|segreteria|info|municipio)"
    r"(?:[._-](?![._-])[a-z0-9][a-z0-9._-]*)?@(?:[a-z0-9-]+\.)+[a-z]{2,}",
    re.I,
)
PUBLIC_EMAIL = re.compile(r"[a-z0-9][a-z0-9._+-]*@(?:[a-z0-9-]+\.)+[a-z]{2,}", re.I)


def website(value):
    raw = value.strip()
    if not raw or re.search(r"[\s\\]", raw):
        return None
    if "://" not in raw:
        raw = "https://" + raw
    try:
        parsed = urlsplit(raw)
        host = parsed.hostname
        if (
            parsed.scheme == "https"
            and host
            and re.fullmatch(r"(?:[a-z0-9-]+\.)+[a-z]{2,}", host, re.I)
            and not parsed.username
            and not parsed.password
        ):
            return raw
    except ValueError:
        pass
    return None


def contact(kind, label, value, source):
    return {"type": kind, "label": label, "value": value, "sourceUrl": source}


def official_mail(row, limit, source, suffix, *, legal_entity=False):
    for number in range(1, limit + 1):
        address = row[f"Mail{number}"].strip()
        certified = row[f"Tipo_Mail{number}"].strip().casefold() == "pec"
        # PEC on the Enti register is the legal entity's digital domicile.
        pattern = PUBLIC_EMAIL if certified and legal_entity else FUNCTIONAL_MAIL
        if pattern.fullmatch(address):
            kind, label = ("pec", "PEC") if certified else ("email", "Email")
            yield contact(kind, f"{label} {suffix}", address, source)


def phone(row):
    value = row["Telefono"].strip()
    if re.fullmatch(r"[+0-9 .()/\-]+", value):
        digits = re.sub(r"[^0-9+]", "", value)
        national = digits.removeprefix("+39")
        if re.fullmatch(r"0[1-9][0-9]{5,10}", national):
            return contact("phone", "Telefono ufficio IPA", value, IPA_UO)
    return None


def csv_rows(path):
    with path.open(encoding="utf-8-sig", newline="") as stream:
        yield from csv.DictReader(stream)


def normalize_code(row):
    return row["Codice_comune_ISTAT"].strip().zfill(6)


def merge_contacts(details, additions, official):
    contacts = details.get("contacts", [])
    seen = set()
    merged = []
    for entry in [*official, *contacts, *additions]:
        key = entry["value"].casefold()
        if entry["type"] == "phone":
            key = re.sub(r"\D", "", key).removeprefix("39")
        if key not in seen:
            merged.append(entry)
            seen.add(key)
    if merged:
        details["contacts"] = merged


def update_office(office, code, entity, units, reviewed, offices):
    details = office.get("details", {})
    additions = []
    unit = units.get(office["id"].removeprefix("ipa-uo-")) if office["id"].startswith("ipa-uo-") else None
    municipal_site = website(entity["Sito_istituzionale"]) if entity else None
    has_official_page = office.get("url") or reviewed
    if unit and normalize_code(unit) == code:
        number = phone(unit)
        if number:
            additions.append(number)
        additions.extend(official_mail(unit, 3, IPA_UO, "ufficio IPA"))
        url = website(unit["Url"])
        if url and not has_official_page and url.rstrip("/") != (municipal_site or "").rstrip("/"):
            additions.append(contact("website", "Pagina indicata per l’ufficio in IPA", url, IPA_UO))
    if entity:
        if municipal_site and not has_official_page and not any(entry["type"] == "website" for entry in additions):
            additions.append(contact("website", "Sito del Comune", municipal_site, IPA_ENTI))
        if office["category"] == "sede-comunale":
            additions.extend(official_mail(entity, 5, IPA_ENTI, "del Comune (IPA)", legal_entity=True))
    official = []
    if reviewed:
        if office["address"] != reviewed["address"]:
            raise ValueError(f"Address changed for office {office['id']} in {code}")
        source = reviewed["url"]
        if not website(source):
            raise ValueError(f"Invalid official URL for office {office['id']} in {code}")
        office["url"] = source
        if site_id := reviewed.get("sameLocationAs"):
            site = offices[site_id]
            if site_id == office["id"] or not site.get("locationSourceId"):
                raise ValueError(f"Missing replacement point for office {office['id']} in {code}")
            office["address"] = reviewed["declaredAddress"]
            for field in ("longitude", "latitude", "locationSourceId", "locationPrecision"):
                office.pop(field, None)
                if field in site:
                    office[field] = site[field]
        editorial = reviewed["details"]
        details.update({key: value for key, value in editorial.items() if key != "contacts"})
        official = editorial.get("contacts", [])
    merge_contacts(details, additions, official)
    if details:
        office["details"] = details


def build(args):
    if args.output.exists():
        raise ValueError(f"Output already exists: {args.output}")
    entities = defaultdict(list)
    for row in csv_rows(args.ipa_enti):
        if row["Codice_IPA"].startswith("c_"):
            entities[normalize_code(row)].append(row)
    units = {
        row["Codice_uni_uo"]: row for row in csv_rows(args.ipa_uo) if row["Codice_IPA"].startswith("c_")
    }
    reviews = {}
    for review in json.loads(args.review.read_bytes()):
        key = review["municipalityCode"], review["officeId"]
        if key in reviews:
            raise ValueError(f"Duplicate office review: {key}")
        reviews[key] = review

    args.output.parent.mkdir(parents=True, exist_ok=True)
    staging = Path(tempfile.mkdtemp(prefix=".csi-office-details-", dir=args.output.parent))
    counts = Counter()
    try:
        for file in args.base.glob("[0-9]*.json"):
            data = json.loads(file.read_bytes())
            code = data["istatCode"]
            matches = entities[code]
            entity = matches[0] if len(matches) == 1 else None
            municipality_has_details = False
            offices = {office["id"]: office for office in data["offices"]}
            for office in data["offices"]:
                review = reviews.pop((code, office["id"]), None)
                # A closed or transferred office remains in the historical card.
                if "longitude" in office or review:
                    matching_entity = next(
                        (row for row in matches if f"ipa-{row['Codice_IPA']}" == office["id"]), entity
                    )
                    update_office(office, code, matching_entity, units, review, offices)
                details = office.get("details", {})
                municipality_has_details |= bool(details)
                counts["offices"] += 1
                counts["withContacts"] += bool(details.get("contacts"))
                counts["withHours"] += bool(details.get("openingHours"))
                counts["withPhone"] += any(entry["type"] == "phone" for entry in details.get("contacts", []))
                counts["withOfficialReview"] += review is not None
            counts["municipalitiesWithDetails"] += municipality_has_details
            (staging / file.name).write_text(
                json.dumps(data, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf8"
            )
        if reviews:
            raise ValueError(f"Unknown offices: {sorted(reviews)}")
        report = json.loads((args.base / "_coverage.json").read_bytes())
        report["officeDetails"] = {
            "counts": counts,
            "inputs": {
                path.name: hashlib.sha256(path.read_bytes()).hexdigest()
                for path in (args.ipa_enti, args.ipa_uo, args.review)
            },
        }
        (staging / "_coverage.json").write_text(
            json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf8"
        )
        staging.rename(args.output)
    except BaseException:
        shutil.rmtree(staging)
        raise
    print(json.dumps(counts))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    for flag in ("base", "ipa-enti", "ipa-uo", "review", "output"):
        parser.add_argument(f"--{flag}", type=Path, required=True)
    build(parser.parse_args())
