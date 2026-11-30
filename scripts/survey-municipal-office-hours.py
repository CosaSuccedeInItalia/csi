"""Find opening-hours evidence on municipal sites registered in IPA."""

import argparse
import asyncio
from collections import Counter, defaultdict
import csv
from datetime import date
import ipaddress
import json
from pathlib import Path
import re
import ssl
import time
import unicodedata
from urllib.parse import urljoin, urlsplit, urlunsplit
from urllib.robotparser import RobotFileParser

import aiohttp
import certifi
from lxml import etree, html


AGENT = "CSI-Municipal-Hours"
LIMIT = 1_500_000
REDIRECTS = {301, 302, 303, 307, 308}
DAYS = re.compile(r"\b(?:lun(?:edi)?|mar(?:tedi)?|mer(?:coledi)?|gio(?:vedi)?|ven(?:erdi)?|sab(?:ato)?|dom(?:enica)?)\b")
TIME = re.compile(r"(?<!\d)(?:[01]?\d|2[0-4])[:.][0-5]\d(?!\d)")
OFFICES = re.compile(r"\b(?:uffici|ufficio|municipio|anagrafe|demografici|urp|stato civile|sede comunale)\b")
HOURS = re.compile(r"\b(?:orari|orario|apertura|ricevimento|riceve)\b")


def fold(value):
    value = unicodedata.normalize("NFKD", value.casefold())
    value = "".join(letter for letter in value if not unicodedata.combining(letter))
    return " ".join(re.sub(r"[^\w:.,/-]+", " ", value).split())


def clean_url(value, base=None):
    raw = value.strip()
    if not raw or re.search(r"[\s\\]", raw):
        return None
    if base:
        raw = urljoin(base, raw)
    elif "://" not in raw:
        raw = "https://" + raw
    try:
        result = urlsplit(raw)
        if (
            result.scheme not in ("https", "http")
            or not re.fullmatch(r"(?:[a-z0-9-]+\.)+[a-z]{2,}", result.hostname or "", re.I)
            or result.username
            or result.password
            or result.port not in (None, 80, 443)
        ):
            return None
        return urlunsplit(result._replace(fragment=""))
    except ValueError:
        return None


def host(url):
    return urlsplit(url).hostname.removeprefix("www.")


def official_host(url, hosts):
    value = host(url)
    return any(value == allowed or value.endswith("." + allowed) for allowed in hosts)


class PublicResolver(aiohttp.resolver.DefaultResolver):
    async def resolve(self, host_name, port=0, family=0):
        targets = await super().resolve(host_name, port, family)
        public = [target for target in targets if ipaddress.ip_address(target["host"]).is_global]
        if not public:
            raise OSError(f"No public address for {host_name}")
        return public


class Survey:
    def __init__(self, session):
        self.session = session
        self.rules = {}
        self.host_locks = defaultdict(asyncio.Lock)
        self.last_request = defaultdict(float)
        self.rules_locks = defaultdict(asyncio.Lock)

    async def request(self, url, crawl_delay=0.3):
        server = host(url)
        async with self.host_locks[server]:
            await asyncio.sleep(max(0, self.last_request[server] + crawl_delay - time.monotonic()))
            self.last_request[server] = time.monotonic()
            try:
                async with self.session.get(url, allow_redirects=False) as response:
                    if response.status in REDIRECTS:
                        return response.status, response.headers.get("Location"), ""
                    if response.status != 200:
                        return response.status, None, ""
                    mime = response.headers.get("Content-Type", "").lower()
                    if mime and not any(kind in mime for kind in ("html", "plain", "text/txt", "xml")):
                        return "unsupported_format", None, mime
                    chunks = bytearray()
                    async for chunk in response.content.iter_chunked(64 * 1024):
                        chunks.extend(chunk)
                        if len(chunks) > LIMIT:
                            return "large_response", None, mime
                    return response.status, bytes(chunks), mime
            except (aiohttp.ClientError, asyncio.TimeoutError, ValueError):
                return "unreachable", None, ""

    async def robots(self, url):
        parsed = urlsplit(url)
        origin = f"{parsed.scheme}://{parsed.netloc}"
        async with self.rules_locks[origin]:
            if origin in self.rules:
                return self.rules[origin]
            robots_url = origin + "/robots.txt"
            status, data, mime = await self.request(robots_url)
            for _ in range(2):
                if status not in REDIRECTS or not data:
                    break
                target = clean_url(data, robots_url)
                if not target or host(target) != host(robots_url):
                    break
                robots_url = target
                status, data, mime = await self.request(robots_url)
            if status in (404, 410) or (status == 200 and "html" in mime):
                self.rules[origin] = None
            elif status == 200:
                robot = RobotFileParser()
                robot.parse(data.decode("utf-8", "replace").splitlines())
                self.rules[origin] = robot
            else:
                self.rules[origin] = False
            return self.rules[origin]

    async def page(self, url, hosts, document_type="html"):
        for _ in range(4):
            robot = await self.robots(url)
            if robot is False:
                return "robots_unavailable", url, None
            if robot and not robot.can_fetch(AGENT, url):
                return "robots_disallowed", url, None
            delay = max(0.3, (robot.crawl_delay(AGENT) or 0) if robot else 0)
            if delay > 8:
                return "crawl_delay", url, None
            status, data, mime = await self.request(url, delay)
            if status not in REDIRECTS:
                if status == 200 and (document_type in mime or document_type == "xml" and "text/plain" in mime):
                    if document_type == "html":
                        charset = re.search(r"charset\s*=\s*['\"]?([\w-]+)", mime)
                        if charset:
                            try:
                                data = data.decode(charset[1])
                            except (LookupError, UnicodeDecodeError):
                                pass
                    return status, url, data
                return status, url, None
            target = clean_url(data or "", url)
            if not target or not official_host(target, hosts):
                return "redirect_outside_official_site", url, None
            url = target
        return "redirect_limit", url, None


