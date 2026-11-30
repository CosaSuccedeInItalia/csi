"""Apply opening hours only when a current official page identifies the office and address."""

import argparse
from collections import Counter
from datetime import date
import hashlib
import json
from pathlib import Path
import re
import shutil
import tempfile
import unicodedata
from urllib.parse import urlsplit

from lxml import etree, html

from municipal_address import municipal_civic_key, street_key


DAYS = (
    (r"lun(?:edi)?", "Lun"), (r"mar(?:t(?:edi)?)?", "Mar"), (r"mer(?:c(?:oledi)?)?", "Mer"),
    (r"gio(?:v(?:edi)?)?", "Gio"), (r"ven(?:erdi)?", "Ven"), (r"sab(?:ato)?", "Sab"),
    (r"dom(?:enica)?", "Dom"),
)
DAY = re.compile(r"\b(?:" + "|".join(pattern for pattern, _ in DAYS) + r")\b")
TIME = re.compile(r"(?<![\d/:.,])([01]?\d|2[0-3])[:.,]([0-5]\d)(?![\d/:.,])")
RANGE = re.compile(TIME.pattern + r"\s*(?:[-–—/]|alle(?: ore)?|a)\s*" + TIME.pattern, re.I)
SCOPE = re.compile(r"\b(?:orari[oa]?|apertura al pubblico|ricevimento)\b")
ADDRESS = re.compile(r"\b(?:sede|sedi|indirizzo|dove si trova|come arrivare)\b|^contatti$")
DEMOGRAPHIC = re.compile(r"\b(?:anagrafe|anagraf[io]c[io]|demografic[io]|stato civile)\b")
URP = re.compile(r"\b(?:u\s*r\s*p|relazioni con il pubblico|sportello del cittadino)\b")
MUNICIPAL = re.compile(r"\b(?:municipio|sede comunale|palazzo comunale|palazzo municipale|casa comunale)\b")
PROTOCOL = re.compile(r"\bprotocollo\b")
BUILDING_SERVICES = (
    (re.compile(r"\b(?:ufficio |servizio )(?:tecnico|tecnica)\b|^tecnico$"), "Ufficio tecnico"),
    (re.compile(r"\b(?:ufficio |servizio )tributi\b|^tributi$"), "Ufficio tributi"),
    (re.compile(r"\b(?:ufficio |servizio )segreteria\b|^segreteria$"), "Segreteria comunale"),
)
OTHER_SERVICE = re.compile(r"\b(?:polizia|biblioteca|tributi|segreteria scolastica|sport|museo|ufficio tecnico|"
                           r"servizi sociali|suap|urbanistica|lavori pubblici|rifiuti|sanitari)\b")
EXCEPTION = re.compile(r"stagional|straordinari|temporane|sospension|festiv|prenot|appuntamento|estate|estiv|invernal")
SINGLE_EVENT = re.compile(r"chiusur[ae] (?:temporane|straordinari)|apertur[ae] straordinari|in occasione|"
                          r"giornata di |in data |da domani|allerta|festa patronale")
MISDECODED_UTF8 = re.compile(r"[\xc2-\xdf][\x80-\xbf]|[\xe0-\xef][\x80-\xbf]{2}|[\xf0-\xf4][\x80-\xbf]{3}")
OFFICE_PATH = re.compile(r"/(?:uffici[oa]?|unita[-_]organizzativ[ae])(?:/|$)", re.I)
BOUNDED = re.compile(r"\b(?:valido|validita|in vigore)(?:\s+dal\s+\d+[./-]\d+[./-]\d{4})?\s+"
                     r"(?:fino al|al)\s*:?\s*(\d{1,2})[./-](\d{1,2})[./-](\d{4})")
FUTURE = re.compile(r"\b(?:valido dal|in vigore dal|dal)\s*:?\s*(\d{1,2})[./-](\d{1,2})[./-](\d{4})")


def normalized(value):
    folded = unicodedata.normalize("NFKD", value.casefold())
    return " ".join("".join(char for char in folded if not unicodedata.combining(char)).split())


def clean(value):
    return " ".join(value.split())


def repair_encoding(value):
    def repaired(match):
        try:
            return match[0].encode("latin1").decode("utf8")
        except UnicodeDecodeError:
            return match[0]

    return MISDECODED_UTF8.sub(repaired, value)


