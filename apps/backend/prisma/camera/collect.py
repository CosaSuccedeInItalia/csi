"""Read the Camera's Doc. VIII index and extract its chapter totals."""
import json
import re
import sys
from html.parser import HTMLParser
from urllib.parse import urljoin, urlsplit
from urllib.request import urlopen

import pymupdf

from functional_spend import parse_functional_spend
from income import parse_income
from settlement import parse_opening_cash, parse_settlement

TRANSPARENCY = "https://trasparenza.camera.it/bilancio-della-camera"
INDEX = "https://documenti.camera.it/_dati/leg{}/lavori/documentiparlamentari/indiceetesti/008/elenco.htm"
HOST = "documenti.camera.it"
PDF_PATH = re.compile(r"/_dati/leg\d+/lavori/documentiparlamentari/indiceetesti/008/\d{3}/intero\.pdf", re.I)


def download(url, limit):
    with urlopen(url, timeout=30) as response:
        if urlsplit(response.geturl()).hostname != urlsplit(url).hostname:
            raise ValueError(f"Redirect fuori dominio: {url}")
        body = response.read(limit + 1)
        if len(body) > limit:
            raise ValueError(f"Documento oltre il limite di dimensione: {url}")
        encoding = response.headers.get_content_charset() or "utf-8"
    return body, encoding


class IndexRows(HTMLParser):
    def __init__(self):
        super().__init__()
        self.row = None
        self.rows = []
        self.links = []

    def handle_starttag(self, tag, attrs):
        if tag == "tr":
            self.row = ([], [])
        if tag == "a" and (href := dict(attrs).get("href")):
            self.links.append(href)
            if self.row:
                self.row[1].append(href)

    def handle_data(self, text):
        if self.row:
            self.row[0].append(text)

    def handle_endtag(self, tag):
        if tag == "tr" and self.row:
            self.rows.append(self.row)
            self.row = None


def official_pdfs(index, url):
    body, encoding = download(url, 2_000_000)
    index.feed(body.decode(encoding, errors="replace"))
    return index


def pdf_key(url):
    return urlsplit(url).path.lower()


def discover():
    page = official_pdfs(IndexRows(), TRANSPARENCY)
    legislatures = {
        int(path.split("/")[2][3:]) for href in page.links
        if PDF_PATH.fullmatch(path := pdf_key(href))
        and urlsplit(href).hostname == HOST
    }
    if not legislatures:
        raise ValueError("Nessuna legislatura trovata su Camera Trasparente")

    results = {}
    for legislature in sorted(legislatures):
        url = INDEX.format(legislature)
        index = official_pdfs(IndexRows(), url)
        found = 0
        for parts, links in index.rows:
            title = " ".join(" ".join(parts).lower().split())
            match = re.search(
                r"(progetto di bilancio|conto consuntivo) per l.anno finanziario (\d{4})", title
            )
            if not match or "allegato" in title:
                continue
            for link in links:
                pdf = urljoin(url, link)
                parsed = urlsplit(pdf)
                if parsed.scheme != "https" or parsed.hostname != HOST or not PDF_PATH.fullmatch(parsed.path):
                    continue
                year = int(match[2])
                actual = match[1] == "conto consuntivo"
                results[year, actual] = pdf
                found += 1
        if not found:
            raise ValueError(f"Nessun bilancio riconosciuto nell'indice della legislatura {legislature}")
    return results


def row_words(page):
    rows = []
    for word in sorted(page.get_text("words"), key=lambda word: word[1]):
        if rows and word[1] - rows[-1][0] < 2.7:
            rows[-1][1].append(word)
        else:
            rows.append((word[1], [word]))
    return [(y, sorted(words)) for y, words in rows]


def cell(words, start, end):
    return " ".join(word[4] for word in words if start <= word[0] < end)


def cents(value):
    value = value.replace(" ", "")
    if value in ("–", "—", "-", "\ufffd"):
        return 0
    if not re.fullmatch(r"-?\d[\d.,]*[.,]\d{2}", value):
        raise ValueError(f"Importo non riconosciuto: {value!r}")
    return int(re.sub(r"[.,]", "", value))


