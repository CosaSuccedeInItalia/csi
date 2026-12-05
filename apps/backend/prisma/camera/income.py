"""Entrate della Camera da prospetti annuali Doc. VIII, in centesimi."""
import re

import pymupdf

TITLES = ("I", "II", "III", "IV")
CHAPTER = re.compile(r"^Cap\.?\s*(\d{1,4})\s*[-–—]\s*(.*)$", re.I)
TITLE = re.compile(r"^TITOLO\s+(IV|III|II|I)\.?$", re.I)
TITLE_TOTAL = re.compile(r"^TOTALE\s+TITOLO\s+(IV|III|II|I)\.?$", re.I)
NET_TOTAL = re.compile(r"^TOTALE\s+TITOL[IO]\s+I[,\s]+II\s+E\s+III$", re.I)
NET_TOTAL_2015 = re.compile(r"^TOTALE\s+TITOL[IO]\s+I\s+E\s+II$", re.I)
VALUE = re.compile(r"^-?(?:\d{1,3}(?:\.\d{3})+|\d+),\d{2}$")
NA_PRINTED = {"-", "–", "—", "−"}
FORECAST_FIELDS = ("competenza", "cassa")
ACTUAL_FIELDS = (
    "accertato", "incassatoCompetenza", "incassatoResidui", "incassato", "previsioneDefinitiva"
)


def _money(value):
    value = value.strip().replace("−", "-")
    if value in NA_PRINTED:
        return 0
    if not VALUE.fullmatch(value):
        raise ValueError(f"Importo non riconosciuto: {value!r}")
    return int(value.replace(".", "").replace(",", ""))


def _rows(page, tolerance=2.7):
    rows = []
    for word in sorted(page.get_text("words"), key=lambda word: word[1]):
        if rows and word[1] - rows[-1][0] <= tolerance:
            rows[-1][1].append(word)
        else:
            rows.append((word[1], [word]))
    return [(y, sorted(words)) for y, words in rows]


def _header(page, names):
    row_words = [w for w in page.get_text("words") if w[1] <= page.rect.height * 0.21]
    points = []
    for token in names:
        matches = [w for w in row_words if w[4].lower().rstrip("/") == token and w[0] > 45]
        if not matches:
            return None
        points.append(min(matches, key=lambda w: w[1]))
    if max(w[1] for w in points) - min(w[1] for w in points) > 16:
        return None
    # Colonne ordinate per intestazione, invece di indici fissi per legislatura.
    right_edges = [w[2] for w in points]
    if any(b - a < 40 for a, b in zip(right_edges, right_edges[1:])):
        raise ValueError(f"Intestazioni numeriche invertite o sovrapposte: {names}")
    bounds = [(a + b) / 2 for a, b in zip(right_edges, right_edges[1:])]
    bounds.append(page.rect.width)
    return bounds


def _cell_values(words, bounds, first=0):
    cells = [[] for _ in bounds]
    for word in words:
        if word[0] < first:
            continue
        index = next((i for i, border in enumerate(bounds) if word[2] <= border), None)
        if index is not None:
            cells[index].append(word[4])
    return [" ".join(cell) for cell in cells]


def _source_name(label):
    return re.sub(r"(?<=\w)-\s+(?=\w)", "", label).strip().replace("\ufffd", "’")


def _add(records, key, item):
    if key in records:
        raise ValueError(f"Riga ripetuta nel prospetto entrate: {key}")
    records[key] = item


def _reconcile(records, totals, year, fields):
    expected_titles = TITLES[:-1] if year == 2015 else TITLES
    if any(key not in totals for key in (*expected_titles, "net", "gross")):
        raise ValueError(f"{year}: totali del prospetto entrate incompleti: {list(totals)}")
    if len(records) < 12:
        raise ValueError(f"{year}: capitoli entrate incompleti: {len(records)}")
    for key in (*expected_titles, "net", "gross"):
        subset = [
            row for row in records.values()
            if key == "gross" or (key == "net" and not row["partiteDiGiro"]) or row["titolo"] == key
        ]
        if not subset:
            raise ValueError(f"{year}: nessun capitolo del titolo {key}")
        for field in fields:
            if key == "gross" and field in ("competenza", "cassa", "previsioneDefinitiva"):
                # La colonna del totale include l'avanzo iniziale o il fondo cassa,
                # che sono stock e non rientrano nei capitoli di entrata.
                continue
            computed = sum(row[field] for row in subset)
            printed = totals[key][field]
            if computed != printed:
                raise ValueError(f"{year} titolo {key} {field}: somma {computed}, PDF {printed}")


