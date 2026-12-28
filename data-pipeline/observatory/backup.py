"""Preserve one committed branch and a locally restorable desktop release together."""

import argparse
import json
import re
import subprocess
import sys
from hashlib import sha256
from pathlib import Path
from tempfile import TemporaryDirectory
from zipfile import ZIP_STORED, ZipFile

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from package_desktop import DEST
from sources import PUBLIC, ROOT, digest

from observatory.restore import KNOWN, PREFIX, identify, restore

FOLDER = "GeoMap-respaldo/"


def git(*args, root=ROOT):
    result = subprocess.run(
        ["git", *args],
        cwd=root,
        stdout=subprocess.PIPE,
        check=True,
        encoding="utf-8",
    )
    return result.stdout.strip()


def history(folder, root=ROOT):
    """Bundle only the active branch and its ancestors. Verify without any prerequisites."""
    branch = git("branch", "--show-current", root=root)
    if not re.fullmatch(r"[a-zA-Z0-9][a-zA-Z0-9_./-]*", branch):
        raise ValueError("Selecciona una rama con nombre simple antes de guardar el historial.")
    if git("rev-parse", "--is-shallow-repository", root=root) != "false":
        raise ValueError("La copia local contiene solo parte del historial de esta rama.")
    ref = "refs/heads/" + branch
    commit = git("rev-parse", "--verify", ref, root=root)
    bundle = folder / "GeoMap.bundle"
    git("bundle", "create", str(bundle), ref, root=root)
    expected = f"{commit} {ref}"
    if git("bundle", "list-heads", str(bundle), root=root) != expected:
        raise ValueError("La rama cambió mientras se preparaba la copia.")
    empty = folder / "verify"
    git("init", "--bare", "--quiet", str(empty), root=root)
    git("bundle", "verify", str(bundle), root=empty)
    return branch, commit, bundle


def evidence(path, build=PUBLIC.parent / "dist"):
    """Match the selected edition and application with the actual packaged files."""
    with ZipFile(path) as archive:
        if archive.testzip() is not None:
            raise ValueError("El ZIP de escritorio está incompleto.")
        content = archive.read(PREFIX + "current.json")
        code, _ = identify(content)
        if content != (PUBLIC / "editions/current.json").read_bytes():
            raise ValueError("El ZIP corresponde a otro corte local.")
        manifest = json.loads(archive.read("GeoMap/archivos.json"))
        if not {"index.html", "editions/current.json"} <= manifest.keys():
            raise ValueError("Falta el documento de inicio o el manifiesto activo.")
        disk = {p.relative_to(build).as_posix(): digest(p) for p in build.rglob("*") if p.is_file()}
        if disk != manifest:
            raise ValueError("El ZIP difiere de la compilación. Repite npm run package:research.")
        for relative, expected in manifest.items():
            stored = (
                PREFIX + f"objetos/{expected}.bin"
                if relative.startswith("editions/") and relative.endswith(".bin")
                else "GeoMap/sitio/" + relative
            )
            if sha256(archive.read(stored)).hexdigest() != expected:
                raise ValueError("Archivo de escritorio dañado · " + relative)
        cuts = sorted(k for k in KNOWN if PREFIX + k + "/manifest.json" in archive.namelist())
    restore(path, all_editions=True, check=True)
    return code, cuts


def instructions(branch, head, revision, cuts):
    return f"""GeoMap 6.0 · Respaldo local de investigación
Edición activa {revision}
Cortes del Observatorio {", ".join(cuts)}
Rama {branch}
Commit {head}

ABRIR LA APLICACIÓN

Extrae primero este respaldo. Después extrae GeoMap.zip completo.
En la carpeta GeoMap abre una terminal y ejecuta con Node.js 24

    node iniciar.mjs

Abre en un navegador de ordenador la dirección indicada por la terminal.
El ZIP ya incluye la cartografía, las tablas, las investigaciones guiadas
y los informes. Se puede consultar el atlas sin conexión a Internet.

RECUPERAR EL PROYECTO EN UNA CARPETA NUEVA

Desde la carpeta de este documento, con Git y Python 3.12, ejecuta

    git clone --branch {branch} GeoMap.bundle proyecto
    cd proyecto
    git rev-parse HEAD
    python3 data-pipeline/observatory/restore.py ../GeoMap.zip --all

En Windows puedes sustituir python3 por py -3.12. La recuperación de las
tablas y del código se realiza en local. El identificador de Git debe ser
el commit indicado arriba. La copia clonada tiene como origen el archivo
local GeoMap.bundle. Para el desarrollo, con Node.js 24 y acceso a npm

    npm ci --include=dev --no-audit --no-fund
    npm run dev

Consulta docs/geomap-v6/RECUPERACION.md para recompilar las fuentes.
El archivo SHA256SUMS incluye las huellas de esta copia. Para comprobarla
en Linux, ejecuta sha256sum -c SHA256SUMS desde esta misma carpeta.

Esta copia contiene el historial de la rama y los datos procesados.
Los cambios sin confirmar en Git, las fuentes estadísticas en caché
y las notas del navegador se guardan por separado. Conserva una copia
privada del cuaderno desde Mis vistas. Uso local de investigación no
comercial. Revisa las condiciones y atribuciones de cada proveedor.
"""


