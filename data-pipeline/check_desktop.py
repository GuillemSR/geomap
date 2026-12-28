"""Validate the extracted desktop package, including HTTP byte ranges and a rejected corrupt file."""

import argparse
import json
import os
import shutil
import socket
import subprocess
import time
from hashlib import sha256
from html.parser import HTMLParser
from http.client import HTTPConnection
from pathlib import Path
from tempfile import TemporaryDirectory
from urllib.parse import unquote
from zipfile import ZipFile

from package_desktop import DEST, EXAMPLES
from sources import ROOT
from verify import require


class LocalDocument(HTMLParser):
    def __init__(self, path):
        super().__init__()
        self.ids = set()
        self.urls = []
        self.backup = []
        self.tables = []
        self.articles = 0
        self.images = 0
        self.screenshots = 0
        self.feed(path.read_text(encoding="utf-8"))
        self.close()

    def handle_starttag(self, tag, attrs):
        require(tag != "script", "La guía y los informes deben ser estáticos")
        for key, value in attrs:
            if key == "id":
                self.ids.add(value)
            if key not in ("href", "src") or not value:
                continue
            if value.startswith("data:application/json;"):
                self.backup.append(json.loads(unquote(value.split(",", 1)[1])))
            elif value.startswith("data:text/csv;"):
                self.tables.append(unquote(value.split(",", 1)[1]).encode("utf-8"))
            elif value.startswith("data:image/"):
                self.images += 1
                if tag == "image" and value.startswith("data:image/jpeg;base64,/9j/"):
                    self.screenshots += 1
            elif not value.startswith("https://"):
                self.urls.append(value)
        if tag == "article":
            self.articles += 1


def check_examples(directory):
    guide = LocalDocument(directory / "Guia.html")
    require(
        {f"p{i}" for i in range(1, 25)} <= guide.ids,
        "La guía de investigación está incompleta",
    )
    for link in guide.urls:
        if link.startswith("#"):
            require(link[1:] in guide.ids, f"Destino interno ausente {link}")
        else:
            require((directory / link).is_file(), f"Falta {link} en la guía")
    for key, count in (("mediterraneo", 8), ("almeria", 9), ("baterias", 10)):
        base = directory / "Ejemplos"
        source = json.loads((base / f"{key}.json").read_bytes())
        report = LocalDocument(base / f"informe-{key}.html")
        point = "almeria" if key == "almeria" else "mazara"
        if key == "baterias":
            folder = "evidencia"
            tables = ("redes.csv", "aportes.csv")
        else:
            folder = "balances"
            tables = (f"{point}-a.csv", f"{point}-b.csv")
        for csv in tables:
            require(
                (base / csv).read_bytes()
                == (ROOT / "docs" / "geomap-v4" / folder / csv).read_bytes(),
                f"La tabla {csv} difiere del ejemplo verificado",
            )
        require(
            report.articles == len(source["entries"]) == count
            and report.images == (0 if key == "baterias" else 4)
            and report.tables
            == ([(base / "aportes.csv").read_bytes()] if key == "baterias" else [])
            and all(
                link.startswith("#") and link[1:] in report.ids for link in report.urls
            ),
            f"Contenido o enlaces inesperados en el informe de {key}",
        )
        for view in source["entries"]:
            require(
                len(view.pop("study")["comments"]) == 1,
                f"Falta la anotación del ejemplo {key}",
            )
            view["note"] = view["caveat"] = ""
        require(
            report.backup == [source],
            f"El informe de {key} no reproduce las consultas sin campos privados",
        )
    print("✓ Guía, enlaces y recuperación de las 27 consultas de ejemplo")


