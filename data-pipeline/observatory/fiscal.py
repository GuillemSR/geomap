"""Identify gross tax headings and complete annual cash columns in the AEAT workbook."""

from .regional import norm
from .engine import START
import re


def heading(label):
    label=norm(label)
    label=re.sub(r"^\d+(?:\.\d+)*[.)\s-]*", "", label)
    return re.sub(r"[^a-z0-9]","",label)


def cash_table(rows):
    # Both absolute receipts and rates of change may have a column named 2025.
    # Only use a single block of euro amounts, never the annual percentage changes.
    headers=[]
    for i,axis in enumerate(rows):
        cols={}
        for j,cell in enumerate(axis):
            value=str(cell).strip().removesuffix(".0")
            if value.isdigit() and START<=int(value)<=2025:
                cols.setdefault(int(value),j)
        if len(cols)>=3 and 2025 in cols:
            headers.append((i,cols))
    if not headers:
        raise ValueError("No se identifica un bloque de años terminados en 2025")
    i,cols=headers[0]
    out={}
    aliases={
        "total":("totalingresostributarios","ingresostributarios","totalingresos","total"),
        "irpf":("irpf","impuestosobrelarentadelaspersonasfisicas"),
        "profits":("impuestosobresociedades","is","isociedades","sociedades"),
        "vat":("iva","impuestosobreelvaloranadido"),
        "special":("impuestosespeciales","iiee","iespeciales"),
        "nonresident":("irnr","impuestosobrelarentadenoresidentes"),
    }
    for line,row in enumerate(rows[i+1:],start=i+2):
        names=[heading(a) for a in row[:min(cols.values())] if isinstance(a,str) and a.strip()]
        for key,labels in aliases.items():
            if not any(n in labels for n in names):
                continue
            values={str(y):row[col] for y,col in cols.items() if isinstance(row[col],(int,float))}
            if not values.get("2025",0)>1000:
                continue
            if key not in out:
                out[key]=(line,values)
    required={"total","irpf","profits","vat","special"}
    assert required<=set(out), f"Faltan epígrafes del cuadro de la AEAT · {required-set(out)}"
    total=out["total"][1]
    assert 280_000<total["2024"]<305_000 and 300_000<total["2025"]<360_000, total
    for p,v in total.items():
        subs=[out[k][1][p] for k in required-{"total"}]
        assert all(0<a<v for a in subs) and .8*v<sum(subs)<v,(p,v,subs)
    return out


def aeat(db):
    from python_calamine import CalamineWorkbook
    f="aeat25.xlsx"
    workbook=CalamineWorkbook.from_path(str(db.raw(f)))
    rows=workbook.get_sheet_by_name("1.1").to_python(skip_empty_area=False)
    table=cash_table(rows)
    src=db.source("aeat","AEAT","Informe anual de recaudación tributaria",
                  "Ejercicio 2025 · cuadros estadísticos",
                  "https://sede.agenciatributaria.gob.es/Sede/datosabiertos/catalogo/hacienda/Informes_anuales_de_Recaudacion_Tributaria.shtml",
                  "Agencia Estatal de Administración Tributaria · IART 2025. Copia del libro estadístico difundida por sernalab/fiscal-espana-2018.",[f])
    titles={"total":"Ingresos tributarios totales", "irpf":"Recaudación por IRPF",
            "profits":"Impuesto sobre sociedades","vat":"Recaudación por IVA",
            "special":"Impuestos especiales","nonresident":"Renta de no residentes"}
    for kind,(line,obs) in table.items():
        item=db.series("es-tax" if kind=="total" else "es-tax-"+kind, "tax",titles[kind],
                "M€",src,f"IART · cuadro 1.1 · fila {line}",
                "Ingresos tributarios netos gestionados por la AEAT con criterio de caja. Se expresan en millones de euros corrientes. El ámbito difiere del conjunto de administraciones y de los tipos legales.",digits=0)
        for period,value in sorted(obs.items()):
            item.put("ESP",period,value)


def build(db):
    aeat(db)