def _parse_forecast(doc, year, pages):
    records = {}
    totals = {}
    pending = None
    title = None
    giro = "III" if year == 2015 else "IV"
    net_total = NET_TOTAL_2015 if year == 2015 else NET_TOTAL
    for i, page in pages:
        bounds = _header(page, ("residui", "competenza", "cassa"))
        for _, ws in _rows(page):
            # La prima colonna monetaria è allineata al margine destro; il segno
            # di trattino stampato non è il segno grafico dopo il codice.
            number = next((w[0] for w in ws if w[0] >= 260 and (VALUE.fullmatch(w[4]) or w[4] in NA_PRINTED)), page.rect.width)
            text = " ".join(w[4] for w in ws if w[0] < number)
            values = _cell_values(ws, bounds, number)
            chapter = CHAPTER.fullmatch(text)
            heading = TITLE.fullmatch(text)
            subtotal = TITLE_TOTAL.fullmatch(text)
            if heading:
                title = heading[1]
                continue
            if chapter:
                if pending:
                    raise ValueError(f"{year}: importi assenti per {pending[0]}")
                pending = (chapter[1], chapter[2], title, i + 1)
            group = subtotal[1] if subtotal else "net" if net_total.fullmatch(text) else "gross" if text == "TOTALE" else None
            if group:
                _add(totals, group, {key: _money(value) for key, value in zip(FORECAST_FIELDS, values[1:], strict=True)})
                continue
            if pending:
                code, label, owner, source_page = pending
                if not chapter and text:
                    label = f"{label} {text}"
                    pending = (code, label, owner, source_page)
                if values[1] or values[2]:
                    if owner not in TITLES or not label.strip():
                        raise ValueError(f"{year}: capitolo {code} senza titolo o denominazione")
                    _add(records, code, {
                        "nome": _source_name(label), "titolo": owner, "pagina": source_page,
                        "partiteDiGiro": owner == giro,
                        **{key: _money(value) for key, value in zip(FORECAST_FIELDS, values[1:], strict=True)},
                    })
                    pending = None
    if pending:
        raise ValueError(f"{year}: ultimo capitolo senza importi")
    return records, totals