def link_score(target, label):
    address = target.casefold()
    text = fold(label + " " + urlsplit(target).path.replace("-", " ").replace("_", " "))
    if re.search(r"login|logout|amministrazione-trasparente|cookie|privacy|accessibilita|"
                 r"api/|wp-admin|/feed|prenotazione|accesso-atti|news|/novita/|\.zip", address):
        if not (HOURS.search(text) and OFFICES.search(text)):
            return 0
    score = 0
    if HOURS.search(text):
        score += 12 if OFFICES.search(text) else 6
    if re.search(r"\b(anagrafe|demografic[oi]|urp|relazioni con il pubblico|sede comunale|protocollo)\b", text):
        score += 7
    if re.search(r"\b(uffici[oa]?|municipio|municipale|contatti)\b", text):
        score += 2
    if re.search(r"/amministrazione/(?:uffici|unita[-_]organizzative)/[^/]+|/it/unita_organizzative/[^/]+", address):
        score += 3
    if re.search(r"\b(servizio|servizi|modulistica|faq)\b", text) and not HOURS.search(text):
        score -= 3
    if re.search(r"\b(?:cimiter[oi]|bibliotec[ae]|polizia|muse[oi])\b", text):
        score -= 10
    if address.endswith(".pdf"):
        score -= 2
    return score


def links_for(tree, url, hosts):
    links = {}
    for anchor in tree.xpath("//a[@href]"):
        target = clean_url(anchor.get("href"), url)
        if not target or urlsplit(target).path in ("", "/") or not official_host(target, hosts):
            continue
        label = " ".join(anchor.text_content().split())[:180]
        score = link_score(target, label)
        if score >= 2 and score > links.get(target, (0, ""))[0]:
            links[target] = (score, label)
    return links


async def sitemap_links(survey, base, hosts):
    robot = await survey.robots(base)
    if robot is False:
        return {}
    declared = robot.site_maps() if robot else None
    pending = list(dict.fromkeys(declared or [urljoin(base, "/sitemap.xml")]))
    visited = set()
    urls = {}
    while pending and len(visited) < 3:
        url = clean_url(pending.pop(0), base)
        if not url or url in visited or not official_host(url, hosts):
            continue
        visited.add(url)
        _, resolved, document = await survey.page(url, hosts, document_type="xml")
        if not document:
            continue
        parser = etree.XMLParser(resolve_entities=False, no_network=True)
        try:
            root = etree.fromstring(document, parser=parser)
        except etree.XMLSyntaxError:
            continue
        if etree.QName(root).localname == "sitemapindex":
            children = root.xpath("./*[local-name()='sitemap']/*[local-name()='loc']/text()")
            relevant = [child for child in children if re.search(r"uffic|organizzat|pagin|page|luog", child, re.I)]
            pending.extend(relevant[:6])
        else:
            for value in root.xpath("./*[local-name()='url']/*[local-name()='loc']/text()"):
                target = clean_url(value, resolved)
                if target and official_host(target, hosts) and (score := link_score(target, "")) >= 5:
                    urls[target] = (score, "")
    return urls