def text(node):
    return clean(" ".join(node.xpath(".//text()[not(ancestor::script)]")))


def standardize_times(line):
    return TIME.sub(lambda match: f"{int(match[1]):02d}:{match[2]}", line)


def schedule_only(value):
    line = clean(value)
    folded = normalized(line)
    if (len(line) > 160 or not DAY.search(folded) or len(TIME.findall(line)) < 2
            or re.search(r"telefon|per email|sportello telefonico", folded)):
        return None
    return standardize_times(line)


def interpretable_schedule(line):
    ranges = list(RANGE.finditer(line))
    for interval in ranges:
        start_hour, start_minute, end_hour, end_minute = map(int, interval.groups())
        if (end_hour, end_minute) <= (start_hour, start_minute):
            return False
    return bool(ranges and len(TIME.findall(line)) == 2 * len(ranges))


def weekday_heading(value):
    folded = normalized(value)
    folded = re.sub(r"\((?:accesso libero|(?:solo )?su appuntamento|previa prenotazione)\)", "", folded)
    if not DAY.search(folded):
        return False
    remaining = DAY.sub("", folded)
    return not re.sub(r"\b(?:da|dal|a|al|e|il)\b|[.'’\s/,+–—-]", "", remaining)


def published_in_period(value, reference):
    for match in BOUNDED.finditer(value):
        day, month, year = map(int, match.groups())
        try:
            if date(year, month, day) < reference:
                return False
        except ValueError:
            return False
    for match in FUTURE.finditer(value):
        day, month, year = map(int, match.groups())
        try:
            if date(year, month, day) > reference:
                return False
        except ValueError:
            return False
    return True


def matching_address(code, declared, lines):
    exact = municipal_civic_key(code, declared)
    street = exact[0] if exact else street_key(re.sub(r"\s*,?\s+s\.?n\.?c\.?$", "", declared, flags=re.I))
    tokens = street.split()
    if len(tokens) < 2 or len(street) < 7:
        return False
    pattern = re.escape(street)
    civic_square = re.fullmatch(r"piazza (?:(?:della|del) )?(liberta|repubblica|municipio)", street)
    if civic_square:
        pattern = r"piazza (?:della |del )?" + civic_square[1]
    if exact:
        number = re.fullmatch(r"(\d+)(.*)", exact[1])
        number, suffix = number.groups()
        pattern += r"\s+(?:n|numero\s+)?\s*0*" + re.escape(number)
        pattern += r"\s*" + re.escape(suffix) if suffix else ""
        if not suffix:
            pattern += r"(?!\s+(?:bis|ter|quater|[a-z])\b)"
    pattern = re.compile(r"(?<![\w])" + pattern + r"(?![\w])")
    return any(len(line) <= 220 and pattern.search(street_key(line)) for line in lines)


def service_for(office, heading):
    if office["category"] == "sede-comunale" and not re.search(r"segreteria scolastica|polizia|biblioteca", heading):
        building_services = [label for pattern, label in BUILDING_SERVICES if pattern.search(heading)]
        if len(building_services) == 1 and not any(pattern.search(heading) for pattern in (DEMOGRAPHIC, URP, PROTOCOL)):
            return building_services[0]
    if OTHER_SERVICE.search(heading):
        return None
    service = (
        "Anagrafe e servizi demografici" if DEMOGRAPHIC.search(heading) else
        "Ufficio relazioni con il pubblico" if URP.search(heading) else
        "Protocollo" if PROTOCOL.search(heading) else
        "Apertura al pubblico" if MUNICIPAL.search(heading) else None
    )
    if office["category"] == "anagrafe":
        return service if DEMOGRAPHIC.search(heading) else None
    if URP.search(normalized(office["name"])):
        return service if URP.search(heading) else None
    return service


def section_blocks(tree):
    blocks = []
    seen = set()
    for node in tree.xpath("//h2|//h3|//h4|//h5|//h6|//strong|//b"):
        label = text(node).rstrip(":")
        folded = normalized(label)
        if (len(label) > 105 or not SCOPE.search(folded) or EXCEPTION.search(folded)
                or re.search(r"\b(?:tel|telefono|telefonate|email)\b|telefonic", folded)):
            continue
        container = node.getparent()
        if node.tag in ("strong", "b") and container.tag == "p":
            container = container.getparent()
        if container is None or container in seen:
            continue
        seen.add(container)
        if len(text(container)) <= 2400 and len(TIME.findall(text(container))) >= 2:
            blocks.append((label, container))
    return blocks