def _parse_actual(doc, year, pages):
    records = {}
    totals = {}
    title = None
    pending = None
    giro = "III" if year == 2015 else "IV"
    net_total = NET_TOTAL_2015 if year == 2015 else NET_TOTAL
    for i, left in pages:
        right = doc[i + 1]
        bounds = _header(right, ("previsioni", "accertamenti", "riscossioni", "differenze", "residui"))
        if bounds is None:
            raise ValueError(f"{year}: intestazioni del consuntivo assenti a pagina {i + 2}")
        right_rows = _rows(right, tolerance=5)
        left_rows = _rows(left, tolerance=5)
        for index, (y, words) in enumerate(left_rows):
            marker_word = next((w for w in words if w[0] >= 260 and w[4] in ("RS", "CP", "CS")), None)
            marker = marker_word[4] if marker_word else None
            text = " ".join(w[4] for w in words if marker_word is None or w[0] < marker_word[0])
            heading = TITLE.fullmatch(text)
            if heading:
                title = heading[1]
                continue
            chapter = CHAPTER.fullmatch(text)
            subtotal = TITLE_TOTAL.fullmatch(text)
            group = subtotal[1] if subtotal else "net" if net_total.fullmatch(text) else "gross" if text == "TOTALE" else None
            if chapter or group:
                if pending:
                    raise ValueError(f"{year}: righe del consuntivo incomplete per {pending['key']}")
                pending = {
                    "key": chapter[1] if chapter else group, "group": not bool(chapter),
                    "label": chapter[2] if chapter else "", "title": title, "amounts": {},
                }
                if chapter and chapter[2]:
                    first_word = chapter[2].split()[0]
                    pending["label_x"] = next((w[0] for w in words if w[4] == first_word), None)
            if not pending or not marker:
                continue
            if not chapter and not group and text and not pending["group"]:
                pending["label"] = f"{pending['label']} {text}"
            right_y, aligned = min(right_rows, key=lambda row: abs(row[0] - y))
            if abs(right_y - y) > 5.2:
                raise ValueError(f"{year}: riga {marker} non allineata per {pending['key']} a pagina {i + 2}")
            _add(pending["amounts"], marker, _cell_values(aligned, bounds))
            if marker == "CS":
                key = pending["key"]
                if set(pending["amounts"]) != {"RS", "CP", "CS"}:
                    raise ValueError(f"{year}: mancano righe RS/CP/CS per {key}: {list(pending['amounts'])}")
                rs, cp, cs = (pending["amounts"][m] for m in ("RS", "CP", "CS"))
                try:
                    item = {
                        "accertato": _money(cp[1]),
                        "incassatoCompetenza": _money(cp[2]),
                        "incassatoResidui": _money(rs[2]),
                        "incassato": _money(cs[2]),
                        "previsioneDefinitiva": _money(cp[0]),
                    }
                except ValueError as exc:
                    raise ValueError(f"{year} pagina {i + 2}, riga {key}, RS {rs}, CP {cp}, CS {cs}: {exc}") from exc
                if item["incassato"] != item["incassatoCompetenza"] + item["incassatoResidui"]:
                    if pending["group"]:
                        raise ValueError(f"{year}: incassi RS + CP non quadrano con CS per il totale {key} a pagina {i + 2}: {item}")
                    item["incassatoPubblicato"] = item["incassato"]
                    item["incassato"] = item["incassatoCompetenza"] + item["incassatoResidui"]
                if pending["group"]:
                    _add(totals, key, item)
                else:
                    owner = pending["title"]
                    if owner not in TITLES or not pending["label"].strip():
                        raise ValueError(f"{year}: capitolo {key} senza titolo o denominazione")
                    label = pending["label"]
                    label_x = pending.get("label_x")
                    previous_y = y
                    for next_y, next_words in left_rows[index + 1:]:
                        # Alcune denominazioni continuano oltre la terza riga del
                        # capitolo, con lo stesso rientro e senza valori.
                        if (
                            label_x is None
                            or next_y - previous_y > 12
                            or abs(next_words[0][0] - label_x) > 2
                            or any(w[0] >= 340 and (VALUE.fullmatch(w[4]) or w[4] in NA_PRINTED) for w in next_words)
                        ):
                            break
                        label += " " + " ".join(w[4] for w in next_words)
                        previous_y = next_y
                    _add(records, key, {
                        "nome": _source_name(label), "titolo": owner,
                        "pagina": i + 2, "paginaDenominazione": i + 1, "partiteDiGiro": owner == giro, **item,
                    })
                pending = None
    if pending:
        raise ValueError(f"{year}: ultimo capitolo o totale incompleto")
    return records, totals


def _read_income(body: bytes, year: int, actual: bool):
    with pymupdf.open(stream=body, filetype="pdf") as doc:
        cover = " ".join(doc[0].get_text().upper().split())
        expected = "CONTO CONSUNTIVO" if actual else "PROGETTO DI BILANCIO"
        if expected not in cover or not re.search(rf"FINANZIARIO\s+{year}\b", cover):
            raise ValueError(f"{year}: anno o tipo del PDF diverso dall'indice")
        pages = []
        for i in range(min(len(doc) - 1, 70)):
            page = doc[i]
            lines = [line.strip() for line in page.get_text(sort=True).splitlines() if line.strip()]
            if actual:
                section = any(re.match(r"^ENTRATA(?:\s|$)", line) for line in lines[1:5])
                headings = any("Previsioni" in line for line in lines[1:5])
            else:
                section = any("E N T R A T A" in line and "CASSA" in line for line in lines[1:4])
                headings = bool(section and _header(page, ("residui", "competenza", "cassa")))
            if section and headings:
                pages.append((i, page))
            elif pages and (not actual or i > pages[-1][0] + 1):
                break
        chapters, totals = _parse_actual(doc, year, pages) if actual else _parse_forecast(doc, year, pages)
        _reconcile(chapters, totals, year, ACTUAL_FIELDS if actual else FORECAST_FIELDS)
        return chapters, totals


def parse_income(body: bytes, year: int, actual: bool) -> dict:
    """Return one verified revenue entry per chapter code."""
    chapters, _ = _read_income(body, year, actual)
    return chapters