def candidate(tree, url, fetched_from):
    heading = [" ".join(node.text_content().split()) for node in tree.xpath("//h1")][:4]
    main = tree.xpath("//main|//*[@role='main']|//*[@id='main-content']")
    scope = main[0] if main else tree
    for element in scope.xpath(".//script[not(@type='application/ld+json')]|.//style|.//noscript|.//svg|.//nav"):
        element.drop_tree()
    schedules = []
    for script in tree.xpath("//script[@type='application/ld+json']"):
        try:
            data = json.loads(script.text or "")
        except (ValueError, TypeError):
            continue
        if "openingHours" in json.dumps(data):
            schedules.append(data)
    lines = [line.strip() for line in scope.xpath(".//text()[not(ancestor::script)]") if line.strip()]
    if not ((HOURS.search(fold(" ".join(lines))) and TIME.search(" ".join(lines))) or schedules):
        return None
    markup = html.tostring(scope, encoding="unicode")
    return {
        "url": url,
        "fetchedFrom": fetched_from,
        "heading": heading,
        "title": tree.xpath("string(//title)")[:300],
        "text": lines[:600],
        "structured": schedules[:8],
        "html": markup[:260_000],
    }


async def municipality(survey, target, max_pages):
    links = target["urls"]
    allowed = {host(url) for url in links}
    seen = {}
    evidence = {}
    pending = {url: (20 if index == 0 else 16, "") for index, url in enumerate(links)}
    previous = target.get("previous", set())
    if previous:
        pending.update({url: metadata for url, metadata in target.get("additional", {}).items()
                        if url not in previous})
        for url, metadata in (await sitemap_links(survey, links[0], allowed)).items():
            if url not in previous and metadata[0] > pending.get(url, (0, ""))[0]:
                pending[url] = metadata
    while pending and len(seen) < max_pages:
        url, metadata = max(pending.items(), key=lambda item: (item[1][0], -len(item[0])))
        del pending[url]
        if url in seen:
            continue
        status, resolved, document = await survey.page(url, allowed)
        seen[url] = status
        if not document or resolved in evidence:
            continue
        try:
            tree = html.fromstring(document, base_url=resolved)
        except (ValueError, html.etree.ParserError):
            continue
        for item, score in links_for(tree, resolved, allowed).items():
            if item not in seen and item not in previous and score[0] > pending.get(item, (0, ""))[0]:
                pending[item] = score
        result = candidate(tree, resolved, metadata[1])
        if result:
            evidence[resolved] = result
    return {
        "municipalityCode": target["municipalityCode"],
        "offices": target["offices"],
        "sites": links,
        "attempts": seen,
        "unvisitedCandidates": len(pending),
        "pages": list(evidence.values()),
    }


def read_csv(path):
    with path.open(encoding="utf-8-sig", newline="") as file:
        yield from csv.DictReader(file)


def targets(args):
    additional = json.loads(args.official_sites.read_bytes()) if args.official_sites else None
    entities = defaultdict(list)
    for row in read_csv(args.ipa_enti):
        if row["Codice_IPA"].lower().startswith("c_") and (url := clean_url(row["Sito_istituzionale"])):
            entities[row["Codice_comune_ISTAT"].strip().zfill(6)].append(url)
    units = {
        row["Codice_uni_uo"]: url
        for row in read_csv(args.ipa_uo)
        if row["Codice_IPA"].lower().startswith("c_") and (url := clean_url(row["Url"]))
    }
    for filename in sorted(args.base.glob("[0-9]*.json")):
        data = json.loads(filename.read_bytes())
        code = data["istatCode"]
        if additional is not None and code not in additional:
            continue
        missing = []
        urls = [url for value in (additional or {}).get(code, []) if (url := clean_url(value))]
        urls.extend(entities[code])
        for office in data["offices"]:
            if office.get("details", {}).get("openingHours") or "longitude" not in office:
                continue
            missing.append({key: office[key] for key in ("id", "address", "name", "category")})
            url = clean_url(office.get("url", "")) or units.get(office["id"].removeprefix("ipa-uo-"))
            if not url:
                continue
            if any(official_host(url, {host(known)}) for known in urls) or re.search(
                r"\b(?:comune|municipio)\.", host(url)
            ):
                urls.append(url)
        if missing:
            secure_urls = [urlunsplit(urlsplit(url)._replace(scheme="https")) for url in urls
                           if urlsplit(url).port is None]
            yield {"municipalityCode": code, "offices": missing, "urls": list(dict.fromkeys(secure_urls + urls))}