def lines_with_breaks(node):
    pieces = []
    for event, element in etree.iterwalk(node, events=("start", "end")):
        if event == "start":
            if element.tag == "br":
                yield " ".join(pieces)
                pieces = []
            if element.text:
                pieces.append(element.text)
        elif element is not node and element.tail:
            pieces.append(element.tail)
    yield " ".join(pieces)


def hours_in_section(block):
    lines = []
    table_rows = block.xpath(".//tr")
    for row in table_rows:
        cells = row.xpath("./th|./td")
        if cells and weekday_heading(text(cells[0])):
            parts = [text(cell) for cell in cells[1:]]
            slots = [part for part in parts if normalized(part) not in {"", "chiuso", "chiusa", "-", "–"}]
            slots = list(dict.fromkeys(slots))
            lines.append(f"{text(cells[0])} {' / '.join(slots)}")
    for term in block.xpath(".//dt"):
        day = text(term)
        next_element = term.getnext()
        if weekday_heading(day) and next_element is not None and next_element.tag == "dd":
            lines.append(f"{day} {text(next_element)}")
    if not lines:
        for node in block.xpath(".//article|.//p|.//li|.//h4|.//h5|.//h6|.//div[not(.//div or .//p or .//li)]"):
            if node.xpath(".//br") and not node.xpath(".//p|.//li|.//table|.//dl"):
                lines.extend(lines_with_breaks(node))
            elif node.tag == "article" or not node.xpath(".//p|.//li|.//table|.//dl"):
                raw = text(node)
                if "; " in raw and all(schedule_only(part) for part in raw.split("; ")):
                    lines.extend(raw.split("; "))
                else:
                    lines.append(raw)
        if not any(schedule_only(line) for line in lines):
            lines.append(text(block))
    accepted = {}
    for line in lines:
        parts = re.split(r"(?i)\s+(?=(?:luned[iì]|marted[iì]|mercoled[iì]|gioved[iì]|venerd[iì]|sabato|domenica)\s*:)", line)
        for part in parts:
            if schedule := schedule_only(part):
                if not interpretable_schedule(schedule):
                    return []
                accepted[schedule] = None
    # A provider may repeat the same schedule in public-hours and contact cards.
    return list(accepted)


def phone_schedule(tree, schedule):
    for node in tree.xpath("//p|//dt|//h4|//h5|//h6|//div[not(.//div)]|//li"):
        label = normalized(text(node))
        if not re.search(r"^(?:tel\b|telefonic|orari?o? telefonic)|\b(?:telefonicamente|orari telefonici)\b", label):
            continue
        block = node.getparent()
        if block is None:
            continue
        context = normalized(standardize_times(text(block)))
        if len(context) <= 500 and all(normalized(line) in context for line in schedule):
            return True
    return False


def page_heading(tree, page):
    main = tree.xpath("(//main|//*[@role='main']|//*[@id='main-content'])[1]")
    scope = main[0] if main else tree
    titles = scope.xpath(".//h1[not(ancestor::header or ancestor::nav or ancestor::footer)]")
    if titles:
        heading = normalized(text(titles[0]))
        if heading and not heading.startswith(("comune di ", "seguici su")):
            return heading
    if OFFICE_PATH.search(urlsplit(page["url"]).path):
        return normalized(re.split(r"\s+[/–—-]\s+(?=comune|citt[aà]|municipio|uffici|amministrazione)",
                                   repair_encoding(page.get("title", "")), maxsplit=1, flags=re.I)[0])
    return normalized(repair_encoding(next(iter(page["heading"]), "")))


