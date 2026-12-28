"""Exercise the local recovery copy without external services or a user repository."""

from hashlib import sha256
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest import TestCase
from zipfile import ZipFile

from observatory.backup import FOLDER, git, history, verify


class LocalCopy(TestCase):
    def setUp(self):
        temp = TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name)
        self.path = self.root / "backup.zip"
        self.entries = {"GeoMap.zip": b"data", "GeoMap.bundle": b"git", "INICIO.txt": b"text"}

    def write(self, altered=False, extra=False):
        sums = "".join(f"{sha256(v).hexdigest()}  {k}\n" for k, v in self.entries.items())
        with ZipFile(self.path, "w") as archive:
            for k, v in self.entries.items():
                archive.writestr(FOLDER + k, b"modified" if altered and k == "GeoMap.zip" else v)
            if extra:
                archive.writestr("extra", b"unlisted")
            archive.writestr(FOLDER + "SHA256SUMS", sums)

    def test_inventory_detects_missing_or_damaged_components(self):
        self.write()
        verify(self.path)
        self.write(altered=True)
        with self.assertRaisesRegex(ValueError, "Huella distinta"):
            verify(self.path)
        self.write(extra=True)
        with self.assertRaisesRegex(ValueError, "Rutas inesperadas"):
            verify(self.path)
        del self.entries["GeoMap.bundle"]
        self.write()
        with self.assertRaisesRegex(ValueError, "piezas"):
            verify(self.path)

    def test_bundle_clones_one_branch_without_untracked_or_other_work(self):
        repo = self.root / "repo"
        git("init", "--quiet", "--initial-branch=local/test", str(repo), root=self.root)

        def commit(text):
            (repo / "sample").write_text(text, encoding="utf-8")
            git("add", "sample", root=repo)
            git(
                "-c",
                "user.name=GeoMap",
                "-c",
                "user.email=test@example.org",
                "-c",
                "commit.gpgSign=false",
                "commit",
                "-m",
                text,
                root=repo,
            )

        commit("first")
        git("switch", "--quiet", "-c", "unrelated", root=repo)
        commit("other")
        other = git("rev-parse", "HEAD", root=repo)
        git("switch", "--quiet", "local/test", root=repo)
        commit("second")
        (repo / "untracked").write_bytes(b"not in snapshot")
        (repo / "sample").write_bytes(b"changed")
        branch, head, bundle = history(self.root, repo)
        copy = self.root / "recovered"
        git("clone", "--quiet", "--branch", branch, str(bundle), str(copy), root=self.root)
        self.assertEqual(git("rev-parse", "HEAD", root=copy), head)
        self.assertEqual(git("rev-list", "--count", "HEAD", root=copy), "2")
        self.assertNotIn(other, git("rev-list", "--all", root=copy).splitlines())
        self.assertEqual((copy / "sample").read_text(encoding="utf-8"), "second")
        self.assertFalse((copy / "untracked").exists())
