"""Switch the local default, leaving all published snapshots and URLs intact."""

import argparse
import json
import re
from sources import PUBLIC, atomic
from verify import check_bundle, check_edition


def select_edition(base, revision):
    if not re.fullmatch(r"[a-f0-9]{12}", revision):
        raise ValueError("Identificador de edición no válido")
    folder = base / "editions"
    target = folder / revision
    if not target.is_dir() or target.is_symlink():
        raise ValueError("La edición elegida no está disponible")
    # Verify the target even when the previous pointer is damaged. No
    # downloads or changes to data tables are needed during recovery.
    check_edition(target)
    pointer = folder / "current.json"
    previous = pointer.read_bytes() if pointer.exists() else None
    content = (target / "manifest.json").read_bytes()
    if previous == content:
        check_bundle(base)
        return
    atomic(pointer, content)
    try:
        check_bundle(base)
    except Exception:
        if previous is not None:
            atomic(pointer, previous)
        else:
            pointer.unlink(missing_ok=True)
        raise


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "revision", nargs="?", help="Sin argumentos se listan las ediciones disponibles"
    )
    selection = parser.parse_args().revision
    if selection:
        select_edition(PUBLIC, selection)
    else:
        folder = PUBLIC / "editions"
        active = json.loads((folder / "current.json").read_bytes())["revision"]
        for file in sorted(folder.glob("*/manifest.json")):
            data = json.loads(file.read_bytes())
            key = data["revision"]
            print(
                ("* " if key == active else "  ")
                + key
                + " · "
                + str(len(data["files"]))
                + " tablas"
            )


if __name__ == "__main__":
    main()
