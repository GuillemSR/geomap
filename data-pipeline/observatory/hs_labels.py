"""Editorial Spanish headings and non-normative search hints from the seventh HS amendment."""

import re
from collections import Counter

from .engine import HERE

# These captions are a navigation aid. BACI's description remains visible in full.
short = {
    "010121": "Caballos reproductores de raza pura",
    "010129": "Otros caballos vivos",
    "030214": "Salmón atlántico y del Danubio fresco o refrigerado",
    "040900": "Miel natural",
    "080510": "Naranjas",
    "090111": "Café sin tostar ni descafeinar",
    "100119": "Trigo duro para usos distintos de la siembra",
    "100199": "Otros trigos y morcajo, excepto para siembra",
    "100590": "Maíz, excepto para siembra",
    "100630": "Arroz semiblanqueado o blanqueado",
    "120190": "Soja, excepto para siembra",
    "150920": "Aceite de oliva virgen extra",
    "150930": "Aceite de oliva virgen",
    "150940": "Otros aceites de oliva vírgenes",
    "180100": "Cacao en grano",
    "220410": "Vino espumoso",
    "220421": "Vino y mosto de uva en envases de hasta dos litros",
    "271112": "Propano licuado",
    "271113": "Butanos licuados",
    "300490": "Otros medicamentos dosificados o preparados para venta",
    "401110": "Neumáticos nuevos de turismo",
    "710812": "Oro no monetario en bruto, excepto en polvo",
    "711011": "Platino en bruto o en polvo",
    "711021": "Paladio en bruto o en polvo",
    "840110": "Reactores nucleares",
    "840130": "Elementos combustibles nucleares sin irradiar",
    "841112": "Turborreactores de empuje superior a 25 kN",
    "847130": "Ordenadores portátiles de hasta 10 kg",
    "847150": "Unidades de procesamiento de datos",
    "847330": "Partes y accesorios de ordenadores",
    "850231": "Grupos electrógenos eólicos",
    "850440": "Convertidores estáticos",
    "851713": "Teléfonos inteligentes",
    "851762": "Equipos de transmisión y enrutamiento de datos",
    "854142": "Células fotovoltaicas sin montar en paneles",
    "854143": "Células fotovoltaicas en módulos o paneles solares",
    "854231": "Procesadores y controladores electrónicos",
    "854232": "Memorias electrónicas",
    "854233": "Amplificadores de circuito integrado",
    "854239": "Otros circuitos integrados",
    "870323": "Automóviles de gasolina de más de 1.500 y hasta 3.000 cm³",
    "870332": "Automóviles diésel de más de 1.500 y hasta 2.500 cm³",
    "870340": "Híbridos de gasolina sin recarga externa",
    "870360": "Híbridos enchufables de gasolina",
    "870380": "Automóviles de propulsión solo eléctrica",
    "880240": "Aviones y otras aeronaves de más de 15.000 kg en vacío",
}
# Boost multilingual search without conflating textual matches and verified flows.
aliases = {
    "851713": "smartphone móvil móviles celular",
    "850760": "litio baterías recargables ion lithium",
    "854143": "placas solares panel solar",
    "854142": "placas solares panel solar",
    "854231": "microprocesadores semiconductores chips",
    "854232": "semiconductores chips",
    "854239": "semiconductores chips",
    "870380": "vehículo eléctrico coche coches eléctricos automóvil",
    "271111": "gnl lng gas licuado",
    "271121": "gasoducto gas natural gaseoso",
    "270900": "crudo petróleo oil",
    "271000": "diésel gasolina refinados",
    "150920": "aove aceite oliva virgen extra",
    "841112": "aviación turbinas",
}


def hints(path, counts):
    lines = path.read_text(encoding="utf-8").splitlines()
    assert any("7ma Enmienda del Sistema Armonizado" in s for s in lines[:30])
    found = {}
    seen = Counter()
    for pos, line in enumerate(lines):
        match = re.fullmatch(r"(\d{4})\.(\d{2}) +-+(?: +(.*))?", line.strip())
        if not match:
            continue
        code = match[1] + match[2]
        if code not in counts or not sum(counts[code]):
            continue
        seen[code] += 1
        phrase = match[3] or ""
        if not phrase[:1].isupper() and pos > 0:
            previous = lines[pos - 1].strip()
            if (
                previous[:1].isupper()
                and not previous.endswith((".", ":", ";"))
                and not re.search(r"\d{4}\.|\bIMP|\bNICO\b|^Comercial y de Comercio", previous)
            ):
                phrase = previous + " " + phrase
        if not phrase or not phrase[:1].isupper():
            continue
        for sentence in lines[pos + 1 : pos + 4]:
            if phrase.endswith(".") or re.match(
                r"\d{4}\.|^[A-Z_]{2,}|^-|^Calle Pachuca|^Dirección General", sentence
            ):
                break
            phrase += " " + sentence.strip()
        # A partial line, a national tariff or a page footer is not a six-digit description.
        if (
            not phrase.endswith(".")
            or len(phrase) > 170
            or re.search(r";|@|www\.|\d{4}\.|\bEx\.|\bPS\d|CUOTA|NICO|Código|SUBP", phrase)
        ):
            continue
        found[code] = " ".join(phrase.rstrip(". ").split())
    return {
        k: v
        for k, v in sorted(found.items())
        if seen[k] == 1 and v and v not in {"Los demás", "Las demás", "Otros", "Otras"}
    }


def nomenclature(path, index, curated):
    rows = [
        line.split("|") for line in (HERE / "headings.psv").read_text(encoding="utf-8").splitlines()
    ]
    names = dict(rows)
    assert len(names) == len(rows)
    chapters = {k: v for k, v in rows if len(k) == 2}
    heads = {k: v for k, v in rows if len(k) == 4}
    assert heads.keys() == index["files"].keys() and chapters.keys() == {k[:2] for k in heads}
    assert all(v.strip() for v in names.values())
    codes = {k for k, v in index["counts"].items() if sum(v)}
    assert (short.keys() | aliases.keys() | curated.keys()) <= codes
    labels = hints(path, index["counts"])
    labels.update(short)
    labels.update({k: v[0] for k, v in curated.items()})
    return {"chapters": chapters, "headings": heads, "labels": labels, "aliases": aliases}