def check_research(directory: Path, required: bool):
    meta = json.loads((directory / "sitio/editions/current.json").read_bytes())
    if "ob-catalog" in meta["files"]:
        docs = directory / "Inventario"
        summary = (docs / "INVENTARIO.md").read_text(encoding="utf-8")
        require(meta["revision"] in summary, "El inventario corresponde a otra edición")
        for title in ("series.csv", "cobertura.csv"):
            require(
                (docs / title).stat().st_size > 10000,
                f"Inventario incompleto · {title}",
            )
    source = directory / "Observatorio.html"
    if not source.exists() and not required:
        return
    guide = LocalDocument(source)
    require(guide.screenshots == guide.articles == 16, "Faltan capturas del Observatorio")
    require(
        len(guide.backup) == len(EXAMPLES),
        "Faltan descargas de la guía del Observatorio",
    )
    require(
        all(link.startswith("#") and link[1:] in guide.ids for link in guide.urls),
        "Guía con enlaces incompletos",
    )
    folder = directory / "Ejemplos"
    panel = LocalDocument(folder / "panorama-espana.html")
    require(
        panel.articles == 12 and len(panel.tables) == len(panel.backup) == 1,
        "Panel nacional sin el detalle, la consulta o el CSV",
    )
    entries = panel.backup[0]["entries"]
    require(
        len(entries) == 1
        and entries[0]["revision"] == meta["revision"]
        and entries[0]["scene"]["watch"]["area"] == "ESP"
        and entries[0]["scene"]["watch"]["board"]["preset"] == "profile"
        and panel.tables[0].count(meta["revision"].encode()) == 12
        and all(link.startswith("#") and link[1:] in panel.ids for link in panel.urls),
        "El panorama de España usa otra edición o tiene enlaces incompletos",
    )
    identifiers = set()
    for key, n in EXAMPLES.items():
        doc = json.loads((folder / f"{key}.json").read_bytes())
        report = LocalDocument(folder / f"informe-{key}.html")
        require(
            len(doc["entries"]) == report.articles == n, f"Ejemplo incompleto · {key}"
        )
        require(
            doc in guide.backup and report.backup == [doc],
            f"Consultas distintas en {key}",
        )
        require(
            all(
                link.startswith("#") and link[1:] in report.ids for link in report.urls
            ),
            f"Enlaces incompletos en {key}",
        )
        for view in doc["entries"]:
            require(
                view["revision"] == meta["revision"]
                and len(view["study"]["comments"]) == 1,
                f"Revisa la edición del caso {key}",
            )
            require(view["id"] not in identifiers, f"Vista repetida en {key}")
            identifiers.add(view["id"])
    print(
        f"✓ Guía del Observatorio y {len(identifiers)} vistas recuperables de {len(EXAMPLES)} investigaciones"
    )


def check_server(directory: Path, exchange: bool = False):
    with socket.socket() as vacant:
        vacant.bind(("127.0.0.1", 0))
        port = vacant.getsockname()[1]
    command = [shutil.which("node") or "node", "iniciar.mjs"]
    env = dict(os.environ, GEOMAP_PORT=str(port))

    def request(path, status, method="GET", **headers):
        conn = HTTPConnection("127.0.0.1", port, timeout=5)
        try:
            conn.request(method, path, headers=headers)
            response = conn.getresponse()
            require(
                response.status == status,
                f"{path} · {response.status}, se esperaba {status}",
            )
            return response.headers, response.read()
        finally:
            conn.close()

    with subprocess.Popen(command, cwd=directory, env=env) as server:
        try:
            deadline = time.monotonic() + 10
            while True:
                try:
                    headers, data = request("/?v=prueba", 200)
                    break
                except ConnectionRefusedError:
                    if server.poll() is not None or time.monotonic() >= deadline:
                        raise
                    time.sleep(0.05)
            require(
                b"GeoMap" in data and headers.get("Content-Security-Policy"),
                "Falta la portada o su política de contenido",
            )
            path = "/cartography/earth.pmtiles"
            tiles = (directory / "sitio" / path.lstrip("/")).read_bytes()
            info, empty = request(path, 200, "HEAD")
            require(
                not empty and int(info["Content-Length"]) == len(tiles),
                "Longitud inesperada",
            )
            for interval, expected in [
                ("0-126", tiles[:127]),
                ("-15", tiles[-15:]),
                (str(len(tiles) - 17) + "-", tiles[-17:]),
            ]:
                info, chunk = request(path, 206, Range="bytes=" + interval)
                require(
                    chunk == expected and info.get("Content-Range"),
                    "Rango de cartografía erróneo",
                )
            request(path, 416, Range=f"bytes={len(tiles)}-")
            request(path, 304, **{"If-None-Match": info["ETag"]})
            request("/", 405, "POST")
            request("/archivos.json", 404)
            request("/iniciar.mjs", 404)
            request("/data/raw", 404)
            checksums = json.loads((directory / "archivos.json").read_bytes())
            tables = {
                name: h
                for name, h in checksums.items()
                if name.startswith("editions/") and name.endswith(".bin")
            }
            pool = directory / "sitio/editions/objetos"
            require(
                {p.stem for p in pool.glob("*.bin")} == set(tables.values()),
                "Tablas compartidas incompletas",
            )
            for name, digest in tables.items():
                meta, data = request("/" + name, 200)
                require(
                    sha256(data).hexdigest() == digest
                    and meta["ETag"] == '"' + digest + '"',
                    f"Ruta incompatible en la distribución: {name}",
                )
            request("/editions/objetos/" + next(iter(tables.values())) + ".bin", 404)
            print(f"✓ Verificadas {len(tables)} rutas históricas y actuales")
            # Modify only the extracted throwaway copy. The server must also catch
            # damage after startup and allow reads to resume when it is restored.
            name = next((k for k in tables if "/ob-hs-p-" in k), next(iter(tables)))
            test_path = pool / (tables[name] + ".bin")
            original = test_path.read_bytes()
            try:
                test_path.write_bytes(original[:10])
                request("/" + name, 500)
            finally:
                test_path.write_bytes(original)
            require(request("/" + name, 200)[1] == original, "No se recuperó la tabla")
            print(
                "✓ Se rechaza una tabla truncada durante la sesión y se recupera al restaurarla"
            )
            if exchange:
                subprocess.run(
                    [command[0], "apps/atlas/portable/exchange.mjs"],
                    cwd=ROOT,
                    env=env,
                    check=True,
                    timeout=180,
                )
        finally:
            server.terminate()
            server.wait(timeout=10)
    # This file is in the throwaway copy. The ZIP always remains untouched.
    (directory / "sitio" / "index.html").write_bytes(b"truncado")
    invalid = subprocess.run(
        command, cwd=directory, env=env, capture_output=True, timeout=8, check=False
    )
    require(
        invalid.returncode != 0 and b"Archivo incompleto" in invalid.stderr,
        "Se ha admitido una portada modificada",
    )
    print("✓ Servidor local, rangos, caché y rechazo de un archivo truncado")


