"""
Download the Algerian national medicines nomenclature (CSV) and write
sql/medicines_seed_*.sql for the `medicines` table of schema_v1.sql.

Usage:   python scripts/import_medicines.py      (Python 3.8+, internet access, no extra packages)
Then:    run sql/services_v1.sql first, then each sql/medicines_seed_N.sql in the Neon SQL editor.
Source:  https://allaouayoucef.github.io/dz-pharma-nomenclature/ (unofficial republication of the
         Ministry of Pharmaceutical Industry data: check it against miph.gov.dz)
"""
import csv, io, re, sys, urllib.request, os

URL = "https://allaouayoucef.github.io/dz-pharma-nomenclature/v1/medications.csv"
OUT_DIR = os.path.join(os.path.dirname(__file__), "..", "sql")
BATCH, PER_FILE = 400, 1800

CANDIDATES = {
    "brand":  ["brandname", "nomdemarque", "marque", "nomcommercial", "name"],
    "dci":    ["dci", "activeingredient", "denominationcommuneinternationale"],
    "form":   ["form", "forme", "dosageform"],
    "dosage": ["dosage", "strength"],
    "lab":    ["laboratory", "laboratoire", "holder", "detenteur", "detenteurdeladecision"],
    "reg":    ["registrationnumber", "numeroenregistrement", "numenreg", "id"],
}
norm = lambda s: re.sub(r"[^a-z0-9]", "", s.lower())

def q(v):
    v = (v or "").strip()
    return "NULL" if not v else "'" + v.replace("'", "''") + "'"

def main():
    raw = urllib.request.urlopen(URL, timeout=60).read().decode("utf-8-sig")
    rows = list(csv.DictReader(io.StringIO(raw)))
    headers = list(rows[0].keys())
    print("Columns found:", headers)
    cols = {f: h for f, names in CANDIDATES.items() for h in headers if norm(h) in names}
    if "brand" not in cols or "dci" not in cols:
        sys.exit("Could not match brand / DCI columns. Send the column list printed above.")
    get = lambda r, f: r.get(cols.get(f, ""), "")

    values = []
    for r in rows:
        if not get(r, "brand").strip():
            continue
        values.append("(" + ", ".join([
            q(get(r, "brand")), q(get(r, "dci") or get(r, "brand")), q(get(r, "form")),
            q(get(r, "dosage")), q(get(r, "lab")), q(get(r, "reg"))]) + ")")

    cols_sql = "name, generic_name, form, strength, manufacturer, registration_number"
    files = [values[i:i + PER_FILE] for i in range(0, len(values), PER_FILE)]
    for n, chunk in enumerate(files, 1):
        stmts = [f"INSERT INTO medicines ({cols_sql}) VALUES\n" + ",\n".join(chunk[i:i + BATCH]) +
                 "\nON CONFLICT DO NOTHING;" for i in range(0, len(chunk), BATCH)]
        path = os.path.join(OUT_DIR, f"medicines_seed_{n}.sql")
        with open(path, "w", encoding="utf-8") as f:
            f.write("BEGIN;\n" + "\n".join(stmts) + "\nCOMMIT;\n")
        print("wrote", path)
    print(f"Done: {len(values)} medicines")

if __name__ == "__main__":
    main()
