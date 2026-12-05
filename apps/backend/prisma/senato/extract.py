"""Extract and reconcile the annual chapter tables of a Doc. VIII PDF."""

import re
from collections import defaultdict
from decimal import Decimal

import pymupdf


MONEY = re.compile(r"(?<![\d.,])[−-]?(?:\d{1,3}(?:\.\d{3})+|\d+),\d{2}(?![\d.,])")
CHAPTER_TOTAL = re.compile(r"^totale\s+capitolo\s+(\d+)[.,](\d+)(?![.\d])", re.I)
TITLE_TOTAL = re.compile(r"^totale\s+titolo\s+(III|II|I)\b", re.I)
CHAPTER_HEADING = re.compile(
    r"^(?:cap\.?\s*(?:[ES]\.)?|[ES]\.)(\d+)[.,](\d+)(?![.\d]\d)(?:\.(?!\d))?"
    r"(?=\s|[-–—�]|$)\s*[-–—�]?\s*(.*)$",
    re.I,
)
TABLE_START = {
    "entrate": re.compile(r"^titolo\s+I\s*[-–—�]\s*entrate\b", re.I),
    "spese": re.compile(r"^titolo\s+I\s*[-–—�]\s*spese\s+correnti\b", re.I),
}
TABLE_END = re.compile(r"^(?:allegato\s+\w|(?:entrate|spese)?\s*[-–—�]?\s*riepilogo\s+per\s+titoli)", re.I)
ARTICLES = re.compile(r"^(?:[ES]\.)?\d+[.,]\d+[.,]\d+", re.I)
TYPES = {
    "entrate": {1: "entrata_effettiva", 2: "entrata_effettiva", 3: "partita_di_giro"},
    "spese": {1: "spesa_corrente", 2: "spesa_capitale", 3: "partita_di_giro"},
}
KINDS = {
    "preventivo": "progetto di bilancio interno del senato",
    "rendiconto": "rendiconto delle entrate e delle spese del senato",
}


def _cents(text):
    return tuple(
        int(Decimal(value.replace("−", "-").replace(".", "").replace(",", ".")) * 100)
        for value in MONEY.findall(text)
    )


def _code(groups):
    title, chapter = map(int, groups)
    return f"{title}.{chapter:02}" if chapter == 0 else f"{title}.{chapter}"


def _label_fragment(text):
    return (
        any(char.isalpha() for char in text)
        and not MONEY.search(text)
        and not ARTICLES.match(text)
        and not CHAPTER_HEADING.match(text)
        and not re.match(r"^(?:totale|titolo|sezione|[ES]\.|allegato|somme|note)\b", text, re.I)
    )


def _labels(direction, doc, lines):
    labels = {}
    for page in dict.fromkeys(page for page, _ in lines):
        text_rows = [
            row["spans"]
            for block in doc[page - 1].get_text("dict", flags=pymupdf.TEXTFLAGS_TEXT)["blocks"]
            for row in block.get("lines", [])
        ]
        text_rows.sort(key=lambda row: (row[0]["bbox"][1], row[0]["bbox"][0]))
        for row in text_rows:
            span = row[0]
            row_text = "".join(fragment["text"] for fragment in row).strip()
            heading = CHAPTER_HEADING.fullmatch(row_text)
            if not heading:
                continue
            prefix = re.match(r"^(?:cap\.?\s*)?([ES])\.", row_text, re.I)
            if prefix and prefix[1].upper() != direction[0].upper():
                continue
            code = _code(heading.groups()[:2])
            if code.startswith("0."):
                continue
            rest = heading[3].strip()
            x0, y0, x1, _ = span["bbox"]
            fragments = [(y0, x0, rest)] if rest else []
            previous_y = y0
            for nearby_row in text_rows:
                nearby = nearby_row[0]
                if nearby_row is row or not (
                    nearby["font"] == span["font"] or nearby["flags"] & pymupdf.TEXT_FONT_BOLD
                ):
                    continue
                x, y, _, _ = nearby["bbox"]
                text = "".join(fragment["text"] for fragment in nearby_row).strip()
                if (
                    abs(nearby["size"] - span["size"]) > 0.1
                    or not (y0 < y <= previous_y + 1.35 * span["size"] if rest
                            else y0 - 1.15 * span["size"] <= y <= max(y0, previous_y) + 1.35 * span["size"])
                    or x < (x0 - 30 if rest else x1)
                    or not _label_fragment(text)
                ):
                    continue
                fragments.append((y, x, text))
                previous_y = y
            description = []
            for _, _, fragment in sorted(fragments):
                clean = " ".join(fragment.split())
                if clean not in " ".join(description):
                    description.append(clean)
            label = " ".join(description)
            if label and labels.setdefault(code, label) != label:
                raise ValueError(f"Denominazioni discordanti per il capitolo {code}")
    return labels