def check_size(archive):
    mib = 1048576
    size = DEST.stat().st_size
    previous_size = 61_609_554  # Paquete de Relaciones auditado en diciembre de 2026
    paths = json.loads(archive.read("GeoMap/archivos.json"))
    tables = {
        key: value
        for key, value in paths.items()
        if key.startswith("editions/") and key.endswith(".bin")
    }
    objects = {
        value: archive.getinfo(
            "GeoMap/sitio/editions/objetos/" + value + ".bin"
        ).compress_size
        for value in set(tables.values())
    }
    # Keep the original constraint for the original catalogue. Extra layers
    # are budgeted separately. Measurements count each physical object once.
    additions = {v for key, v in tables.items() if "/ob-" in key}
    if not additions:
        reduction = previous_size - size
        require(
            reduction >= 20 * mib,
            "El ZIP no alcanza el ahorro de 20 MiB respecto a Relaciones",
        )
        print(f"✓ Ahorro de {reduction / mib:.2f} MiB respecto a Relaciones")
        return
    hs = {v for key, v in tables.items() if "/ob-hs-" in key}
    financial = sum(objects[v] for v in additions - hs)
    trade = sum(objects[v] for v in hs)
    shared = sum(objects[v] for v in tables.values()) - sum(objects.values())
    require(shared >= 20 * mib, "Hay menos de 20 MiB ahorrados al compartir tablas")
    require(financial <= 12 * mib, "Las tablas del Observatorio superan 12 MiB")
    require(trade <= 138 * mib, "Las tablas de mercancías superan 138 MiB")
    # The optional companion adds 16 JPEG captures, 7 notebooks and 7 HTML reports.
    companion = sum(
        file.compress_size
        for file in archive.infolist()
        if file.filename in {"GeoMap/Observatorio.html", "GeoMap/Ejemplos/panorama-espana.html"}
        or file.filename.startswith("GeoMap/Inventario/")
        or file.filename.rsplit("/", 1)[-1]
        in {name for k in EXAMPLES for name in (k + ".json", "informe-" + k + ".html")}
    )
    require(companion <= 4 * mib, "El material de investigación supera 4 MiB")
    require(
        size - financial - trade - companion <= 42 * mib,
        "El resto del ZIP supera 42 MiB",
    )
    print(
        f"✓ ZIP {size / mib:.2f} MiB · Observatorio {financial / mib:.2f} · BACI {trade / mib:.2f} · documentos de investigación {companion / mib:.2f} · ahorro por tablas compartidas {shared / mib:.2f} MiB"
    )


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--browser",
        action="store_true",
        help="Repetir Playwright contra el servidor extraído",
    )
    parser.add_argument(
        "--exchange",
        action="store_true",
        help="Trasladar un caso al HTML y recuperar un cuaderno histórico",
    )
    parser.add_argument(
        "--guide", action="store_true", help="Exigir la guía completa de investigación"
    )
    args = parser.parse_args()
    with TemporaryDirectory() as home:
        with ZipFile(DEST) as archive:
            require(archive.testzip() is None, "ZIP no válido")
            check_size(archive)
            archive.extractall(home)
        directory = Path(home) / "GeoMap"
        check_examples(directory)
        check_research(directory, args.guide)
        if args.browser:
            npm = shutil.which("npm") or "npm"
            subprocess.run(
                [npm, "run", "test:e2e"],
                cwd=ROOT,
                env=dict(os.environ, ATLAS_PACKAGE_DIR=str(directory)),
                check=True,
            )
        check_server(directory, args.exchange)


if __name__ == "__main__":
    main()
