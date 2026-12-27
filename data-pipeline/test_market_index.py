"""Verify the trading index with an independent, in-memory graph."""

import unittest
from unittest.mock import patch

from check_corridors import check_matrix


class DirectionalIndex(unittest.TestCase):
    def setUp(self):
        members = ["ESP", "PRT"] + [f"M{i:02}" for i in range(25)]
        codes = [*members, "DZA"]
        rows = [["ESP", "PRT", 25], ["DZA", "ESP", 61], ["DZA", "PRT", 23], ["PRT", "DZA", 7]]
        graph = {
            "ESP": [[1, 25], [27, 61]],
            "PRT": [[27, 7], [0, 25, 27, 23]],
            "DZA": [[0, 61, 1, 23], [1, 7]],
            "EU27": [[27, 7], [27, 84]],
        }
        periods = ["2022", "2023", "2024"]
        self.tables = {
            "market": {"areas": codes},
            "gas": {"members": members},
            "trade-ALL": {y: rows for y in periods},
            **{
                "matrix-" + country: {y: [graph.get(country, [[], []])] for y in periods}
                for country in [*codes, "EU27"]
            },
        }

    def check(self):
        # Exercise the all-goods slot without requiring any additional HS rows.
        with patch("check_corridors.PRODUCTS", {}):
            check_matrix(self.tables.__getitem__)

    def test_intra_union_flows_are_not_external(self):
        self.check()
        self.tables["matrix-EU27"]["2023"] = [[[27, 7], [27, 109]]]
        with self.assertRaisesRegex(ValueError, "Agregado"):
            self.check()

    def test_missing_duplicates_reverse_and_non_integer(self):
        for lane in ([], [0], [1, 7], [27, 60], [27, 61.0], [27, 61, 27, 61], [-1, 61], [28, 61]):
            with self.subTest(lane=lane), self.assertRaises(ValueError):
                self.tables["matrix-ESP"]["2022"] = [[[1, 25], lane]]
                self.check()