def _partition(lines):
    sections = {}
    for direction, pattern in TABLE_START.items():
        start = next((index for index, (_, line) in enumerate(lines) if pattern.match(line)), None)
        if start is None:
            raise ValueError(f"Intestazione del prospetto {direction} non riconosciuta")
        # Keep the lead-in to the revenue table for the opening cash balance.
        if direction == "entrate":
            page = lines[start][0]
            start = next(index for index, (number, _) in enumerate(lines) if number == page)
        end = next(
            (
                index
                for index in range(start + 1, len(lines))
                if TABLE_END.match(lines[index][1])
                or (direction == "entrate" and TABLE_START["spese"].match(lines[index][1]))
            ),
            len(lines),
        )
        sections[direction] = lines[start:end]
    return sections


def _validate_headers(doc, sections, forecast, year):
    """Verify which accounting measure is printed above each amount column."""
    for direction, lines in sections.items():
        pages = list(dict.fromkeys(page for page, _ in lines))
        for index, page_no in enumerate(pages):
            page = doc[page_no - 1]
            width, height = page.rect.width, page.rect.height
            words = [
                (word.casefold().strip(".,:()"), (x0 + x1) / 2, (y0 + y1) / 2)
                for x0, y0, x1, y1, word, *_ in page.get_text("words")
                if x0 >= width * 0.49 and y0 < height * 0.38
            ]

            def close_to(label, x, y):
                return any(
                    word == label and abs(other_x - x) <= width * 0.12
                    and abs(other_y - y) <= height * 0.04
                    for word, other_x, other_y in words
                )

            if forecast:
                exercises = [(x, y) for word, x, y in words if word == "esercizio"]
                if not index or exercises:
                    if len(exercises) != 1 or not close_to(str(year), *exercises[0]):
                        raise ValueError(f"Colonna dell'esercizio {year} non riconosciuta a pagina {page_no}")
                continue

            amount_label = "entrate" if direction == "entrate" else "spese"
            estimates = [
                (x, y)
                for word, x, y in words
                if word == "definitive" and close_to("previsioni", x, y) and close_to("bilancio", x, y)
            ]
            actuals = [(x, y) for word, x, y in words if word == "somme" and close_to(amount_label, x, y)]
            if index and not estimates and not actuals:
                continue
            if (
                len(estimates) != 1
                or len(actuals) != 1
                or abs(estimates[0][1] - actuals[0][1]) > height * 0.04
                or not estimates[0][0] + width * 0.04 < actuals[0][0]
            ):
                raise ValueError(
                    f"Intestazioni non riconosciute o invertite nel prospetto {direction} a pagina {page_no}"
                )


def _one_total(lines, pattern, columns):
    matches = [
        (page, values)
        for index, (page, line) in enumerate(lines)
        if re.search(pattern, line, re.I)
        for values in [_row_values(lines, index)]
    ]
    if not matches:
        return None
    if len(matches) != 1 or len(matches[0][1]) != columns:
        raise ValueError(f"Totale ambiguo oppure colonne non riconosciute: {pattern}")
    return matches[0]


def _row_values(lines, index, start=0):
    page, line = lines[index]
    values = _cents(line[start:])
    if not values and index + 1 < len(lines):
        following_page, following_line = lines[index + 1]
        if following_page == page and MONEY.match(following_line):
            values = _cents(following_line)
    return values


