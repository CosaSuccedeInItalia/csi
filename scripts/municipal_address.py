"""Normalize Italian civic addresses for matching across open datasets."""

from functools import lru_cache
import re
import unicodedata


HOUSE_SUFFIX = r"bis|ter|quater|[a-z]"
HOUSE_NUMBER = rf"\d{{1,4}}(?:\s*/?\s*(?:{HOUSE_SUFFIX}))?"
ADDRESS = re.compile(
    rf"(.+?)[,\s]+(?:n(?:[.°º]\s*|\s+))?({HOUSE_NUMBER})\s*$", re.IGNORECASE
)
STREET_PREFIXES = (
    (r"^(?:v\.|via\.)\s+", "via "),
    (r"^v\.?le\.?\s+", "viale "),
    (r"^(?:p\.|p\.?zza\.?|p\.?za\.?)\s+", "piazza "),
    (r"^p\.?le\.?\s+", "piazzale "),
    (r"^c\.?so\.?\s+", "corso "),
    (r"^v\.?lo\.?\s+", "vicolo "),
    (r"^loc\.?\s+", "localita "),
    (r"^fraz\.?\s+", "frazione "),
)

# Roma Capitale uses both forms for the Municipio I offices.
# https://www.comune.roma.it/web/it/municipio-i-uffici-e-contatti.page
MUNICIPAL_STREET_ALIASES = {
    ("058091", "via petroselli"): "via luigi petroselli",
}


@lru_cache(maxsize=131_072)
def street_key(street):
    street = unicodedata.normalize("NFKD", street.strip().casefold())
    street = "".join(char for char in street if not unicodedata.combining(char))
    for pattern, replacement in STREET_PREFIXES:
        street = re.sub(pattern, replacement, street)
    return " ".join(re.sub(r"[^\w\s]", " ", street).split())


def address_key(street, house_number):
    house_number = house_number.strip().casefold()
    if not re.fullmatch(HOUSE_NUMBER, house_number):
        return None
    match = re.fullmatch(rf"(\d+)\s*/?\s*({HOUSE_SUFFIX})?", house_number)
    number, suffix = match.groups()
    street = street_key(street)
    if not street:
        return None
    return street, str(int(number)) + (suffix or "")


def office_address_key(address):
    address = re.sub(r"\s+-\s*$", "", address.strip()).rstrip(", ")
    match = ADDRESS.fullmatch(address)
    return address_key(*match.groups()) if match else None


def municipal_civic_key(code, address):
    key = office_address_key(address)
    if key is None:
        return None
    street, number = key
    return MUNICIPAL_STREET_ALIASES.get((code, street), street), number


def office_lookup_key(office, code=None):
    key = municipal_civic_key(code, office["address"])
    if key or office["category"] != "sede-comunale":
        return key
    street = re.sub(r"[\s,]+s\.?n\.?c\.?$", "", office["address"].strip(), flags=re.I)
    street = street_key(street)
    return (street, None) if street else None