def evaluate_page(code, office, page, reference):
    url = page["url"]
    parsed = urlsplit(url)
    if parsed.scheme != "https" or re.search(r"/(?:event[io]|notizi[ae]|novita)/", parsed.path, re.I):
        return None
    index = normalized(" ".join([page.get("title", ""), *page["heading"]]))
    if not OFFICE_PATH.search(parsed.path) and not any(pattern.search(index) for pattern in (
        DEMOGRAPHIC, URP, MUNICIPAL, PROTOCOL, *(pattern for pattern, _ in BUILDING_SERVICES),
    )):
        return None
    try:
        tree = html.fromstring(repair_encoding(page["html"]))
    except (ValueError, html.etree.ParserError):
        return None
    for node in tree.xpath("//footer|//aside|//*[@role='contentinfo']"):
        if node.getparent() is not None:
            node.drop_tree()
    heading = page_heading(tree, page)
    service = service_for(office, heading)
    if not heading or len(heading) > 220 or SINGLE_EVENT.search(heading) or not service:
        return None
    locations = []
    for node in tree.xpath("//h2|//h3|//h4|//h5"):
        if ADDRESS.search(normalized(text(node))):
            container = node.getparent()
            location_text = text(container)
            if len(location_text) <= 950:
                locations.append(location_text)
                locations.extend(text(item) for item in container.xpath(".//p|.//address|.//dd|.//a"))
    for node in tree.xpath("//*[@itemprop='streetAddress']|//*[@data-element='address']"):
        locations.append(text(node))
    for node in tree.xpath("//address|//p[starts-with(normalize-space(.), 'Indirizzo:')]"):
        locations.append(text(node))
    if not matching_address(code, office["address"], locations):
        return None
    if re.search(r"\b(?:piu sedi|altre sedi|sedi distaccate|sedi decentrate|diverse sedi)\b", heading):
        return None
    families = {}
    for label, block in section_blocks(tree):
        context = normalized(text(block))
        if not published_in_period(context, reference):
            continue
        if EXCEPTION.search(context) and not re.search(r"\bprenotazione\b|su appuntamento", context):
            continue
        if re.search(r"straordinari|temporane|stagional|eccezione|\bfino al\s+\d|\bdal\s+\d{1,2}\s+al\s+\d", context):
            continue
        if any(OTHER_SERVICE.search(normalized(text(node))) for node in block.xpath(".//h3|.//h4|.//h5|.//strong")):
            continue
        headings = [normalized(text(node)) for node in block.xpath(".//h3|.//h4|.//h5|.//h6")]
        if sum(not (DAY.search(title) and TIME.search(title)) for title in headings) > 1:
            continue
        schedule = hours_in_section(block)
        if not schedule or len(schedule) > 10:
            continue
        if normalized(label) in {"orari", "orario"} and phone_schedule(tree, schedule):
            continue
        if any(re.search(TIME.pattern + r"[\s/]*\([A-ZÀ-Ú]", line) for line in schedule):
            # Parentheses after a time may name a different location for just that slot.
            continue
        if re.search(r"\b(?:telefono|telefonico|telefonate|email)\b", normalized(label)):
            continue
        if any(re.search(r"\b(?:telefonico|telefonico e|telefonate)\b", normalized(text(node)))
               for node in block.xpath(".//h3|.//h4|.//h5|.//caption")):
            continue
        if ("su appuntamento" in context and not all("appuntamento" in normalized(line) for line in schedule)
                and not re.search(r"riceve (?:solo |esclusivamente )?su appuntamento", context)):
            continue
        days_seen = set()
        for line in schedule:
            days = set(DAY.findall(normalized(line)))
            if days_seen & days:
                break
            days_seen.update(days)
        else:
            group = {"label": service, "schedule": schedule, "sourceUrl": url}
            if re.search(r"\briceve (?:solo |esclusivamente )?su appuntamento\b", context) or all(
                re.search(r"\b(?:appuntamento|prenotazione)\b", normalized(line)) for line in schedule
            ):
                group["appointmentRequired"] = True
            key = tuple(schedule)
            families.setdefault(key, group)
    if len(families) != 1:
        return None
    (group,) = families.values()
    return group


def results(survey_file, reference):
    with survey_file.open(encoding="utf-8") as stream:
        for line in stream:
            if not line.endswith("\n"):
                break
            case = json.loads(line)
            code = case["municipalityCode"]
            for office in case["offices"]:
                found = {}
                for page in case["pages"]:
                    match = evaluate_page(code, office, page, reference)
                    if match:
                        key = schedule_key(match)
                        found.setdefault(match["label"], {}).setdefault(key, match)
                groups = [next(iter(family.values())) for family in found.values() if len(family) == 1]
                if groups:
                    outcome = {"status": "verified", "groups": groups}
                else:
                    why = (
                        "conflicting_schedules" if found else
                        "no_official_url" if not case["sites"] else
                        "no_confirmed_schedule" if 200 in case["attempts"].values() else
                        "official_site_unavailable"
                    )
                    outcome = {"status": why}
                yield code, office["id"], office["address"], outcome