def parse_pdf(body, year, actual, shifted=False):
    chapters = {}
    total = None
    current = None
    title = None
    with pymupdf.open(stream=body, filetype="pdf") as doc:
        cover = " ".join(doc[0].get_text().upper().split())
        expected = "CONTO CONSUNTIVO" if actual else "PROGETTO DI BILANCIO"
        if expected not in cover or not re.search(fr"FINANZIARIO\s+{year}\b", cover):
            raise ValueError("Anno o tipo del PDF diverso dall'indice")
        for i in range(min(len(doc) - 1, 70)):
            header = doc[i].get_text()[:100]
            if actual:
                if not header.startswith("SPESA") or "Pagamenti" not in doc[i + 1].get_text()[:450]:
                    continue
                right = row_words(doc[i + 1])
                marker_start = 300 if shifted else 350
                label_end = marker_start
            else:
                if not header.startswith("S P E S A") or "COMPETENZA" not in header:
                    continue
                label_end = 273
            for y, words in row_words(doc[i]):
                label = cell(words, 20, label_end)
                heading = re.fullmatch(r"TITOLO ([IV]+)", label)
                chapter = re.match(r"Cap\.\s*(\d+)\s*[-–]\s*(.+)", label)
                subtotal = re.fullmatch(r"TOTALE TITOLI I\s*,\s*II\s*,?\s*E\s+III", label, re.I)
                if heading:
                    title, current = heading[1], None
                if subtotal or chapter:
                    if subtotal and total is not None:
                        continue
                    if chapter and chapter[1] in chapters:
                        current = None
                        continue
                    current = {"pagina": i + 1, "titolo": title, "nome": chapter[2].replace("\ufffd", "’") if chapter else ""}
                    if chapter:
                        chapters[chapter[1]] = current
                    else:
                        total = current
                if current is None:
                    continue
                if not actual and "cassa" not in current:
                    if value := cell(words, 366, 463):
                        current["competenza"] = cents(value)
                        current["cassa"] = cents(cell(words, 465, 560))
                    if not chapter and not subtotal and current["nome"] and label:
                        current["nome"] = re.sub(r"(?<=\w)- (?=\w)", "", f"{current['nome']} {label}")
                if actual:
                    marker = cell(words, marker_start, 330 if shifted else 380)
                    if marker not in ("CP", "CS"):
                        continue
                    row_y, aligned = min(right, key=lambda row: abs(row[0] - y))
                    if abs(row_y - y) > 4:
                        continue
                    if marker == "CP":
                        value = cell(aligned, 170, 260) if shifted else cell(aligned, 140, 237)
                        current["impegni"] = cents(value or "-")
                    else:
                        value = cell(aligned, 290, 389) if shifted else cell(aligned, 242, 341)
                        current["pagato"] = cents(value or "-")
                        current["pagina"] = i + 2
                        current = None
    fields = ("impegni", "pagato") if actual else ("competenza", "cassa")
    if not total or len(chapters) < 20:
        raise ValueError("Totale o capitoli mancanti")
    for field in fields:
        if sum(item[field] for item in chapters.values() if item["titolo"] in ("I", "II", "III")) != total[field]:
            raise ValueError(f"Totale dei capitoli non riconciliato: {field}")
        if any(field not in item or item["titolo"] not in ("I", "II", "III", "IV") for item in chapters.values()):
            raise ValueError(f"Capitolo incompleto: {field}")
    return chapters, total


def unpaid_commitments(body, total):
    with pymupdf.open(stream=body, filetype="pdf") as doc:
        page = total["pagina"]
        left, right = doc[page - 2], doc[page - 1]
        rows = row_words(left)
        heading = re.compile(r"^TOTALE TITOLI I\s*,\s*II\s*,?\s*E\s+III(?:\s+RS\b|$)", re.I)
        positions = [y for y, words in rows if heading.match(" ".join(word[4] for word in words))]
        if len(positions) != 1:
            raise ValueError("Totale titoli I–III delle spese non individuato")
        markers = [
            y for y, words in rows
            if 0 < y - positions[0] < 25 and any(word[4] == "CP" for word in words)
        ]
        if len(markers) != 1:
            raise ValueError("Riga di competenza del totale spese non individuata")
        y, figures = min(row_words(right), key=lambda row: abs(row[0] - markers[0]))
        if abs(y - markers[0]) > 4:
            raise ValueError("Importi del totale di competenza non allineati")
        values = [cents(word[4]) for word in figures]
        if len(values) != 5 or values[1] != total["impegni"] or values[1] - values[2] != values[4]:
            raise ValueError("Residui di competenza e impegni del totale I–III non riconciliati")
        return values[4]


