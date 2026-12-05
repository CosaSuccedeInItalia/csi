"""Riclassificazione per attività pubblicata negli allegati della Camera."""

import re

import pymupdf

from income import NA_PRINTED, _rows


_EUROS = re.compile(r"(?:\d{1,3}(?:\.\d{3})+|\d+)")
_PERCENT = re.compile(r"\d+,\d{2}%")
_TITLE = "RICLASSIFICAZIONE FUNZIONALE DELLA SPESA DELLA CAMERA DEI DEPUTATI"


def _activity_rows(page):
    text_rows = _rows(page, tolerance=3)
    headings = {word[4]: word for _, words in text_rows for word in words
                if word[4] in ("Incidenza", "Consuntivo")}
    if set(headings) != {"Incidenza", "Consuntivo"}:
        raise ValueError("intestazioni della riclassificazione funzionale incomplete")
    consuntivo = headings["Consuntivo"]
    incidenza = headings["Incidenza"]
    preventivo = next((w for y, ws in text_rows for w in ws
                       if abs(y - consuntivo[1]) <= 3 and w[4] == "Preventivo"), None)
    if preventivo is None or not preventivo[2] < consuntivo[0] < consuntivo[2] < incidenza[0]:
        raise ValueError("ordine delle colonne di previsione e impegni non verificato")

    limits = sorted({rect.y0 for drawing in page.get_drawings() if (rect := drawing["rect"]).height < 1
                     and rect.y0 > consuntivo[3] and rect.x0 < preventivo[0] and rect.x1 > incidenza[2]
                     and rect.width >= page.rect.width / 2})
    boundaries = [(left[0] + left[2] + right[0] + right[2]) / 4
                  for left, right in ((preventivo, consuntivo), (consuntivo, incidenza))]
    for top, bottom in zip(limits, limits[1:]):
        lines = [[w for w in words if top <= w[1] < bottom] for _, words in text_rows]
        words = sorted((w for line in lines for w in line), key=lambda word: word[0])
        if len(words) < 4:
            raise ValueError("riga della riclassificazione senza etichetta e tre valori")
        forecast, actual, ratio = words[-3:]
        if not (forecast[2] < boundaries[0] < actual[0] < actual[2] < boundaries[1] < ratio[0]):
            raise ValueError("valori della riclassificazione fuori dalle colonne attese")
        if not _EUROS.fullmatch(forecast[4]) or not _PERCENT.fullmatch(ratio[4]):
            raise ValueError("stanziamento o incidenza non riconosciuti")
        planned = int(forecast[4].replace(".", ""))
        percentage = int(ratio[4][:-1].replace(",", ""))
        if actual[4] in NA_PRINTED and percentage == 0:
            committed = 0
        elif _EUROS.fullmatch(actual[4]):
            committed = int(actual[4].replace(".", ""))
        else:
            raise ValueError("impegno non riconosciuto")
        # 0,005 punti percentuali per l'incidenza, 0,50 euro per ciascun importo.
        if planned <= 0 or 2 * abs(percentage * planned - 10_000 * committed) > planned + percentage + 10_001:
            raise ValueError("incidenza non coerente con gli importi stampati")

        label = "\n".join(" ".join(w[4] for w in line if w[0] < forecast[0]) for line in lines if line)
        label = re.sub(r"(?<=\w)-\n(?=\w)", "", label)
        label = " ".join(label.replace("Attivita`", "Attività").split())
        if not label:
            raise ValueError("riga della riclassificazione senza attività")
        yield label, {"stanziamenti": planned, "impegni": committed}
        if label == "Totale":
            break


def parse_functional_spend(body, year, url, expected_forecast=None, expected_commitments=None):
    """Stanziamenti iniziali e impegni dei titoli I–III, in euro interi come nel PDF."""
    with pymupdf.open(stream=body, filetype="pdf") as doc:
        for page in doc:
            content = " ".join(page.get_text().upper().split())
            if _TITLE in content and f"CONFRONTO TRA PREVENTIVO E CONSUNTIVO {year}" in content:
                figures = list(_activity_rows(page))
                source_page = page.number + 1
                break
        else:
            raise ValueError(f"{year}: prospetto di confronto della riclassificazione funzionale assente")

    if len(figures) < 2 or figures[-1][0] != "Totale" or len(set(label for label, _ in figures)) != len(figures):
        raise ValueError(f"{year}: attività duplicate o totale ufficiale assente (p. {source_page})")
    totals = figures[-1][1]
    rows = [{"attivita": label, **amounts} for label, amounts in figures[:-1]]
    rounding = {key: sum(row[key] for row in rows) - amount for key, amount in totals.items()}
    if any(2 * abs(delta) > len(rows) + 1 for delta in rounding.values()):
        raise ValueError(f"{year}: somma delle attività non conciliabile con l'arrotondamento (p. {source_page})")
    for key, expected in (("stanziamenti", expected_forecast), ("impegni", expected_commitments)):
        if expected is not None and abs(100 * totals[key] - expected) > 50:
            raise ValueError(f"{year}: totale {key} non riconciliato con i titoli I–III (p. {source_page})")

    return {
        "fonte": {"url": url, "pagina": source_page},
        "righe": rows,
        "totali": totals,
        "unita": "euro_arrotondati",
        "scostamentiArrotondamento": rounding,
    }
