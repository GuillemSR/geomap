"""Private, reproducible input copies without a network or a trusted incoming archive."""

from hashlib import sha256
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest import TestCase
from zipfile import ZipFile

from observatory.inputs import INDEX, PREFIX, index, preserve, verify


class LocalInputs(TestCase):
    def setUp(self):
        temp = TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name)
        self.cache = self.root / "source"
        self.dest = self.root / "recovered"
        self.files = {"countries.geojson": b"world", "observatory/series.csv": b"esp"}
        self.pins = {}
        for name, blob in self.files.items():
            path = self.cache / name
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_bytes(blob)
            self.pins[name] = {"sha256": sha256(blob).hexdigest(), "bytes": len(blob)}
        self.pins["countries.geojson"].pop("bytes")
        self.output = self.root / "copies"

    def test_roundtrip(self):
        (self.cache / "private.txt").write_text("never include")
        copy = preserve(self.cache, self.output, self.pins)
        self.assertEqual(copy, preserve(self.cache, self.output, self.pins))
        with ZipFile(copy) as archive:
            self.assertEqual(set(archive.namelist()), {INDEX, *(PREFIX + k for k in self.files)})
        self.assertEqual(verify(copy, self.pins), 0)
        self.assertFalse(self.dest.exists())
        self.assertEqual(verify(copy, self.pins, self.dest), 2)
        self.assertEqual(verify(copy, self.pins, self.dest), 0)
        for key, blob in self.files.items():
            self.assertEqual((self.dest / key).read_bytes(), blob)

    def test_modified_input(self):
        changed = self.cache / "observatory/series.csv"
        changed.write_bytes(b"bad")
        with self.assertRaisesRegex(ValueError, "se conserva"):
            preserve(self.cache, self.output, self.pins)
        self.assertEqual(changed.read_bytes(), b"bad")
        self.assertFalse(list(self.output.iterdir()))

    def test_modified_destination(self):
        copy = preserve(self.cache, self.output, self.pins)
        conflict = self.dest / "observatory/series.csv"
        conflict.parent.mkdir(parents=True)
        conflict.write_bytes(b"old")
        with self.assertRaisesRegex(ValueError, "se conserva"):
            verify(copy, self.pins, self.dest)
        self.assertEqual(conflict.read_bytes(), b"old")
        self.assertFalse((self.dest / "countries.geojson").exists())

    def test_whole_archive_checked_before_install(self):
        path = self.root / "test.zip"
        for case in ["added", "modified", "short", "missing", "metadata"]:
            with self.subTest(case=case):
                entries = {PREFIX + k: v for k, v in self.files.items()}
                entries[INDEX] = index(self.pins)
                name = PREFIX + "observatory/series.csv"
                if case == "added":
                    entries["../other.txt"] = b"no"
                elif case == "modified":
                    entries[name] = b"bad"
                elif case == "short":
                    entries[name] = b""
                elif case == "missing":
                    del entries[name]
                else:
                    entries[INDEX] = b"{}"
                with ZipFile(path, "w") as archive:
                    for key, data in entries.items():
                        archive.writestr(key, data)
                with self.assertRaises(ValueError):
                    verify(path, self.pins, self.dest)
                self.assertFalse((self.dest / "countries.geojson").exists())
                self.assertFalse((self.root / "other.txt").exists())