def schedule_key(group):
    lines = (re.sub(r"\s*[-–—]\s*", "–", normalized(line)) for line in group["schedule"])
    return tuple(sorted(lines)), group.get("appointmentRequired", False)


def merge_verified(first, second):
    groups = {row["label"]: row for row in first["groups"]}
    for row in second["groups"]:
        previous = groups.get(row["label"])
        if previous is None:
            groups[row["label"]] = row
        elif schedule_key(previous) != schedule_key(row):
            return {"status": "conflicting_schedules"}
    return {"status": "verified", "groups": list(groups.values())}


def apply(args):
    if args.output.exists():
        raise ValueError(f"Output already exists: {args.output}")
    decisions = {}
    survey_checksums = {}
    for survey in args.survey:
        for code, office, address, outcome in results(survey, args.date):
            previous = decisions.get((code, office))
            if previous and previous[0] != address:
                raise ValueError(f"Conflicting survey addresses for {code}/{office}")
            if previous and previous[1]["status"] == "conflicting_schedules":
                continue
            if previous and outcome["status"] in {"no_official_url", "official_site_unavailable"}:
                continue
            if previous and previous[1]["status"] == "verified" and outcome["status"] != "verified":
                continue
            if previous and previous[1]["status"] == "verified":
                outcome = merge_verified(previous[1], outcome)
            decisions[code, office] = (address, outcome)
        with survey.open("rb") as input_file:
            survey_checksums[survey.name] = hashlib.file_digest(input_file, "sha256").hexdigest()
    if args.review:
        for review in json.loads(args.review.read_bytes()):
            key = review["municipalityCode"], review["officeId"]
            decisions[key] = (review["address"], {"status": "verified", "groups": review["openingHours"]})
    stage = Path(tempfile.mkdtemp(prefix=".csi-office-hours-", dir=args.output.parent))
    counts = Counter()
    try:
        with (stage / "_office-hours-audit.jsonl").open("w", encoding="utf-8") as audit:
            for file in args.base.glob("[0-9]*.json"):
                data = json.loads(file.read_bytes())
                code = data["istatCode"]
                modified = False
                for office in data["offices"]:
                    counts["offices"] += 1
                    details = office.get("details", {})
                    decision = decisions.pop((code, office["id"]), None)
                    if decision is not None and decision[0] != office["address"]:
                        raise ValueError(f"Address changed for {code}/{office['id']}")
                    if details.get("openingHours"):
                        counts["previouslyVerified"] += 1
                        continue
                    outcome = {"status": "historical_office"} if "longitude" not in office else {"status": "pending"}
                    if decision is not None:
                        _, outcome = decision
                        if outcome["status"] == "verified":
                            details["openingHours"] = outcome["groups"]
                            details["verifiedOn"] = args.date.isoformat()
                            office["details"] = details
                            modified = True
                    counts[outcome["status"]] += 1
                    audit.write(json.dumps({"municipalityCode": code, "officeId": office["id"], **outcome},
                                           ensure_ascii=False, separators=(",", ":")) + "\n")
                if modified:
                    (stage / file.name).write_text(
                        json.dumps(data, separators=(",", ":"), ensure_ascii=False) + "\n", encoding="utf-8",
                    )
                else:
                    shutil.copyfile(file, stage / file.name)
        if decisions:
            raise ValueError(f"Unexpected offices in hours reviews: {list(decisions)[:8]}")
        report = json.loads((args.base / "_coverage.json").read_bytes())
        if "officeDetails" in report:
            report["officeDetails"]["counts"]["withHours"] = counts["previouslyVerified"] + counts["verified"]
        report["officeHoursSurvey"] = {"counts": counts, "inputs": survey_checksums, "date": args.date.isoformat()}
        (stage / "_coverage.json").write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        stage.rename(args.output)
    except BaseException:
        shutil.rmtree(stage)
        raise
    print(json.dumps(counts))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    for flag in ("base", "output"):
        parser.add_argument(f"--{flag}", type=Path, required=True)
    parser.add_argument("--survey", type=Path, required=True, action="append")
    parser.add_argument("--review", type=Path)
    parser.add_argument("--date", type=date.fromisoformat, required=True)
    apply(parser.parse_args())
