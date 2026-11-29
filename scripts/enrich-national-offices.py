"""Add strictly identified IPA offices and exact ANNCSU points to a local bundle."""
import argparse
import collections
import csv
import hashlib
import io
import json
import re
import shutil
import tempfile
import zipfile
from pathlib import Path
from shapely.geometry import Point, shape

parser=argparse.ArgumentParser()
parser.add_argument("--base",type=Path,required=True)
parser.add_argument("--ipa-uo",type=Path,required=True)
parser.add_argument("--anncsu-zip",type=Path,required=True)
parser.add_argument("--output",type=Path,required=True)
args=parser.parse_args()
if args.output.exists(): raise SystemExit("Output already exists")
if not zipfile.is_zipfile(args.anncsu_zip): raise SystemExit("ANNCSU input is not ZIP")
def norm(value):
    return re.sub(r"\s+"," ",value.strip()).casefold()
def address_key(value):
    m=re.fullmatch(r"\s*(.+?)[,\s]+(?:n[.°º]?\s*)?(\d+)\s*",value,re.I)
    if not m:return None
    return norm(m.group(1).strip(" ,")),str(int(m.group(2)))
index={}
for file in args.base.glob("[0-9][0-9][0-9][0-9][0-9][0-9].json"):
    data=json.loads(file.read_text(encoding="utf8"))
    for office in data["offices"]:
        if office["category"]=="sede-comunale":
            index[office["id"].removeprefix("ipa-")]=data["istatCode"]
selected=collections.defaultdict(list)
counts=collections.Counter()
seen=set()
with args.ipa_uo.open(encoding="utf-8-sig",newline="") as f:
    for row in csv.DictReader(f):
        code=index.get(row["Codice_IPA"])
        if not code:continue
        title=row["Descrizione_uo"].strip()
        address=row["Indirizzo"].strip()
        unit=row["Codice_uni_uo"].strip()
        if not title or not address or not unit:counts["uo_campi_mancanti"]+=1;continue
        if row["Codice_comune_ISTAT"].strip()!=code:counts["uo_comune_diverso"]+=1;continue
        if not re.search(r"\b(anagrafe|anagrafici|anagrafico|municipio|urp|relazioni con il pubblico|sportello al cittadino)\b",title,re.I):
            counts["uo_fuori_selezione"]+=1;continue
        if re.search(r"fattur|e.?fatt|transizione|responsabile|digitale|virtual",title,re.I):
            counts["uo_esclusi_virtuali"]+=1;continue
        category = "anagrafe" if re.search(r"\banagraf", title, re.I) else "ufficio"
        if category == "anagrafe":
            display_name = "Ufficio anagrafe"
        elif re.search(r"\burp\b|relazioni con il pubblico", title, re.I):
            display_name = "Ufficio relazioni con il pubblico"
        elif re.search(r"sportello al cittadino", title, re.I):
            display_name = "Sportello al cittadino"
        else:
            display_name = "Ufficio municipale"
        key=(code,display_name,norm(address))
        if key in seen:counts["uo_duplicati"]+=1;continue
        seen.add(key)
        office={"id":"ipa-uo-"+unit,"name":display_name,"category":category,"address":address,"sourceId":"agid-ipa-uo"}
        selected[code].append(office)
        counts["uffici_aggiunti"]+=1
targets=collections.defaultdict(list)
for file in args.base.glob("[0-9][0-9][0-9][0-9][0-9][0-9].json"):
    data=json.loads(file.read_text(encoding="utf8"))
    for office in data["offices"]+selected[data["istatCode"]]:
        key=address_key(office["address"])
        if key:targets[(data["istatCode"],*key)]
