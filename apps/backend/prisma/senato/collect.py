"""Discover the two annual Senato documents in the official Doc. VIII index."""

import hashlib
import json
import re
import subprocess
import sys
import tempfile
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urljoin, urlsplit


CATALOG = (
    "https://www.senato.it/leggi-e-documenti/attivita-non-legislative/"
    "documenti-non-legislativi?flagNumerato=1&tipoDoc=2633&sottoTipoDoc=0"
)
TARGETS = {"rendiconto": 2025, "preventivo": 2026}
TITLES = {
    "rendiconto": "rendiconto delle entrate e delle spese del senato",
    "preventivo": "progetto di bilancio interno del senato",
}
HOSTS = {"www.senato.it", "senato.it"}
PDF_PATH = re.compile(r"/service/PDF/PDFServer/(?:BGT|DF)/\d+\.pdf", re.I)
CATALOG_NUMBER = re.compile(r"\bviii,?\s*n\.\s*(\d+)\s*-\s*", re.I)


class TableRows(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.rows = []
        self.row = None
        self.link = None

    def handle_starttag(self, tag, attrs):
        if tag == "tr":
            self.row = ([], [])
        if tag == "a" and self.row is not None:
            self.link = None
            href = dict(attrs).get("href")
            if href:
                self.link = (href, [])
                self.row[1].append(self.link)

    def handle_data(self, data):
        if self.row is not None:
            self.row[0].append(data)
        if self.link is not None:
            self.link[1].append(data)

    def handle_endtag(self, tag):
        if tag in {"td", "tr"}:
            self.link = None
        if tag == "tr" and self.row is not None:
            self.rows.append(self.row)
            self.row = None


def official(url):
    parts = urlsplit(url)
    if parts.scheme != "https" or parts.netloc.lower() not in HOSTS or parts.fragment:
        raise ValueError("URL esterno al Senato")
    return url


def download(url, limit):
    with tempfile.TemporaryDirectory() as directory:
        destination = Path(directory) / "download"
        for _ in range(4):
            official(url)
            result = subprocess.run(
                [
                    "curl", "-q", "--silent", "--show-error", "--proto", "=https",
                    "--connect-timeout", "12", "--max-time", "75", "--max-filesize", str(limit),
                    "--output", str(destination), "--write-out", "%{http_code}\n%{redirect_url}",
                    url,
                ],
                check=True, capture_output=True, text=True, timeout=80,
            )
            status, redirect = result.stdout.split("\n", 1)
            if status in {"301", "302", "303", "307", "308"} and redirect:
                url = urljoin(url, redirect)
                continue
            if status != "200":
                raise ValueError(f"Fonte ufficiale non disponibile (HTTP {status})")
            return destination.read_bytes(), url
    raise ValueError("Troppi reindirizzamenti dalla fonte ufficiale")


def discover(html, targets=TARGETS):
    parser = TableRows()
    parser.feed(html)
    candidates = {}
    has_known_benchmark = False
    for chunks, links in parser.rows:
        text = " ".join(" ".join(chunks).lower().replace("’", "'").split())
        number = CATALOG_NUMBER.search(text)
        if not number:
            continue
        title = text[number.end():]
        for kind, prefix in TITLES.items():
            match = re.match(re.escape(prefix) + r" per l'anno finanziario (\d{4})\b", title)
            if not match:
                continue
            year = int(match[1])
            if kind == "preventivo" and year == 2025:
                has_known_benchmark = True
            if targets.get(kind) != year:
                continue
            pdfs = set()
            for link, label in links:
                if "allegato" in " ".join(label).lower():
                    continue
                url = urljoin(CATALOG, link)
                parts = urlsplit(url)
                if PDF_PATH.fullmatch(parts.path) and not parts.query:
                    pdfs.add(official(url))
            if len(pdfs) != 1 or kind in candidates:
                raise ValueError(f"Catalogo ambiguo per {kind} {year}")
            candidates[kind] = {"year": year, "number": int(number[1]), "url": pdfs.pop()}
    if not has_known_benchmark and not candidates:
        raise ValueError("Indice Doc. VIII non riconosciuto o risposta incompleta")
    return candidates


def collect(known_sources):
    from extract import extract

    raw_catalog, _ = download(CATALOG, 2_000_000)
    discovered = discover(raw_catalog.decode("utf-8"))
    documents, failures, unchanged = [], [], []
    for kind, item in discovered.items():
        year = item["year"]
        try:
            raw, url = download(item["url"], 80_000_000)
            if not PDF_PATH.fullmatch(urlsplit(url).path) or not raw.startswith(b"%PDF-"):
                raise ValueError("Il collegamento principale non ha restituito un PDF del Senato")
            sha256 = hashlib.sha256(raw).hexdigest()
            if f"{kind}/{year}/{sha256}/{url}" in known_sources:
                unchanged.append(kind)
                continue
            extracted = extract(raw, kind, year, url)
            documents.append({
                **extracted,
                "schemaVersion": 2,
                "istituzione": "Senato della Repubblica",
                "esercizio": year,
                "tipo_documento": kind,
                "stato": "anteprima_locale_da_catalogo",
                "unita": "centesimi_di_euro",
                "fonti": [{
                    "id": kind, "documento": f"Doc. VIII n. {item['number']}", "url": url,
                    "sha256": sha256, "catalogo_url": CATALOG,
                    "licenza": None, "note_riuso": "Licenza del PDF da verificare prima della pubblicazione.",
                }],
            })
        except (ValueError, OSError, RuntimeError, subprocess.SubprocessError) as error:
            failures.append(f"{kind} {year}: {error}")
    return {
        "documents": documents,
        "pending": [f"{kind} {year}" for kind, year in TARGETS.items() if kind not in discovered],
        "failures": failures,
        "unchanged": unchanged,
    }


if __name__ == "__main__":
    try:
        known_sources = set(json.load(sys.stdin))
        print(json.dumps(collect(known_sources), ensure_ascii=True))
    except (ValueError, OSError, RuntimeError, subprocess.SubprocessError) as error:
        sys.exit(f"Verifica Doc. VIII fallita: {error}")
