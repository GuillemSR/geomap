"""Compile immutable v6 tables over a hash-verified copy of the Atlas catalogue."""

import argparse
from hashlib import sha256
import json
from pathlib import Path
from shutil import copyfile
import sys
from tempfile import TemporaryDirectory

sys.path.insert(0,str(Path(__file__).resolve().parents[1]))

from observatory import world, territory, spain, international, regional, fiscal, domestic, accounts, energy
from observatory.engine import Archive, BASE, PARENT, PUBLIC, load_pins
from sources import atomic, digest, encode


def compile_tables(dest):
    pins=load_pins()
    archive=Archive(dest,pins)
    for provider in (territory,world,international,spain,regional,fiscal,domestic,accounts):
        provider.build(archive)
        print(provider.__name__,len(archive.items),"indicadores acumulados",flush=True)
    if energy.CSV in pins:
        energy.build(archive)
    names=archive.finish()
    if archive.read != pins.keys():
        raise ValueError(f"Hay archivos sin uso · {set(pins)-archive.read}")
    return names


def manifest(dest,keys):
    previous=json.loads((BASE/"manifest.json").read_bytes())
    assert previous["revision"]==PARENT
    files=previous["files"].copy()
    # The standalone reader and desktop server both resolve a full edition by its own hash.
    # Preserve that contract, even when the previous edition is not packaged with a study.
    for key in files:
        copyfile(BASE/(key+".bin"),dest/(key+".bin"))
    for key in sorted(keys):
        assert key not in files and key.startswith("ob-")
        files[key]=digest(dest/(key+".bin"))
    data=dict(schema=1,parent=PARENT,layer="observatory",files=files,sources=previous["sources"])
    revision=sha256(encode(data)).hexdigest()[:12]
    return dict(**data,revision=revision)


def build(check=False):
    from verify import check_edition
    target=PUBLIC/"editions"
    check_edition(BASE)
    with TemporaryDirectory(dir=PUBLIC.parent) as tmp:
        dest=Path(tmp)/"stage"
        dest.mkdir()
        (Path(tmp)/PARENT).symlink_to(BASE,target_is_directory=True)
        tables=compile_tables(dest)
        meta=manifest(dest,tables)
        revision=meta["revision"]
        content=encode(meta)
        atomic(dest/"manifest.json",content)
        check_edition(dest,revision)
        current=target/"current.json"
        final=target/revision
        if check:
            ref=json.loads(current.read_bytes())
            if ref!=meta:
                changed=[k for k,v in meta["files"].items() if ref["files"].get(k)!=v]
                raise ValueError(f"Edición distinta · {revision} · {len(changed)} tablas · {changed[:15]}")
        if final.exists():
            if content!=(final/"manifest.json").read_bytes():
                raise ValueError("Ya existe una edición con otro contenido")
            check_edition(final)
        elif check:
            raise ValueError(f"No existe la edición activa · {revision}")
        else:
            dest.rename(final)
        if not check:
            atomic(current,content)
    print("Edición reproducida" if check else "Edición seleccionada", revision)


if __name__=="__main__":
    cli=argparse.ArgumentParser(description=__doc__)
    cli.add_argument("--check", action="store_true",help="Reproducir la edición activa sin publicarla")
    build(cli.parse_args().check)
