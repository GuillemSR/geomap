"""Create a local-only, relocatable desktop ZIP from the verified static package."""

from hashlib import sha256
import json
from pathlib import Path
import re
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

from sources import ROOT, HERE, encode
from verify import check_bundle

ATLAS = ROOT / "apps" / "atlas"
DEST = ROOT / "dist-desktop" / "GeoMap.zip"


def include_guide(build: Path, put):
    """Bundle the field guide, three public cases and their exported tables."""
    guide = ROOT / "docs" / "geomap-v4"
    page = (guide / "guia.html").read_text(encoding="utf-8")
    styles = (guide / "guia.css").read_text(encoding="utf-8")

    def font(match):
        # Reuse Vite's locally hosted typefaces and their license notices.
        name = match.group(1)
        files = list((build / "assets").glob(f"{name}-*.woff2"))
        if len(files) != 1:
            raise ValueError(f"No se ha encontrado la tipografía {name}")
        return f'url("sitio/assets/{files[0].name}")'

    styles = re.sub(
        r'url\("\.\./\.\./node_modules/[^"]*/([a-z0-9-]+)\.woff2"\)', font, styles
    )
    if "../" in styles:
        raise ValueError("Revisar las fuentes locales de la guía")
    for item in ("marca.webp", "rosa.webp"):
        page = page.replace("../../apps/atlas/public/" + item, "sitio/" + item)
    captures = set(re.findall(r'src="(imagenes/[0-9]{2}-[a-z-]+\.webp)"', page))
    if len(captures) != 20:
        raise ValueError("Faltan capturas de la guía")
    for image in sorted(captures):
        put(image, (guide / image).read_bytes())
    for name in ("mediterraneo", "almeria", "baterias"):
        for filename in (f"{name}.json", f"informe-{name}.html"):
            content = (guide / filename).read_bytes()
            if filename.endswith(".json"):
                for entry in json.loads(content)["entries"]:
                    edition = entry["revision"]
                    if not re.fullmatch(r"[a-f0-9]{12}", edition) or not (
                        build / "editions" / edition / "manifest.json"
                    ).is_file():
                        raise ValueError(f"Falta la edición de {filename}")
            page = page.replace(f'href="{filename}"', f'href="Ejemplos/{filename}"')
            put("Ejemplos/" + filename, content)
    for point in ("mazara", "almeria"):
        for scenario in ("a", "b"):
            csv = f"{point}-{scenario}.csv"
            put("Ejemplos/" + csv, (guide / "balances" / csv).read_bytes())
    for csv in ("redes.csv", "aportes.csv"):
        put("Ejemplos/" + csv, (guide / "evidencia" / csv).read_bytes())
        page = page.replace(f'href="evidencia/{csv}"', f'href="Ejemplos/{csv}"')
    put("Guia.html", page.encode())
    put("guia.css", styles.encode())


def package(build: Path, destination: Path):
    check_bundle(build, compiled=True)
    names = sorted(file for file in build.rglob("*") if file.is_file())
    destination.parent.mkdir(exist_ok=True, parents=True)
    checksums = {}
    objects = set()
    temp = destination.with_suffix(".tmp")
    with ZipFile(temp, "w") as archive:

        def put(name: str, data: bytes):
            info = ZipInfo("GeoMap/" + name)
            info.create_system = 3
            info.external_attr = 0o100644 << 16
            archive.writestr(info, data, compress_type=ZIP_DEFLATED, compresslevel=6)

        for file in names:
            relative = file.relative_to(build).as_posix()
            content = file.read_bytes()
            checksum = sha256(content).hexdigest()
            checksums[relative] = checksum
            if relative.startswith("editions/") and file.suffix == ".bin":
                if checksum not in objects:
                    put("sitio/editions/objetos/" + checksum + ".bin", content)
                    objects.add(checksum)
            else:
                put("sitio/" + relative, content)
        put("archivos.json", encode(checksums))
        for filename in ["iniciar.mjs", "LEEME.txt"]:
            put(filename, (ATLAS / "desktop" / filename).read_bytes())
        include_guide(build, put)
        provenance = (HERE / "README.md").read_text(encoding="utf-8")
        notes = provenance[provenance.index("## Procedencia y criterios") :]
        notes = re.sub(r"\[([^\]]+)\]\(\.\./fixtures/[^)]+\)", r"\1", notes)
        put("DATOS.md", ("# GeoMap\n\n" + notes).encode())
    with ZipFile(temp) as archive:
        if archive.testzip() is not None:
            raise ValueError("El ZIP contiene un archivo dañado")
    temp.replace(destination)
    print(
        f"✓ {destination} · {len(names)} rutas verificadas · {len(objects)} tablas únicas"
    )


if __name__ == "__main__":
    package(ATLAS / "dist", DEST)
