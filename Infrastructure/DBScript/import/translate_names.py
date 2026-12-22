"""
Builds Gujarati and Hindi names for every stop and route from the word list name_words_gu.txt.

    python translate_names.py ../09_languages.sql

Gujarati: word by word from the list; short forms such as GIDC are spelled out (જી.આઈ.ડી.સી.).
Hindi: the same words in Devanagari (the two scripts match letter by letter), with the words in HINDI below replaced.
Names already typed in the admin panel are never overwritten.
"""
import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
LETTERS = dict(zip("ABCDEFGHIJKLMNOPQRSTUVWXYZ",
                   "એ બી સી ડી ઈ એફ જી એચ આઈ જે કે એલ એમ એન ઓ પી ક્યુ આર એસ ટી યુ વી ડબલ્યુ એક્સ વાય ઝેડ".split()))
HINDI = {"ત્રણ": "तीन", "રસ્તા": "रास्ता", "થી": "से", "નહેર": "नहर", "પોલીસ": "पुलिस", "બાળ": "बाल", "શાળા": "शाला", "નાની": "नानी",
         "પૂલ": "पूल", "ફાયર": "फायर", "મહેલ": "महल", "ચોક": "चौक", "ચોકડી": "चौकड़ी", "ચોકી": "चौकी", "નં.": "नं.", "નું": "का", "ની": "की",
         "ગાર્ડન": "गार्डन", "બજાર": "बाजार", "દીનદયાળ": "दीनदयाल", "ખાડી": "खाड़ी", "વાડી": "वाड़ी", "હાઈ": "हाई", "ઘોડ": "घोड़", "રેલવે": "रेलवे",
         "કોલેજ": "कॉलेज", "હોસ્પિટલ": "हॉस्पिटल", "શોપિંગ": "शॉपिंग", "કોમ્પ્લેક્સ": "कॉम्प्लेक्स", "એપાર્ટમેન્ટ": "अपार्टमेंट", "હોલ": "हॉल", "મોલ": "मॉल",
         "કોલોની": "कॉलोनी", "પોઇન્ટ": "पॉइंट", "ઓફિસ": "ऑफिस", "ઓડિટોરિયમ": "ऑडिटोरियम", "બોમ્બે": "बॉम्बे", "ડોક્ટર": "डॉक्टर", "વોર્ડ": "वार्ड", "વોટર": "वाटर",
         "કોર્પોરેશન": "कॉर्पोरेशन", "કોમર્સ": "कॉमर्स", "કોર્નર": "कॉर्नर", "ચિલ્ડ્રન": "चिल्ड्रन", "સ્ટોપ": "स्टॉप", "ઝાંસી": "झांसी", "ઓમ": "ओम", "મોડેલ": "मॉडल",
         "પોલિટેકનિક": "पॉलिटेक्निक", "ઓક્સફર્ડ": "ऑक्सफोर्ड", "એકેડેમી": "एकेडमी", "આર્મી": "आर्मी", "જોલી": "जॉली", "ડેપો": "डिपो", "વર્કશોપ": "वर्कशॉप", "વાયા": "वाया"}


def load_words():
    words = {}
    for line in open(os.path.join(HERE, "name_words_gu.txt"), encoding="utf-8"):
        if not line.startswith("#"):
            for pair in line.split():
                k, v = pair.split("=", 1)
                words[k] = v.replace("_", " ")
    return words


WORDS = load_words()
missing = set()


def word_gu(token):
    t = token.upper()
    if t in WORDS:
        return WORDS[t]
    if re.fullmatch(r"\d+", t):
        return t
    m = re.fullmatch(r"([A-Z])(\d+)", t)
    if m:
        return LETTERS[m.group(1)] + m.group(2)
    letters = t.replace(".", "")
    if re.fullmatch(r"[A-Z]{1,6}", letters) and (("." in t) or len(letters) <= 2 or t in ACRONYMS):
        return ".".join(LETTERS[c] for c in letters) + ("." if len(letters) > 1 else "")
    missing.add(t)
    return token


