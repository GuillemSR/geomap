"""Rebuild local Observatory folders from a GeoMap desktop ZIP without network or third-party modules."""

import argparse
import json
import re
import sys
from hashlib import sha256
from pathlib import Path
from shutil import copytree
from tempfile import TemporaryDirectory
from zipfile import ZipFile

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from sources import PUBLIC, atomic, encode
from verify import check_edition

from observatory.engine import PARENT

PREFIX = "GeoMap/sitio/editions/"
KNOWN = json.loads(Path(__file__).with_name("editions.lock.json").read_bytes())


def read(archive, name, maximum, expected=None):
    info = archive.getinfo(PREFIX + name)
    if not 0 < info.file_size <= maximum:
        raise ValueError(f"Tamaño inesperado en {name}")
    content = archive.read(info)
    if expected is not None and sha256(content).hexdigest() != expected:
        raise ValueError(f"El archivo no coincide con su huella · {name}")
    return content


def identify(content):
    fingerprint = sha256(content).hexdigest()
    if fingerprint not in KNOWN.values():
        raise ValueError("Esta edición no está registrada en el código de recuperación")
    meta = json.loads(content)
    code = meta.pop("revision")
    if KNOWN.get(code) != fingerprint or sha256(encode(meta)).hexdigest()[:12] != code:
        raise ValueError("La revisión no coincide con el contenido del manifiesto")
    if meta["layer"] != "observatory" or meta["parent"] != PARENT:
        raise ValueError("La edición depende de otro atlas")
    return code, meta["files"]


def materialize(archive, directory, code, activate=False):
    content = read(archive, f"{code}/manifest.json", 512_000, KNOWN[code])
    actual, items = identify(content)
    if actual != code:
        raise ValueError("La edición solicitada es distinta")
    if activate and read(archive, "current.json", 512_000) != content:
        raise ValueError("La edición seleccionada en el ZIP difiere de su manifiesto")
    destination = directory / code
    destination.mkdir()
    for key, fingerprint in items.items():
        if not re.fullmatch(r"[a-zA-Z0-9_-]+", key) or not re.fullmatch(
            r"[0-9a-f]{64}", fingerprint
        ):
            raise ValueError("Nombre de tabla o huella inesperada")
        data = read(archive, "objetos/" + fingerprint + ".bin", 4_000_000, fingerprint)
        (destination / f"{key}.bin").write_bytes(data)
    (destination / "manifest.json").write_bytes(content)
    check_edition(destination)
    return content


def restore(path, revision=None, all_editions=False, check=False, root=PUBLIC / "editions"):
    if not __debug__:
        raise SystemExit("Ejecuta Python sin -O para habilitar las comprobaciones.")
    if revision is not None and revision not in KNOWN:
        raise ValueError("Revisión sin registrar")
    check_edition(root / PARENT)
    with TemporaryDirectory(dir=root.parent.parent) as tmp, ZipFile(path) as archive:
        directory = Path(tmp)
        # Read only exact object paths from manifests pinned in this checkout.
        # The ZIP's JavaScript, launcher and arbitrary files are never executed or extracted.
        names = [name for name in archive.namelist() if name.startswith(PREFIX)]
        if len(set(names)) != len(names):
            raise ValueError("ZIP con rutas de datos duplicadas")
        active = revision or identify(read(archive, "current.json", 512_000))[0]
        selected = {active}
        if all_editions:
            selected.update(code for code in KNOWN if PREFIX + code + "/manifest.json" in names)
        copytree(root / PARENT, directory / PARENT)
        manifests = {}
        for code in sorted(selected):
            manifests[code] = materialize(
                archive, directory, code, revision is None and active == code
            )
        if check:
            print("✓ Se pueden restaurar las ediciones", ", ".join(sorted(selected)))
            return
        # Validate all existing folders before touching any active selection.
        for code, content in manifests.items():
            dest = root / code
            if dest.is_symlink() or (
                dest.exists() and (dest / "manifest.json").read_bytes() != content
            ):
                raise ValueError("La carpeta local ya existe con otro contenido · " + code)
            if dest.exists():
                check_edition(dest)
        for code in manifests:
            if not (root / code).exists():
                (directory / code).rename(root / code)
        atomic(root / "current.json", manifests[active])
        print("✓ Restauración local verificada · edición activa", active)


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("zip", type=Path, help="Archivo GeoMap.zip de escritorio")
    cli.add_argument(
        "--check", action="store_true", help="Comprobar el respaldo sin cambiar los datos activos"
    )
    cli.add_argument(
        "--revision", choices=KNOWN.keys(), help="Seleccionar una de las revisiones registradas"
    )
    cli.add_argument(
        "--all",
        action="store_true",
        help="Recuperar también las otras ediciones registradas que contenga el ZIP",
    )
    opts = cli.parse_args()
    restore(opts.zip, opts.revision, opts.all, opts.check)
