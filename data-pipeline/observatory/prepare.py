"""Run the edition compiler in the current Python or in the dedicated research environment."""

import os
import subprocess
import sys
import venv
from pathlib import Path

HERE = Path(__file__).resolve().parent
ENV = HERE.parents[1] / ".venv" / "geomap-6"
LOCAL = ENV / ("Scripts/python.exe" if os.name == "nt" else "bin/python")
DEPS = HERE / "requirements.txt"


def run(arguments):
    if not __debug__:
        raise SystemExit("Ejecuta Python sin -O para habilitar las comprobaciones.")
    if "--install" in arguments:
        arguments.remove("--install")
        if not LOCAL.is_file():
            if ENV.exists():
                raise SystemExit(f"El directorio {ENV} ya existe sin intérprete Python.")
            print("Preparando el entorno local para GeoMap 6 ·", ENV, flush=True)
            venv.EnvBuilder(with_pip=True).create(ENV)
        subprocess.run(
            [
                str(LOCAL),
                "-I",
                "-m",
                "pip",
                "install",
                "--disable-pip-version-check",
                "--only-binary=:all:",
                "-r",
                str(DEPS),
            ],
            check=True,
        )
    # Honour an explicitly selected environment when no dedicated one exists.
    cmd = [str(LOCAL), "-E", "-s"] if LOCAL.is_file() else [sys.executable]
    result = subprocess.run([*cmd, str(HERE / "build.py"), *arguments], check=False)
    return result.returncode


if __name__ == "__main__":
    sys.exit(run(sys.argv[1:]))