def verify(path):
    with ZipFile(path) as archive:
        names = archive.namelist()
        sums = archive.read(FOLDER + "SHA256SUMS").decode("utf-8").splitlines()
        expected = set()
        for row in sums:
            found = re.fullmatch(r"([0-9a-f]{64})  ([a-zA-Z0-9_.-]+)", row)
            if not found or found[2] in expected:
                raise ValueError("Inventario de respaldo no válido.")
            expected.add(found[2])
            hasher = sha256()
            with archive.open(FOLDER + found[2]) as stream:
                while data := stream.read(1024 * 1024):
                    hasher.update(data)
            if hasher.hexdigest() != found[1]:
                raise ValueError("Huella distinta · " + found[2])
        if not {"GeoMap.bundle", "GeoMap.zip", "INICIO.txt"} <= expected:
            raise ValueError("El respaldo no contiene todas las piezas necesarias.")
        if len(set(names)) != len(names) or set(names) != {
            FOLDER + k for k in expected | {"SHA256SUMS"}
        }:
            raise ValueError("Rutas inesperadas en el respaldo.")
    print("✓ Archivo verificado ·", path.name)


def backup(with_workbook=False):
    pending = git(
        "status",
        "--porcelain",
        "--untracked-files=normal",
        "--",
        ".",
        ":(exclude)apps/atlas/public/editions",
    )
    if pending:
        print(
            "Aviso · Hay cambios de trabajo sin confirmar. El historial incluirá únicamente los commits de la rama.",
            file=sys.stderr,
        )
    with TemporaryDirectory(dir=DEST.parent) as tmp:
        folder = Path(tmp)
        branch, head, bundle = history(folder)
        revision, cuts = evidence(DEST)
        first = folder / "INICIO.txt"
        first.write_text(instructions(branch, head, revision, cuts), encoding="utf-8")
        files = [first, bundle, DEST]
        if with_workbook:
            from observatory.check_workbook import check
            from observatory.workbook import OUTPUT

            check(OUTPUT)
            files.append(OUTPUT)
        guide = DEST.parent / "guia6"
        if (guide / "build.json").exists():
            stamp = json.loads((guide / "build.json").read_bytes())
            if stamp["revision"] == revision and stamp["build"] == digest(
                PUBLIC.parent / "dist/index.html"
            ):
                files.extend(
                    p for p in (guide / "Observatorio.pdf", guide / "Panorama.pdf") if p.is_file()
                )
        name = f"GeoMap-respaldo-{head[:12]}-{revision}.zip"
        stage = folder / name
        sums = "".join(f"{digest(p)}  {p.name}\n" for p in files)
        with ZipFile(stage, "w", compression=ZIP_STORED) as archive:
            for file in files:
                archive.write(file, FOLDER + file.name)
            archive.writestr(FOLDER + "SHA256SUMS", sums)
        verify(stage)
        fingerprint = digest(stage)
        target = DEST.with_name(f"{stage.stem}-{fingerprint[:10]}.zip")
        if target.exists():
            if digest(target) != fingerprint:
                raise ValueError(f"Hay otra copia con el mismo nombre · {target}")
        else:
            stage.rename(target)
        print("✓ Historial y escritorio ·", target, fingerprint)


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("--check", type=Path, help="Comprobar el inventario de un respaldo existente")
    cli.add_argument(
        "--workbook", action="store_true", help="Verificar y conservar el libro de datos"
    )
    args = cli.parse_args()
    if args.check:
        verify(args.check)
    else:
        backup(args.workbook)