def _chapters(direction, doc, lines, keys, url):
    headings = _labels(direction, doc, lines)
    found = {}
    totals = {}
    sums = defaultdict(lambda: [0] * len(keys))
    for index, (page, line) in enumerate(lines):
        chapter = CHAPTER_TOTAL.match(line)
        heading = TITLE_TOTAL.match(line)
        if chapter and not re.search(r"\bal netto\b", line, re.I):
            number = _code(chapter.groups())
            title = int(chapter[1])
            values = _row_values(lines, index, chapter.end())
            if title not in TYPES[direction] or len(values) != len(keys) or number in found:
                raise ValueError(f"Importo o capitolo {direction} {number} ambiguo (pagina {page})")
            label = headings.get(number)
            if not label:
                raise ValueError(f"Denominazione del capitolo {direction} {number} non riconosciuta")
            found[number] = {
                "codice": number,
                "denominazione": label,
                "tipo": TYPES[direction][title],
                **dict(zip(keys, values, strict=True)),
                "fonte": {"url": url, "pagina_pdf": page},
            }
            sums[title] = [left + right for left, right in zip(sums[title], values, strict=True)]
        elif heading or re.match(r"^totale\s+partite\s+di\s+giro\b", line, re.I):
            title = len(heading[1]) if heading else 3
            values = _row_values(lines, index)
            if len(values) != len(keys) or title in totals:
                raise ValueError(f"Totale {direction} del titolo {title} ambiguo (pagina {page})")
            totals[title] = [*values]
    if not {1, 2}.issubset(totals) or totals != dict(sums):
        raise ValueError(f"Capitoli {direction} e totali di titolo non quadrano")
    # A zero-valued chapter still belongs to the document and must be imported.
    # Ignore the opening balance, which is not an ordinary forecast chapter.
    unaccounted = {
        code
        for code, label in headings.items()
        if code not in found
        and not (code == "1.00" and direction == "entrate")
        and not re.fullmatch(r"capitolo soppresso[.]?", label, re.I)
    }
    if unaccounted:
        raise ValueError(f"Totale assente per uno o più capitoli {direction}: {sorted(unaccounted)}")
    return list(found.values()), totals


