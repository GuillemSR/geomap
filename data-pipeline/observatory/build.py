"""Compile immutable v6 tables over a hash-verified copy of the Atlas catalogue."""

import argparse
import json
import sys
from concurrent.futures import ThreadPoolExecutor, as_completed
from hashlib import sha256
from pathlib import Path
from shutil import copyfile, copytree
from tempfile import TemporaryDirectory

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from sources import atomic, digest, encode

from observatory import (
    accounts,
    domestic,
    energy,
    fiscal,
    income,
    international,
    merchandise,
    regional,
    spain,
    territory,
    world,
)
from observatory.engine import BASE, PARENT, PUBLIC, Archive, load_pins


def prepare_inputs(archive):
    """Acquire missing archives up front so the compilation phase remains offline."""
    pending = [k for k in archive.pins if not (archive.store / k).is_file()]
    if not pending:
        return
    print(f"Faltan {len(pending)} entradas. Se comprobará la huella de cada una.", flush=True)
    failed = []
    with ThreadPoolExecutor(max_workers=3) as pool:
        tasks = {pool.submit(archive.ensure, k): k for k in pending}
        for task in as_completed(tasks):
            error = task.exception()
            if error is not None:
                failed.append(f"{tasks[task]} · {error}")
    if failed:
        raise RuntimeError(
            "Falló la preparación. Se conservan las entradas verificadas. Vuelve a ejecutar el comando.\n"
            + "\n".join(sorted(failed))
        )


def compile_tables(dest, national_only=False, first_hs22=False, first_prices=False):
    pins = load_pins()
    if national_only:
        for name in (merchandise.TEXT, merchandise.NEXUS):
            pins.pop(name)
    archive = Archive(dest, pins)
    prepare_inputs(archive)
    expanded = not (national_only or first_hs22)
    for provider in (territory, world, international, spain, regional, fiscal, domestic, accounts):
        if provider is world:
            world.build(archive, include_income=expanded)
        else:
            provider.build(archive)
        print(provider.__name__, len(archive.items), "indicadores acumulados", flush=True)
    if energy.CSV in pins:
        energy.build(archive)
    if expanded:
        income.build(archive)
        if not first_prices:
            # Keep country labels and map bounds available without decoding the entire facility list.
            archive.table("ob-directory", archive.atlas_countries)
    if not national_only:
        merchandise.build(archive)
    names = archive.finish()
    if archive.read != pins.keys():
        raise ValueError(f"Hay archivos sin uso · {set(pins) - archive.read}")
    return names


def manifest(dest, keys):
    previous = json.loads((BASE / "manifest.json").read_bytes())
    assert previous["revision"] == PARENT
    files = previous["files"].copy()
    # The standalone reader and desktop server both resolve a full edition by its own hash.
    # Preserve that contract, even when the previous edition is not packaged with a study.
    for key in files:
        copyfile(BASE / (key + ".bin"), dest / (key + ".bin"))
    for key in sorted(keys):
        assert key not in files and key.startswith("ob-")
        files[key] = digest(dest / (key + ".bin"))
    data = {
        "schema": 1,
        "parent": PARENT,
        "layer": "observatory",
        "files": files,
        "sources": previous["sources"],
    }
    revision = sha256(encode(data)).hexdigest()[:12]
    return {**data, "revision": revision}


def build(check=False, national_only=False, first_hs22=False, first_prices=False):
    from verify import check_edition

    target = PUBLIC / "editions"
    check_edition(BASE)
    with TemporaryDirectory(dir=PUBLIC.parent) as tmp:
        dest = Path(tmp) / "stage"
        dest.mkdir()
        # A normal Windows user may not have permission to create directory symlinks.
        copytree(BASE, Path(tmp) / PARENT)
        tables = compile_tables(dest, national_only, first_hs22, first_prices)
        meta = manifest(dest, tables)
        revision = meta["revision"]
        content = encode(meta)
        atomic(dest / "manifest.json", content)
        check_edition(dest, revision)
        current = target / "current.json"
        final = target / revision
        if check:
            ref = json.loads(current.read_bytes())
            if ref != meta:
                changed = [k for k, v in meta["files"].items() if ref["files"].get(k) != v]
                raise ValueError(
                    f"Edición distinta · {revision} · {len(changed)} tablas · {changed[:15]}"
                )
        if final.exists():
            if content != (final / "manifest.json").read_bytes():
                raise ValueError("Ya existe una edición con otro contenido")
            check_edition(final)
        elif check:
            raise ValueError(f"No existe la edición activa · {revision}")
        else:
            dest.rename(final)
        if not check:
            atomic(current, content)
    print("Edición reproducida" if check else "Edición seleccionada", revision)


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument(
        "--check", action="store_true", help="Reproducir la edición activa sin publicarla"
    )
    archive = cli.add_mutually_exclusive_group()
    archive.add_argument(
        "--first-prices",
        action="store_true",
        help="Reproducir la primera edición con cestas de precios, previa al directorio de países",
    )
    archive.add_argument(
        "--first-hs22",
        action="store_true",
        help="Reproducir la primera edición comercial, previa a las series de poder de compra",
    )
    archive.add_argument(
        "--national-only",
        action="store_true",
        help="Reproducir la primera entrega del Observatorio sin la ampliación HS22",
    )
    args = cli.parse_args()
    build(args.check, args.national_only, args.first_hs22, args.first_prices)
