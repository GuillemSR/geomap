"""Regression checks for the static edition contract, no download required."""

import contextlib
import gzip
import io
import json
from pathlib import Path
from shutil import copytree
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

from sources import LOCK, PUBLIC, digest, validate_metadata
from verify import (
    ANNUAL,
    check_bundle,
    check_monthly,
    check_edition,
    check_historic_union,
)
from select_edition import select_edition


class ReleaseTests(unittest.TestCase):
    def setUp(self):
        cache = TemporaryDirectory()
        self.addCleanup(cache.cleanup)
        self.base = Path(cache.name) / "public"
        self.folder = self.base / "editions"
        self.current = self.folder / "current.json"

    def test_gas_entries_with_duplicates_missing_measurements_or_conflicts(self):
        from extract_entries import aggregate

        self.assertEqual(
            aggregate({1: {0}, 2: {100, 150}, 3: set(), 5: {99, 99}}),
            [99, 2, 1, 1, 1, 5],
        )
        self.assertEqual(aggregate({1: {0}}), [0, 1, 1, 0, 1, 1])
        self.assertEqual(aggregate({1: {3, 4}, 2: set()}), [None, 0, 0, 1, None, None])

    def test_requires_credit_rights_digest_and_reviewed_location(self):
        meta = LOCK["nrg_ti_gas.csv"]
        validate_metadata("nrg_ti_gas.csv", meta)
        for override in [
            {"license": ""},
            {"license": "internal"},
            {"credit": " "},
            {"sha256": "unexpected"},
            {"url": "file:///tmp/other"},
        ]:
            with self.subTest(override=override), self.assertRaises(ValueError):
                validate_metadata("nrg_ti_gas.csv", dict(meta, **override))
        with self.assertRaises(ValueError):
            validate_metadata("../unknown.csv", meta)

    def test_truncated_edition_keeps_previous_default(self):
        copytree(PUBLIC, self.base)
        before = self.current.read_bytes()
        (self.folder / ANNUAL / "catalogue.bin").write_bytes(b"partial download")
        with self.assertRaisesRegex(ValueError, "Huella incorrecta"):
            select_edition(self.base, ANNUAL)
        self.assertEqual(self.current.read_bytes(), before)

    def test_unknown_files_do_not_leak_into_a_release(self):
        copytree(PUBLIC, self.base)
        before = self.current.read_bytes()
        (self.base / "personal.csv").write_text("private")
        with (
            contextlib.redirect_stdout(io.StringIO()),
            self.assertRaisesRegex(ValueError, "personal.csv"),
        ):
            select_edition(self.base, ANNUAL)
        self.assertEqual(self.current.read_bytes(), before)

    def test_restore_and_switch_back_to_the_same_revision(self):
        copytree(PUBLIC, self.base)
        before = self.current.read_bytes()
        other = self.folder / ANNUAL / "manifest.json"
        expected = digest(other)
        self.current.write_text("invalid pointer")
        with contextlib.redirect_stdout(io.StringIO()):
            select_edition(self.base, ANNUAL)
            self.assertEqual(digest(self.current), expected)
            select_edition(self.base, json.loads(before)["revision"])
        self.assertEqual(self.current.read_bytes(), before)
        self.assertEqual(digest(other), expected)

    def test_mismatched_metadata_blocks_publication(self):
        path = PUBLIC / "editions" / ANNUAL
        with (
            patch.dict(
                LOCK,
                {
                    "plants-pinned.csv": dict(
                        LOCK["plants-pinned.csv"], credit="Changed"
                    )
                },
            ),
            self.assertRaisesRegex(ValueError, "registro de fuentes"),
        ):
            check_edition(path)

    def test_monthly_absences_remain_distinct_from_zero(self):
        blob = next((PUBLIC / "editions").glob("*/monthly.bin"))
        monthly = json.loads(gzip.decompress(blob.read_bytes()))
        check_monthly(monthly)
        for record in monthly["series"]["ESP"]["DZA"][12:24]:
            if record[1] is None:
                record[1] = 0
        with self.assertRaisesRegex(ValueError, "meses ausentes"):
            check_monthly(monthly)

    def test_group_after_brexit_requires_exact_membership_and_national_totals(self):
        editions = PUBLIC / "editions"
        gas = next(
            item
            for item in (
                json.loads(gzip.decompress(blob.read_bytes()))
                for blob in editions.glob("*/gas.bin")
            )
            if "membership" in item
        )
        check_historic_union(gas)
        gas["membership"]["2020"].append("GBR")
        with self.assertRaisesRegex(ValueError, "Afiliación histórica"):
            check_historic_union(gas)
        gas["membership"]["2020"].pop()
        gas["uk"]["2019"]["TOTAL"] += 1
        with self.assertRaisesRegex(ValueError, "no concilia en 2019"):
            check_historic_union(gas)

    def test_map_archive_must_match_the_reviewed_build(self):
        copytree(PUBLIC, self.base)
        (self.base / "cartography/global.pmtiles").write_bytes(b"PMTiles")
        with self.assertRaisesRegex(ValueError, "activo ha cambiado"):
            check_bundle(self.base)


if __name__ == "__main__":
    unittest.main()
