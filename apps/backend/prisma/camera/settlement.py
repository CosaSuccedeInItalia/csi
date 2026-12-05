"""Saldi di fine esercizio della Camera dai prospetti annuali Doc. VIII."""

import re

import pymupdf

from income import NET_TOTAL, _cell_values, _header, _money, _rows


_ACTUAL_HEADERS = {
    "entrata": ("previsioni", "accertamenti", "riscossioni", "differenze", "residui"),
    "spesa": ("previsioni", "impegni", "pagamenti", "differenze", "residui"),
}
_VALUE = r"(?:\d{1,3}(?:\.\d{3})+|\d+),\d{2}"


def _labelled_amount(page, label):
    line_pattern = rf"^\s*{label}\s+([−-]?{_VALUE}|\({_VALUE}\))\s*$"
    printed = re.findall(line_pattern, page.get_text(sort=True), re.I | re.M)
    return [_money(f"-{value[1:-1]}" if value.startswith("(") else value) for value in printed]


def _section(page):
    words = [word[4].lower() for word in page.get_text("words") if word[1] < page.rect.height * 0.21]
    if {"previsioni", "iniziali", "variazioni"}.issubset(words):
        return next((name for name in _ACTUAL_HEADERS if name in words), None)
    return None


def parse_opening_cash(body):
    """Voce di cassa, non un capitolo di entrata né un accertamento."""
    matches = []
    with pymupdf.open(stream=body, filetype="pdf") as doc:
        for page in doc:
            if not _header(page, ("residui", "competenza", "cassa")):
                continue
            words = [word[4].lower() for word in page.get_text("words") if word[1] < page.rect.height * 0.21]
            if "entrata" not in "".join(words):
                continue
            matches.extend((amount, page.number + 1) for amount in _labelled_amount(page, "Fondo cassa iniziale"))
    if len(matches) != 1:
        raise ValueError(f"Attesa una riga di fondo cassa iniziale nel preventivo, trovate {len(matches)}")
    amount, page = matches[0]
    return {"fondoCassaIniziale": amount, "paginaFondoCassaIniziale": page}


def _values(cells, indexes):
    return [_money(re.sub(r"^([-−–])\s+", "-", cells[index])) for index in indexes]


def _document_totals(doc, year):
    totals = {}
    initial = {}
    for left in doc:
        section = _section(left)
        if not section:
            continue
        if section == "entrata":
            for key, label in (("cash", "Fondo cassa iniziale"), ("surplus", "Avanzo di amministrazione iniziale")):
                for amount in _labelled_amount(left, label):
                    if key in initial:
                        raise ValueError(f"{year}: stock iniziale ripetuto: {label}")
                    initial[key] = (amount, left.number + 1)

        rows = _rows(left, tolerance=5)
        for start, (_, words) in enumerate(rows):
            marker = next((word for word in words if word[4] == "RS" and word[0] > 260), None)
            if not marker:
                continue
            label = " ".join(word[4] for word in words if word[0] < marker[0])
            scope = "gross" if label == "TOTALE" else "net" if section == "spesa" and NET_TOTAL.fullmatch(label) else None
            if scope is None:
                continue
            key = (section, scope)
            if key in totals or left.number + 1 >= len(doc) or start + 2 >= len(rows):
                raise ValueError(f"{year}: righe incomplete o duplicate per {key}")
            right = doc[left.number + 1]
            bounds = _header(right, _ACTUAL_HEADERS[section])
            if bounds is None and section == "spesa":
                bounds = _header(right, _ACTUAL_HEADERS["entrata"])
            if bounds is None:
                raise ValueError(f"{year}: intestazioni mancanti a pagina {right.number + 1}")
            aligned = _rows(right, tolerance=5)
            figures = {}
            for (row_y, row_words), expected in zip(rows[start:start + 3], ("RS", "CP", "CS"), strict=True):
                match_y, match_words = min(aligned, key=lambda item: abs(item[0] - row_y))
                if abs(match_y - row_y) > 5.2 or not any(word[4] == expected for word in row_words):
                    raise ValueError(f"{year}: totale {key} {expected} non allineato a pagina {right.number + 1}")
                figures[expected] = _cell_values(match_words, bounds)
            totals[key] = (figures, right.number + 1)
        if ("spesa", "gross") in totals:
            break
    if set(totals) != {("entrata", "gross"), ("spesa", "gross"), ("spesa", "net")} or set(initial) != {"cash", "surplus"}:
        raise ValueError(f"{year}: prospetti o stock iniziali mancanti per determinare la chiusura")
    return initial, totals


