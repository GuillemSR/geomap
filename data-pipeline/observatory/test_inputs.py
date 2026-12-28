"""Run without network, browser or scientific Python packages."""

from hashlib import sha256
from io import BytesIO
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest import TestCase
from unittest.mock import patch
from urllib.error import HTTPError

from observatory.engine import Archive, load_pins


class PinnedSources(TestCase):
    def setUp(self):
        temp = TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.store = Path(temp.name)
        self.key = "example.csv"
        self.pin = {
            "url": next(iter(load_pins().values()))["url"],
            "sha256": sha256(b"abc").hexdigest(),
            "bytes": 3,
        }
        self.archive = Archive(self.store, {self.key: self.pin}, store=self.store)

    @patch("observatory.engine.sleep")
    @patch("observatory.engine.urlopen")
    def test_interrupted_and_busy(self, fetch, pause):
        fetch.side_effect = [
            HTTPError(self.pin["url"], 503, "Temporal", None, None),
            BytesIO(b"ab"),
            BytesIO(b"abc"),
        ]
        self.assertEqual(self.archive.ensure(self.key).read_bytes(), b"abc")
        self.assertFalse(self.archive.read)
        self.assertEqual(self.archive.raw(self.key).read_bytes(), b"abc")
        self.assertEqual(fetch.call_count, 3)
        self.assertEqual(pause.call_count, 2)
        self.assertEqual(self.archive.read, {self.key})
        self.assertEqual(list(self.store.iterdir()), [self.store / self.key])

    @patch("observatory.engine.urlopen")
    def test_mutated_response(self, fetch):
        for content in [b"def", b"abcdef"]:
            fetch.return_value = BytesIO(content)
            with self.assertRaises(ValueError):
                self.archive.raw(self.key)
            self.assertFalse(list(self.store.iterdir()))
            self.assertFalse(self.archive.read)
        self.assertEqual(fetch.call_count, 2)

    @patch("observatory.engine.urlopen")
    def test_preserve_local_changes(self, fetch):
        path = self.store / self.key
        path.write_bytes(b"def")
        with self.assertRaisesRegex(ValueError, "Ha cambiado"):
            self.archive.raw(self.key)
        fetch.assert_not_called()
        self.assertEqual(path.read_bytes(), b"def")

    @patch("observatory.engine.urlopen")
    def test_skip_permanent_http_error(self, fetch):
        fetch.side_effect = HTTPError(self.pin["url"], 404, "No existe", None, None)
        with self.assertRaises(HTTPError):
            self.archive.raw(self.key)
        fetch.assert_called_once()
        self.assertFalse(list(self.store.iterdir()))
