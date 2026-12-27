"""Only files from the reviewed catalogue may be read by the compilers."""

from hashlib import sha256
import json
from pathlib import Path
from urllib.parse import urlparse
from urllib.request import urlopen
import re
from shutil import copyfileobj
from tempfile import NamedTemporaryFile

if not __debug__:
    raise RuntimeError(
        "La compilación requiere las comprobaciones activas. Ejecuta Python sin -O."
    )


HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
CACHE = HERE / "cache"
PUBLIC = ROOT / "apps/atlas/public"
LOCK = json.loads((HERE / "sources.lock.json").read_text())
ACCEPTED = {
    "CC-BY-4.0",
    "public-domain",
    "Copernicus-DEM",
    "ODbL-1.0",
    "Etalab-2.0",
    "internal",
}


def digest(path):
    h = sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(1024 * 1024), b""):
            h.update(chunk)
    return h.hexdigest()


def validate_metadata(name, meta):
    if meta.get("license") not in ACCEPTED or not str(meta.get("credit") or "").strip():
        raise ValueError(f"No hay autorización y crédito para {name}")
    if not re.fullmatch(r"[a-f0-9]{64}", meta.get("sha256", "")):
        raise ValueError(f"Sin huella de archivo válida para {name}")
    if (
        not re.fullmatch(r"[a-zA-Z0-9_./-]+", name)
        or Path(name).is_absolute()
        or ".." in Path(name).parts
    ):
        raise ValueError(f"Ruta de fuente no válida: {name}")
    if "url" in meta:
        u = urlparse(meta["url"])
        if (u.scheme, u.netloc) != ("https", "raw.githubusercontent.com") or Path(
            name
        ).name != name:
            raise ValueError(f"Origen remoto sin revisar: {name}")
        if meta["license"] == "internal" or not re.fullmatch(
            r"/[^/]+/[^/]+/(?:[a-f0-9]{40}|v[0-9.]+)/.+", u.path
        ):
            raise ValueError(
                f"La versión o los derechos de descarga deben revisarse: {name}"
            )


def source(name):
    meta = LOCK[name]
    validate_metadata(name, meta)
    path = (CACHE if "url" in meta else ROOT) / name
    if not path.exists() and "url" in meta:
        CACHE.mkdir(parents=True, exist_ok=True)
        print(f"Descargando {name}...")
        with NamedTemporaryFile(dir=CACHE, delete=False) as file:
            temp = Path(file.name)
        try:
            with urlopen(meta["url"], timeout=100) as response, temp.open("wb") as file:
                copyfileobj(response, file, 1024 * 1024)
            if digest(temp) != meta["sha256"]:
                raise ValueError(
                    f"El archivo recibido no coincide con la versión fijada de {name}"
                )
            temp.replace(path)
        finally:
            temp.unlink(missing_ok=True)
    if path.is_symlink() or digest(path) != meta["sha256"]:
        raise ValueError(f"Revisar el cambio de versión de {name}")
    return path


def features(name):
    return json.loads(source(name).read_bytes())["features"]


def code(p):
    # WRI uses ISO3 here, except KOS. Keep Natural Earth's other local codes intact.
    adm = p["ADM0_A3"]
    return {"PSX": "PSE", "SAH": "ESH"}.get(adm, adm)


def encode(data):
    return json.dumps(
        data, separators=(",", ":"), ensure_ascii=False, allow_nan=False
    ).encode()


def atomic(path, content):
    path.parent.mkdir(parents=True, exist_ok=True)
    with NamedTemporaryFile(dir=path.parent, delete=False) as out:
        out.write(content)
        name = out.name
    Path(name).replace(path)
