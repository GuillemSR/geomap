"""Preserve only the pinned statistical downloads needed to recompute the research edition."""

import argparse
import json
import sys
from contextlib import nullcontext
from hashlib import sha256
from pathlib import Path
from shutil import copyfileobj
from tempfile import TemporaryDirectory
from zipfile import ZIP_DEFLATED, BadZipFile, ZipFile, ZipInfo

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from sources import CACHE, LOCK, ROOT, digest

from observatory.engine import load_pins

INDEX = "GeoMap-fuentes/PROCEDENCIA.json"
PREFIX = "GeoMap-fuentes/cache/"
OUTPUT = ROOT / "dist-desktop"
BASE_MAP = "countries.geojson"


def catalogue():
    pins = {f"observatory/{key}": pin for key, pin in load_pins().items()}
    pins[BASE_MAP] = LOCK[BASE_MAP]
    return pins


def index(pins):
    return (
        json.dumps(
            {
                "uso": "Copia de trabajo local. Revisa las condiciones de cada proveedor antes de compartir.",
                "recuperacion": "npm run archive:inputs -- --restore /ruta/GeoMap-fuentes.zip",
                "entradas": pins,
            },
            ensure_ascii=False,
            sort_keys=True,
            indent=2,
        ).encode()
        + b"\n"
    )


def local_file(root, key, pin):
    path = root / key
    if root.is_symlink() or path.parent.is_symlink() or path.is_symlink():
        raise ValueError(f"Enlace simbólico en la caché · {key}")
    if path.exists() and (not path.is_file() or digest(path) != pin["sha256"]):
        raise ValueError(f"Archivo local diferente, se conserva · {key}")
    return path


def verify(archive, pins, target=None):
    """Never extract archive-supplied paths. Validate the entire set before publishing a file."""
    with ZipFile(archive) as source:
        expected = {INDEX, *(PREFIX + name for name in pins)}
        if set(source.namelist()) != expected or len(source.infolist()) != len(expected):
            raise ValueError("El inventario de archivos no coincide con esta versión de GeoMap.")
        data = index(pins)
        if source.getinfo(INDEX).file_size != len(data) or source.read(INDEX) != data:
            raise ValueError("El registro de procedencia es distinto.")
        pending = []
        if target is not None:
            if target.is_symlink():
                raise ValueError("La carpeta de caché es un enlace.")
            target.mkdir(parents=True, exist_ok=True)
        with TemporaryDirectory(dir=target) as temp:
            for key, pin in pins.items():
                entry = source.getinfo(PREFIX + key)
                size = pin.get("bytes")
                if not 0 < entry.file_size <= (size or 32_000_000) or (
                    size is not None and entry.file_size != size
                ):
                    raise ValueError(f"Tamaño inesperado · {key}")
                current = local_file(target, key, pin) if target is not None else None
                staged = Path(temp) / key
                need = current is not None and not current.exists()
                h = sha256()
                if need:
                    staged.parent.mkdir(exist_ok=True)
                with (
                    source.open(entry) as incoming,
                    staged.open("xb") if need else nullcontext() as out,
                ):
                    for block in iter(lambda: incoming.read(1024 * 1024), b""):
                        h.update(block)
                        if out is not None:
                            out.write(block)
                if need:
                    pending.append((current, staged))
                if h.hexdigest() != pin["sha256"]:
                    raise ValueError(f"Huella incorrecta · {key}")
            for current, staged in pending:
                current.parent.mkdir(exist_ok=True)
                current.hardlink_to(staged)
            return len(pending)


def preserve(cache, dest, pins):
    dest.mkdir(exist_ok=True, parents=True)
    with TemporaryDirectory(dir=dest) as temp:
        path = Path(temp) / "sources.zip"
        with ZipFile(path, "x") as archive:
            archive.writestr(ZipInfo(INDEX), index(pins))
            for key, pin in sorted(pins.items()):
                source = local_file(cache, key, pin)
                if not source.exists():
                    raise ValueError(f"Falta {key}. Completa primero la compilación de datos.")
                info = ZipInfo(PREFIX + key)
                info.compress_type = ZIP_DEFLATED
                with source.open("rb") as incoming, archive.open(info, "w") as out:
                    copyfileobj(incoming, out, length=1024 * 1024)
        verify(path, pins)
        fingerprint = digest(path)
        result = dest / f"GeoMap-fuentes-{fingerprint[:12]}.zip"
        if result.exists() or result.is_symlink():
            if result.is_symlink() or not result.is_file() or digest(result) != fingerprint:
                raise ValueError(f"Se conserva el archivo existente · {result}")
        else:
            result.hardlink_to(path)
        return result


def main():
    parser = argparse.ArgumentParser(description="Respaldo local de las descargas del Observatorio")
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--check", type=Path, help="verificar sin instalar")
    mode.add_argument("--restore", type=Path, help="añadir las entradas que falten")
    args = parser.parse_args()
    pins = catalogue()
    if args.check or args.restore:
        added = verify(args.check or args.restore, pins, CACHE if args.restore else None)
        print(
            f"{len(pins)} archivos verificados"
            + (f" · {added} nuevos en caché" if args.restore else "")
        )
    else:
        path = preserve(CACHE, OUTPUT, pins)
        print(f"{len(pins)} archivos verificados · {path}\nSHA-256 · {digest(path)}")


if __name__ == "__main__":
    try:
        main()
    except (OSError, ValueError, BadZipFile) as exc:
        sys.exit(f"No se completó el respaldo de fuentes · {exc}")