def _gross(figures, year, page):
    definitive_rs, amount_rs, cash_rs, variance_rs, residual_rs = _values(figures["RS"], (0, 1, 2, 3, 4))
    amount_cp, cash_cp, residual_cp = _values(figures["CP"], (1, 2, 4))
    cash_cs, = _values(figures["CS"], (2,))
    if amount_rs - cash_rs != residual_rs or amount_cp - cash_cp != residual_cp or cash_rs + cash_cp != cash_cs:
        raise ValueError(f"{year}: accertamenti o impegni, cassa e residui non quadrano (p. {page})")
    canceled = definitive_rs - amount_rs
    if canceled < 0 or canceled != abs(variance_rs):
        raise ValueError(f"{year}: cancellazioni pregresse non riconciliate (p. {page})")
    return amount_cp, cash_cs, canceled, residual_cp, residual_rs + residual_cp


def _official_summary(doc, year, before):
    heading = rf"(?im)^\s*Avanzo di amministrazione accertato alla chiusura dell['’]esercizio {year}\s*$"
    labels = {
        "opening": r"(?:a\s+)?Avanzo di amministrazione iniziale",
        "final": r"Avanzo di amministrazione finale(?:\s+\([^\n]*\))?",
        "assessed": r"(?:b\s+)?Entrate accertate",
        "committed": r"(?:c\s+)?Spese impegnate",
        "result": rf"(?:d\s+)?Risultato della gestione di competenza {year}(?:\s+\([^\n]*\))?",
    }
    for i in range(before):
        page = doc[i]
        if re.search(heading, page.get_text(sort=True)):
            return page.number + 1, {key: _labelled_amount(page, label) for key, label in labels.items()}
    return None, {}


def parse_settlement(body, year, url, expected_commitments=None, expected_paid=None):
    """Stock separati dai flussi; residui generali includono le partite di giro."""
    with pymupdf.open(stream=body, filetype="pdf") as doc:
        initial, totals = _document_totals(doc, year)
        summary_page, summary = _official_summary(doc, year, initial["surplus"][1] - 1)
    revenue, revenue_page = totals[("entrata", "gross")]
    expense, expense_page = totals[("spesa", "gross")]
    net, net_page = totals[("spesa", "net")]
    opening_cash, cash_page = initial["cash"]
    opening_surplus, surplus_page = initial["surplus"]

    assessed, collected, canceled_assets, new_assets, final_assets = _gross(revenue, year, revenue_page)
    committed, paid, canceled_liabilities, new_liabilities, final_liabilities = _gross(expense, year, expense_page)
    net_definitive, net_committed, economies = _values(net["CP"], (0, 1, 3))
    net_paid, = _values(net["CS"], (2,))
    if (net_definitive - net_committed != economies
            or (expected_commitments is not None and net_committed != expected_commitments)
            or (expected_paid is not None and net_paid != expected_paid)):
        raise ValueError(f"{year}: economie, impegni e pagato I–III non riconciliati (p. {net_page})")

    result = assessed - committed
    final = opening_surplus + result + canceled_liabilities - canceled_assets
    closing_cash = opening_cash + collected - paid
    if final != closing_cash + final_assets - final_liabilities:
        raise ValueError(f"{year}: avanzo finale non riconciliato con cassa e residui")

    expected = {"opening": opening_surplus, "final": final, "assessed": assessed, "committed": -committed, "result": result}
    for key, values in summary.items():
        if values and values != [expected[key]]:
            raise ValueError(f"{year}: importi non riconciliati con la tabella di sintesi (p. {summary_page})")
    opening_pages = [summary_page, surplus_page] if summary.get("opening") else [surplus_page]
    final_pages = [expense_page, revenue_page, cash_page, surplus_page]
    if summary.get("final"):
        final_pages.insert(0, summary_page)
    result_pages = [expense_page, revenue_page]
    if summary.get("result") or (summary.get("assessed") and summary.get("committed")):
        result_pages.insert(0, summary_page)

    measures = {
        "avanzoAmministrazioneIniziale": (opening_surplus, opening_pages),
        "avanzoAmministrazioneFinale": (final, final_pages),
        "risultatoCompetenza": (result, result_pages),
        "residuiAttiviPregressiCancellati": (canceled_assets, [revenue_page]),
        "residuiPassiviPregressiCancellati": (canceled_liabilities, [expense_page]),
        "economieStanziamenti": (economies, [net_page]),
        "residuiAttiviNuovi": (new_assets, [revenue_page]),
        "residuiPassiviNuovi": (new_liabilities, [expense_page]),
        "residuiAttiviFinali": (final_assets, [revenue_page]),
        "residuiPassiviFinali": (final_liabilities, [expense_page]),
        "fondoCassaFinale": (closing_cash, [cash_page, revenue_page, expense_page]),
        "pagamentiComplessivi": (paid, [expense_page]),
    }
    result = {
        **{field: amount for field, (amount, _) in measures.items()},
        "fonti": {
            field: {"url": url, "pagina": pages[0], **({"pagine": list(dict.fromkeys(pages))} if len(pages) > 1 else {})}
            for field, (_, pages) in measures.items()
        },
    }
    if year == 2024 and expense_page == 55 and url.lower().endswith("/leg19/lavori/documentiparlamentari/indiceetesti/008/005/intero.pdf"):
        result["fonti"]["pagamentiComplessivi"]["pagine"] = [53, expense_page]
    return result