with zipfile.ZipFile(args.anncsu_zip) as z:
    for member in z.namelist():
        if not member.lower().endswith(".csv"):continue
        with z.open(member) as binary:
            stream=io.TextIOWrapper(binary,encoding="utf-8-sig",newline="")
            for row in csv.DictReader(stream,delimiter=";"):
                code=(row.get("CODICE_ISTAT") or "").strip().zfill(6)
                if any((row.get(k) or "").strip() for k in ("ESPONENTE","SPECIFICITA","METRICO","PROGRESSIVO_SNC")):continue
                civic=(row.get("CIVICO") or "").strip()
                if not civic.isdigit():continue
                key=(code,norm(row.get("ODONIMO") or ""),str(int(civic)))
                if key not in targets:continue
                coordinate=None
                try:
                    lon=float(row["COORD_X_COMUNE"].replace(",","."))
                    lat=float(row["COORD_Y_COMUNE"].replace(",","."))
                    if 6<=lon<=19 and 35<=lat<=48:coordinate=(lon,lat)
                except (ValueError,TypeError,KeyError):pass
                targets[key].append(coordinate)
ipa_source={"id":"agid-ipa-uo","kind":"offices","name":"AgID – IPA Unità Organizzative","url":"https://indicepa.gov.it/ipa-dati/dataset/unita-organizzative","license":"CC BY 4.0","licenseUrl":"https://creativecommons.org/licenses/by/4.0/","referenceDate":None}
ann_source={"id":"anncsu-indirizzario","kind":"offices","name":"Agenzia delle Entrate e ISTAT – ANNCSU indirizzario","url":"https://www.anncsu.gov.it/it/consultazione-dellarchivio/open-data/index.html","license":"CC BY 4.0","licenseUrl":"https://creativecommons.org/licenses/by/4.0/","referenceDate":None}
args.output.parent.mkdir(parents=True,exist_ok=True)
staging=Path(tempfile.mkdtemp(prefix=".csi-offices-",dir=args.output.parent))
try:
    for file in args.base.glob("[0-9][0-9][0-9][0-9][0-9][0-9].json"):
        data=json.loads(file.read_text(encoding="utf8"))
        code=data["istatCode"]
        if selected[code]:
            data["offices"].extend(selected[code]);data["sources"].append(ipa_source)
        polygon=shape(data["boundary"])
        used=False
        for office in data["offices"]:
            key=address_key(office["address"])
            matches=targets.get((code,*key),[]) if key else []
            if len(matches)>1:counts["anncsu_accessi_ambigui"]+=1
            elif len(matches)==1 and matches[0] is None:counts["anncsu_senza_coordinate"]+=1
            elif len(matches)==1 and not polygon.covers(Point(matches[0])):counts["anncsu_fuori_confine"]+=1
            elif len(matches)==1:
                if "longitude" in office:
                    if abs(office["longitude"]-matches[0][0])>1e-7 or abs(office["latitude"]-matches[0][1])>1e-7:
                        raise ValueError("Point verification mismatch "+code)
                    counts["campioni_puntuali_confermati"]+=1
                else:
                    office["longitude"],office["latitude"]=matches[0]
                    office["locationSourceId"]="anncsu-indirizzario"
                used=used or office["locationSourceId"]=="anncsu-indirizzario"
            if "longitude" in office:counts["sedi_con_coordinate"]+=1
        if used:data["sources"].append(ann_source)
        if data["offices"]:counts["comuni_con_sedi"]+=1
        (staging/file.name).write_text(json.dumps(data,ensure_ascii=False,separators=(",",":"))+"\n",encoding="utf8")
    report=json.loads((args.base/"_coverage.json").read_text(encoding="utf8"))
    with args.anncsu_zip.open("rb") as f:checksum=hashlib.file_digest(f,"sha256").hexdigest()
    with args.ipa_uo.open("rb") as f:uo_hash=hashlib.file_digest(f,"sha256").hexdigest()
    report["officeEnrichment"]={"counts":dict(counts),"anncsuSha256":checksum,"ipaUoSha256":uo_hash,"selection":"IPA UO per anagrafe, URP, municipi e sportelli al cittadino; stessa sede comunale, dati dei responsabili esclusi","orari":0}
    (staging/"_coverage.json").write_text(json.dumps(report,ensure_ascii=False,indent=2)+"\n",encoding="utf8")
    staging.rename(args.output)
    print(json.dumps(report["officeEnrichment"],ensure_ascii=False))
except BaseException:
    shutil.rmtree(staging)
    raise