def _aggregates(sections, totals, forecast, url):
    count = 1 if forecast else 2
    income = sections["entrate"]
    spending = sections["spese"]
    sums = {
        direction: sum(title[-1] for number, title in group.items() if number in (1, 2))
        for direction, group in totals.items()
    }
    prefix = "preventivo_iniziale_" if forecast else ""
    quadrature = {
        f"{prefix}entrate_effettive_centesimi": sums["entrate"],
        **{
            f"partite_giro_{direction}_centesimi": group[3][-1]
            for direction, group in totals.items()
            if 3 in group
        },
    }
    sources = {}
    opening = _one_total(
        income, r"^(?:totale\s+fondo iniziale di cassa|0[.]1\s+0[.]1\s*[-–—]\s*fondo iniziale di cassa)", count
    )
    effective_income = _one_total(income, r"^entrate effettive\s*\(titoli\s+I\s+e\s+II\)", count)
    if effective_income and effective_income[1][-1] != sums["entrate"]:
        raise ValueError("Il totale pubblicato delle entrate non quadra con i titoli I e II")
    if opening:
        quadrature["fondo_cassa_iniziale_centesimi"] = opening[1][-1]
        quadrature["entrate_con_fondo_centesimi"] = opening[1][-1] + sums["entrate"]
        sources["fondo_cassa_iniziale_centesimi"] = {"url": url, "pagina_pdf": opening[0]}
    if all(3 in group for group in totals.values()) and not forecast:
        quadrature["scarto_partite_giro_centesimi"] = (
            quadrature["partite_giro_entrate_centesimi"] - quadrature["partite_giro_spese_centesimi"]
        )

    gross_pattern = r"^totale\s+spese\s+(?:al\s+lordo\s+dei\s+risparmi|\(titoli\s+I\s+e\s+II\))"
    net_pattern = (
        r"^(?:sezione\s+C\)\s*[-–—�]?\s*)?totale\s+spese\s+(?:\(al\s+netto|al\s+netto)"
        if forecast
        else r"^(?:sezione\s+C\)\s*[-–—�]?\s*)?totale\s+spese\s+\(titoli\s+I\s+e\s+II\)\s+al"
    )
    gross = _one_total(spending, gross_pattern, count) if forecast else None
    net = _one_total(spending, net_pattern, count)
    net_index = next(
        (index for index, (_, line) in enumerate(spending) if re.search(net_pattern, line, re.I)),
        None,
    )
    if not forecast and net_index is not None:
        net_label = " ".join(line for _, line in spending[net_index:net_index + 4])
        if not re.search(r"\bnetto\s+dei\s+risparmi\b", net_label, re.I):
            raise ValueError("Il prospetto non identifica il totale come spesa al netto dei risparmi")
    gross_amount = sums["spese"]
    if gross and gross[1][-1] != gross_amount:
        raise ValueError("Il totale lordo pubblicato non quadra con i titoli di spesa I e II")
    if net and not 0 <= net[1][-1] <= gross_amount:
        raise ValueError("Il totale netto pubblicato supera la spesa lorda")
    if forecast:
        quadrature["preventivo_iniziale_spese_titoli_1_2_centesimi"] = gross_amount
        if net:
            quadrature["preventivo_netto_spese_titoli_1_2_centesimi"] = net[1][-1]
            quadrature["risparmi_centesimi"] = gross_amount - net[1][-1]
            sources["preventivo_netto_spese_titoli_1_2_centesimi"] = {"url": url, "pagina_pdf": net[0]}
        if gross:
            sources["preventivo_iniziale_spese_titoli_1_2_centesimi"] = {"url": url, "pagina_pdf": gross[0]}
    else:
        quadrature.update({
            "spese_correnti_centesimi": totals["spese"][1][-1],
            "spese_capitale_centesimi": totals["spese"][2][-1],
            "consuntivo_spese_titoli_1_2_centesimi": gross_amount,
        })
        if net:
            net_page, net_values = net
            net_amount = net_values[-1]
            quadrature["spese_effettive_con_accantonamenti_centesimi"] = net_amount
            quadrature["spese_nette_risparmi_centesimi"] = net_amount
            quadrature["risparmi_centesimi"] = gross_amount - net_amount
            sources["spese_nette_risparmi_centesimi"] = {"url": url, "pagina_pdf": net_page}
            total_i_ii = spending[net_index:]
            accantonate = _one_total(total_i_ii, r"^somme\s+accantonate\b", 1)
            pagate = _one_total(total_i_ii, r"^somme\s+effettivamente\s+erogate\b", 1)
            if accantonate and pagate:
                accantonate_page, (reserve,) = accantonate
                paid_page, (paid,) = pagate
                if reserve + paid != net_amount or min(reserve, paid) < 0:
                    raise ValueError("Somme erogate e accantonamenti non quadrano con la spesa netta")
                quadrature["somme_accantonate_centesimi"] = reserve
                quadrature["accantonamenti_centesimi"] = reserve
                quadrature["somme_effettivamente_erogate_centesimi"] = paid
                sources["somme_accantonate_centesimi"] = {"url": url, "pagina_pdf": accantonate_page}
                sources["somme_effettivamente_erogate_centesimi"] = {"url": url, "pagina_pdf": paid_page}
    return quadrature, sources


def extract(raw: bytes, kind: str, year: int, url: str) -> dict:
    if kind not in KINDS or not raw.startswith(b"%PDF-"):
        raise ValueError("Tipo di documento o contenuto PDF non valido")
    with pymupdf.open(stream=raw, filetype="pdf") as doc:
        cover = re.sub(r"[^a-z0-9]+", " ", doc[0].get_text(sort=True).casefold())
        if not re.search(r"\bdoc\s+viii\s+n\s+\d+\b", cover) or not re.search(
            rf"\b{KINDS[kind]}\s+per\s+l\s*anno\s+finanziario\s+{year}\b", cover
        ):
            raise ValueError("La copertina non conferma un Doc. VIII del Senato per tipo e anno richiesti")

        pages = [
            (number, text.strip())
            for number, page in enumerate(doc, 1)
            for text in page.get_text(sort=True).splitlines()
            if text.strip()
        ]
        sections = _partition(pages)
        forecast = kind == "preventivo"
        _validate_headers(doc, sections, forecast, year)
        keys = (
            ("previsione_iniziale_centesimi",)
            if forecast
            else ("previsione_definitiva_centesimi", "consuntivo_centesimi")
        )
        chapters = {}
        totals = {}
        for direction, lines in sections.items():
            chapters[direction], totals[direction] = _chapters(direction, doc, lines, keys, url)
        quadrature, sources = _aggregates(sections, totals, forecast, url)

    return {
        "capitoli": chapters,
        "articoli": [],
        "quadrature_generali": quadrature,
        "fonti_quadrature": sources,
    }