ACRONYMS = {"ABG", "APMC", "BAPS", "BSNL", "EWS", "GIDC", "GSRTC", "GEB", "GHB", "GWSSB", "ONGC", "RWSS", "SDJ", "SGM", "SMC", "SMVS", "SNS", "SVNIT", "VNSG", "VIP", "SDB"}
TOKEN = re.compile(r"[A-Za-z0-9]+(?:\.[A-Za-z0-9]+)*\.?")


def gujarati(name):
    def one(m):
        t = m.group(0)
        dot = t.endswith(".")
        out = word_gu(t.rstrip("."))
        return out if not dot or out.endswith(".") else out + ("." if len(t) <= 3 else "")
    return re.sub(r"\s+", " ", TOKEN.sub(one, name.replace("'", ""))).strip()


def devanagari(text):
    text = "".join(chr(ord(c) - 0x180) if 0x0A80 <= ord(c) <= 0x0AFF else c for c in text)
    for a, b in (("ळ", "ल"), ("न्ट", "ंट"), ("न्ड", "ंड"), ("इन्फ्रा", "इंफ्रा"), ("झ", "ज़")):
        text = text.replace(a, b)
    return text


def hindi(gu):
    parts = re.split(r"([^\u0A80-\u0AFF.]+)", gu)
    return "".join(HINDI.get(p) or devanagari(p) for p in parts)


def q(t):
    return "'" + t.replace("'", "''") + "'"


def main(out):
    report = json.load(open(os.path.join(HERE, "sitilink_import_report.json"), encoding="utf-8"))
    stops = report["stop_names"]
    routes = sorted({re.sub(r"^p\d+ \S+ \[[^\]]+\] (.*) \(\d+/\d+\)$", r"\1", s) for s in report["summary"]})
    rows = [("stop", n) for n in stops] + [("route", n) for n in routes]
    values = ",\n".join(f"    ('{kind}', {q(n)}, {q(gujarati(n))}, {q(hindi(gujarati(n)))})" for kind, n in rows)
    open(out, "w", encoding="utf-8", newline="\n").write(f"""-- =====================================================================
-- SuratGo  -  09_languages.sql
-- Gujarati and Hindi names of stops and routes, for the language choice.
-- Made by DBScript/import/translate_names.py from name_words_gu.txt - do
-- not edit by hand. Typed for SuratGo, not from Sitilink: correct a name
-- in Admin > Stops / Routes. Names already filled in are not changed.
-- Safe to run again; run it again after 05_sitilink_routes.sql.
-- =====================================================================

BEGIN;

ALTER TABLE stop  ADD COLUMN IF NOT EXISTS name_hi varchar(150);
ALTER TABLE route ADD COLUMN IF NOT EXISTS name_hi varchar(150);

CREATE TEMP TABLE imp_name (kind text, name text, gu text, hi text) ON COMMIT DROP;
INSERT INTO imp_name VALUES
{values};

UPDATE stop s SET name_gu = COALESCE(s.name_gu, i.gu), name_hi = COALESCE(s.name_hi, i.hi)
  FROM imp_name i WHERE i.kind = 'stop' AND upper(s.name) = i.name AND (s.name_gu IS NULL OR s.name_hi IS NULL);
UPDATE route r SET name_gu = COALESCE(r.name_gu, i.gu), name_hi = COALESCE(r.name_hi, i.hi)
  FROM imp_name i WHERE i.kind = 'route' AND r.name = i.name AND (r.name_gu IS NULL OR r.name_hi IS NULL);

COMMIT;
""")
    print(f"{len(stops)} stops, {len(routes)} routes; words without a spelling: {sorted(missing) or 'none'}")
    longest = max(len(gujarati(n)) for _, n in rows)
    print("longest", longest)


if __name__ == "__main__":
    main(sys.argv[1])