def collect(history, documents):
    rows = {entry["anno"]: entry for entry in history}
    documents = dict(documents)
    for year, row in rows.items():
        for actual, source in ((False, "fontePreventivo"), (True, "fonteConsuntivo")):
            url = row.get(source)
            if url:
                parsed = urlsplit(url)
                if parsed.scheme == "https" and parsed.hostname == HOST and PDF_PATH.fullmatch(parsed.path):
                    documents.setdefault((year, actual), url)
    imported = []
    detail_errors = []
    for (year, actual), url in sorted(documents.items()):
        source = "fonteConsuntivo" if actual else "fontePreventivo"
        kind = "consuntivo" if actual else "preventivo"
        row = rows.get(year)
        same_document = bool(row and row.get(source) and pdf_key(row[source]) == pdf_key(url))
        needs_income = not same_document or not row.get("entrate", {}).get(kind)
        needs_unpaid = actual and (not same_document or row[kind].get("impegniDaPagare") is None)
        needs_settlement = actual and (not same_document or (row.get("chiusura") or {}).get("pagamentiComplessivi") is None)
        needs_functional_spend = actual and (not same_document or not row.get("riclassificazioneFunzionale"))
        needs_opening_cash = not actual and (not same_document or row[kind].get("fondoCassaIniziale") is None)
        if not (needs_income or needs_unpaid or needs_settlement or needs_functional_spend or needs_opening_cash):
            continue
        if actual and not row:
            raise ValueError(f"Consuntivo {year} senza preventivo")
        try:
            body, _ = download(url, 90_000_000)
        except (OSError, ValueError) as exc:
            if not same_document:
                raise
            detail_errors.append(f"{year} {kind}: {exc}")
            continue

        changed = not same_document
        if changed:
            chapters, total = parse_pdf(body, year, actual, shifted=pdf_key(url).endswith("/leg19/lavori/documentiparlamentari/indiceetesti/008/001/intero.pdf"))
            row = rows.setdefault(year, {"anno": year, "consuntivo": None, "fonteConsuntivo": None, "capitoli": {}})
            row[source], row[kind] = url, total
            if row.get("entrate"):
                row["entrate"].pop(kind, None)
            if actual:
                row.pop("chiusura", None)
                row.pop("riclassificazioneFunzionale", None)
            for code in sorted(set(row["capitoli"]) | set(chapters)):
                pair = row["capitoli"].setdefault(code, {"preventivo": None, "consuntivo": None})
                pair[kind] = chapters.get(code)
                if not pair["preventivo"] and not pair["consuntivo"]:
                    del row["capitoli"][code]

        if needs_income:
            try:
                row.setdefault("entrate", {})[kind] = parse_income(body, year, actual)
                changed = True
            except (ValueError, pymupdf.FileDataError) as exc:
                detail_errors.append(f"{year} {kind}, entrate: {exc}")
        if needs_unpaid:
            try:
                row[kind]["impegniDaPagare"] = unpaid_commitments(body, row[kind])
                changed = True
            except (ValueError, pymupdf.FileDataError) as exc:
                detail_errors.append(f"{year} {kind}, residui di competenza: {exc}")
        if needs_settlement:
            try:
                verified = parse_settlement(body, year, row[source], row[kind]["impegni"], row[kind]["pagato"])
                if row.get("chiusura"):
                    row["chiusura"]["pagamentiComplessivi"] = verified["pagamentiComplessivi"]
                    row["chiusura"].setdefault("fonti", {})["pagamentiComplessivi"] = verified["fonti"]["pagamentiComplessivi"]
                else:
                    row["chiusura"] = verified
                changed = True
            except (ValueError, pymupdf.FileDataError) as exc:
                detail_errors.append(f"{year} {kind}, chiusura dell'esercizio: {exc}")
        if needs_functional_spend:
            try:
                row["riclassificazioneFunzionale"] = parse_functional_spend(
                    body, year, row[source], (row.get("preventivo") or {}).get("competenza"), row[kind]["impegni"]
                )
                changed = True
            except (ValueError, pymupdf.FileDataError) as exc:
                detail_errors.append(f"{year} {kind}, riclassificazione funzionale: {exc}")
        if needs_opening_cash:
            try:
                row[kind].update(parse_opening_cash(body))
                changed = True
            except (ValueError, pymupdf.FileDataError) as exc:
                detail_errors.append(f"{year} {kind}, fondo cassa iniziale: {exc}")
        if changed:
            imported.append(url)
    return {
        "history": [rows[year] for year in sorted(rows)],
        "imported": imported,
        "detailErrors": detail_errors,
    }


if __name__ == "__main__":
    print(json.dumps(collect(json.load(sys.stdin), discover()), ensure_ascii=True))
