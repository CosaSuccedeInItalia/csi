import unittest

from collect import discover


def row(number, title, links):
    return f"<tr><td> {number} - {title}</td><td>{links}</td></tr>"


baseline = row(
    "VIII, n. 6",
    "Progetto di bilancio interno del Senato per l’anno finanziario 2025",
    '<a href="//www.senato.it/service/PDF/PDFServer/DF/445857.pdf">Doc. VIII, n. 6</a>',
)
rendiconto = row(
    "VIII, n. 7",
    "Rendiconto delle entrate e delle spese del Senato per l&#039;anno finanziario 2025",
    '<a href="/service/PDF/PDFServer/DF/100001.pdf">Doc. VIII, n. 7</a>'
    '<a href="/service/PDF/PDFServer/BGT/100002.pdf">Doc. VIII, n. 7</a><span>Allegato</span>',
)
preventivo = row(
    "VIII, n. 8",
    "Progetto di bilancio interno del Senato per l’anno finanziario 2026",
    '<a href="/service/PDF/PDFServer/DF/100003.pdf">Doc. VIII, n. 8</a>',
)
upb = row(
    "VIII-bis, n. 4",
    "Bilancio di previsione dell’Ufficio parlamentare di bilancio per l’anno finanziario 2026",
    '<a href="/service/PDF/PDFServer/DF/446148.pdf">Doc. VIII-bis, n. 4</a>',
)


class CatalogTests(unittest.TestCase):
    def test_discovers_annual_documents_only_and_skips_annexes(self):
        documents = discover(baseline + rendiconto + preventivo + upb)
        self.assertEqual(set(documents), {"rendiconto", "preventivo"})
        self.assertEqual(documents["rendiconto"]["year"], 2025)
        self.assertTrue(documents["rendiconto"]["url"].endswith("/100001.pdf"))
        self.assertEqual(documents["preventivo"]["year"], 2026)

    def test_pending_and_unrecognized_catalogs_are_distinct(self):
        self.assertEqual(discover(baseline + upb), {})
        with self.assertRaisesRegex(ValueError, "non riconosciuto"):
            discover("<html>Abilitare JavaScript</html>")

    def test_does_not_accept_ambiguous_documents(self):
        with self.assertRaisesRegex(ValueError, "ambiguo"):
            discover(baseline + preventivo + preventivo)

    def test_rejects_non_institutional_urls(self):
        with self.assertRaisesRegex(ValueError, "URL esterno"):
            discover(baseline + preventivo.replace('href="/service', 'href="https://elsewhere.test/service'))


if __name__ == "__main__":
    unittest.main()
