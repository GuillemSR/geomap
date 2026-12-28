"""Exercise the local restore protocol using a tiny edition in a disposable directory."""

from hashlib import sha256
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest import TestCase
from unittest.mock import patch
from zipfile import ZipFile

from sources import encode

from observatory import restore


def fingerprint(raw):
    return sha256(raw).hexdigest()


class RestoreDesktop(TestCase):
    def setUp(self):
        temp = TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.dir = Path(temp.name)
        self.root = self.dir / "public" / "editions"
        (self.root / restore.PARENT).mkdir(parents=True)
        self.previous = self.root / "current.json"
        self.previous.write_bytes(b"edicion local")
        self.table = b"copia de prueba"
        self.digest = fingerprint(self.table)
        meta = {
            "layer": "observatory",
            "parent": restore.PARENT,
            "files": {"ob-example": self.digest},
        }
        self.key = fingerprint(encode(meta))[:12]
        self.meta = encode(dict(meta, revision=self.key))
        self.zip = self.dir / "demo.zip"
        known = patch.dict(restore.KNOWN, {self.key: fingerprint(self.meta)})
        known.start()
        self.addCleanup(known.stop)
        # Numerical audit is exercised on full releases by --check --all.
        validator = patch("observatory.restore.check_edition")
        self.audit = validator.start()
        self.addCleanup(validator.stop)

    def prepare(self, content=None, header=None):
        with ZipFile(self.zip, "w") as archive:
            archive.writestr(restore.PREFIX + "current.json", header or self.meta)
            archive.writestr(restore.PREFIX + self.key + "/manifest.json", self.meta)
            archive.writestr(
                restore.PREFIX + "objetos/" + self.digest + ".bin", content or self.table
            )
            archive.writestr("../no-es-dato", b"texto")
            archive.writestr("GeoMap/iniciar.mjs", b"otro texto")

    def test_check_then_restore(self):
        self.prepare()
        restore.restore(self.zip, check=True, root=self.root)
        self.assertEqual(self.previous.read_bytes(), b"edicion local")
        self.assertFalse((self.root / self.key).exists())
        restore.restore(self.zip, all_editions=True, root=self.root)
        restore.restore(self.zip, revision=self.key, root=self.root)
        self.assertEqual(self.previous.read_bytes(), self.meta)
        self.assertEqual((self.root / self.key / "ob-example.bin").read_bytes(), self.table)
        self.assertEqual(
            {f.name for f in (self.root / self.key).iterdir()}, {"manifest.json", "ob-example.bin"}
        )
        self.assertEqual({p.name for p in self.dir.iterdir()}, {"demo.zip", "public"})

    def test_bad_content_preserves_current(self):
        for bad in [{"content": b"modificado"}, {"header": b"otra edicion"}]:
            with self.subTest(bad=bad):
                self.prepare(**bad)
                with self.assertRaises(ValueError):
                    restore.restore(self.zip, root=self.root)
                self.assertEqual(self.previous.read_bytes(), b"edicion local")
                self.assertFalse((self.root / self.key).exists())

    def test_no_overwrite(self):
        self.prepare()
        target = self.root / self.key
        target.mkdir()
        (target / "manifest.json").write_bytes(b"existente")
        with self.assertRaisesRegex(ValueError, "otro contenido"):
            restore.restore(self.zip, root=self.root)
        self.assertEqual(self.previous.read_bytes(), b"edicion local")
        self.assertEqual((target / "manifest.json").read_bytes(), b"existente")
        self.assertFalse((target / "ob-example.bin").exists())