def retry_targets(requested, survey_path, robots_only=False):
    with survey_path.open(encoding="utf-8") as previous:
        for line in previous:
            if not line.endswith("\n"):
                break
            case = json.loads(line)
            attempts = case["attempts"].values()
            if 200 in attempts or "robots_disallowed" in attempts or "crawl_delay" in attempts:
                continue
            if robots_only and "robots_unavailable" not in attempts:
                continue
            target = requested.get(case["municipalityCode"])
            if target and target["urls"]:
                yield target


def expand_targets(requested, survey_paths):
    targets_by_code = {target["municipalityCode"]: target for target in requested}
    for path in survey_paths:
        with path.open(encoding="utf-8") as stream:
            for line in stream:
                case = json.loads(line)
                target = targets_by_code.get(case["municipalityCode"])
                if not target or 200 not in case["attempts"].values():
                    continue
                target["previous"] = target.get("previous", set()) | set(case["attempts"])
                target["urls"] = list(dict.fromkeys(target["urls"] + case["sites"]))
                hosts = {host(url) for url in target["urls"]}
                discovered = target.setdefault("additional", {})
                for record in case["pages"]:
                    try:
                        tree = html.fromstring(record["html"])
                    except (ValueError, etree.ParserError):
                        continue
                    for url, rating in links_for(tree, record["url"], hosts).items():
                        if rating[0] > discovered.get(url, (0, ""))[0]:
                            discovered[url] = rating
    return [target for target in requested if target.get("previous") and target["urls"]]


async def run(args):
    requested = list(targets(args))
    if args.retry_from:
        requested = list(retry_targets(
            {target["municipalityCode"]: target for target in requested}, args.retry_from, args.retry_robots_only,
        ))
    if args.expand_from:
        requested = expand_targets(requested, args.expand_from)
    if args.limit:
        requested = sorted(requested, key=lambda item: (-len(item["urls"]), item["municipalityCode"]))[:args.limit]
    completed = set()
    if args.output.exists():
        with args.output.open(encoding="utf-8") as previous:
            for line in previous:
                completed.add(json.loads(line)["municipalityCode"])
    for prior in args.skip_survey:
        with prior.open(encoding="utf-8") as previous:
            for line in previous:
                completed.add(json.loads(line)["municipalityCode"])
    queue = asyncio.Queue()
    for target in requested:
        if target["municipalityCode"] not in completed:
            queue.put_nowait(target)
    print(f"Pending municipalities: {queue.qsize()}", flush=True)
    counts = Counter()
    ssl_context = ssl.create_default_context(cafile=certifi.where())
    connector = aiohttp.TCPConnector(limit=args.workers, ssl=ssl_context, resolver=PublicResolver())
    timeout = aiohttp.ClientTimeout(total=15, connect=8, sock_read=8)
    async with aiohttp.ClientSession(
        connector=connector, timeout=timeout, headers={"User-Agent": AGENT}, cookie_jar=aiohttp.DummyCookieJar()
    ) as session:
        survey = Survey(session)
        with args.output.open("a", encoding="utf-8") as output:
            async def worker():
                while not queue.empty():
                    result = await municipality(survey, queue.get_nowait(), args.max_pages)
                    output.write(json.dumps(result, ensure_ascii=False, separators=(",", ":")) + "\n")
                    output.flush()
                    counts["municipalities"] += 1
                    counts["offices"] += len(result["offices"])
                    counts["with_evidence"] += bool(result["pages"])
                    if counts["municipalities"] % 100 == 0:
                        print(dict(counts), flush=True)
            await asyncio.gather(*(worker() for _ in range(args.workers)))
    print(dict(counts), flush=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    for flag in ("base", "ipa-enti", "ipa-uo", "output"):
        parser.add_argument(f"--{flag}", type=Path, required=True)
    parser.add_argument("--workers", type=int, default=64)
    parser.add_argument("--max-pages", type=int, default=9)
    parser.add_argument("--limit", type=int)
    parser.add_argument("--official-sites", type=Path, help="JSON mapping of ISTAT codes to reviewed site URLs")
    parser.add_argument("--retry-from", type=Path)
    parser.add_argument("--expand-from", type=Path, action="append", default=[])
    parser.add_argument("--retry-robots-only", action="store_true")
    parser.add_argument("--skip-survey", type=Path, action="append", default=[])
    asyncio.run(run(parser.parse_args()))
