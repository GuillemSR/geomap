from unittest import TestCase

from observatory.engine import (
    Series,
    all_periods,
    level,
    load_pins,
    regular,
    validate_pin,
    year_before,
)
from observatory.income import period_average
from observatory.spain import StatisticalExtract
from observatory.territory import REGION
from observatory.world import dictionary, pyramid_counts


class ObservationTests(TestCase):
    def item(self, freq="A"):
        return Series({"id": "test", "freq": freq, "digits": 2})

    def test_only_complete_months_deflate_their_period(self):
        levels = {f"2019-{m:02}": m for m in range(1, 13)}
        self.assertEqual(period_average(levels, "2019-Q1"), 2)
        self.assertEqual(period_average(levels, "2019-Q4"), 11)
        self.assertEqual(period_average(levels, "2019"), 6.5)
        levels["2019-02"] = 0
        self.assertIsNone(period_average(levels, "2019-Q1"))
        del levels["2019-02"]
        self.assertIsNone(period_average(levels, "2019-Q1"))
        self.assertIsNone(period_average(levels, "2019"))
        self.assertIsNone(period_average(levels, "2020"))
        with self.assertRaises(ValueError):
            period_average(levels, "2019-Q5")

    def test_calendar(self):
        self.assertEqual(
            all_periods("2024-Q3", "2025-Q2", "Q"), ["2024-Q3", "2024-Q4", "2025-Q1", "2025-Q2"]
        )
        self.assertEqual(all_periods("2023-12", "2024-02", "M"), ["2023-12", "2024-01", "2024-02"])
        self.assertEqual(year_before("2025-Q1"), "2024-Q1")
        self.assertEqual(year_before("2025-01"), "2024-01")
        for freq, bad in [("A", "2024-09"), ("Q", "2024-Q5"), ("M", "2024-00"), ("M", "2024-13")]:
            self.assertFalse(regular(bad, freq))
            with self.assertRaises(AssertionError):
                self.item(freq).put("ESP", bad, 5)

    def test_reject_duplicate_invalid_forecast_and_confidential(self):
        s = self.item()
        s.put("A01", "2023", 10)
        for args in [
            ("A01", "2023", 10),
            ("A01", "2024", float("inf")),
            ("A02", "2024", float("nan")),
            ("A02", "2027", 10),
            ("A02", "2025", 0, "f"),
            ("A03", "2024", 3, "c"),
            ("A04", "2024", 3, "z"),
        ]:
            with self.assertRaises(AssertionError):
                s.put(*args)

    def test_no_interpolation_or_previous_available_instead_of_yoy(self):
        s = self.item()
        s.put("ESP", "2021", 0)
        s.put("ESP", "2022", None)
        s.put("ESP", "2023", -4, "p")
        s.put("FRA", "2022", 6)
        summaries = {"ESP": {}, "FRA": {}}
        data = s.finish(summaries)
        self.assertEqual(data["values"], {"ESP": [0, None, -4], "FRA": [None, 6, None]})
        self.assertEqual(summaries["ESP"]["test"], ["2023", -4, None, "p"])
        self.assertEqual(data["flags"]["ESP"]["2023"], "p")
        self.assertEqual(s.meta["count"], 3)

    def test_summary_does_not_span_a_break(self):
        item = self.item("Q")
        item.put("ESP", "2024-Q1", 100)
        item.put("ESP", "2024-Q3", 140, "b")
        item.put("ESP", "2025-Q1", 160)
        item.put("FRA", "2024-Q1", 100)
        item.put("FRA", "2025-Q1", 160)
        summaries = {"ESP": {}, "FRA": {}}
        data = item.finish(summaries)
        self.assertEqual(data["values"]["ESP"], [100, None, 140, None, 160])
        self.assertEqual(summaries["ESP"]["test"], ["2025-Q1", 160, None])
        self.assertEqual(summaries["FRA"]["test"], ["2025-Q1", 160, 100])

    def test_pyramid(self):
        self.assertIsNone(pyramid_counts(200, [2.0] * 17))
        self.assertIsNone(pyramid_counts(200, [10] * 10))
        for total in [1, 34, 4721, 49618622]:
            result = pyramid_counts(total, [100 / 17] * 17)
            self.assertEqual(sum(result), total)
            self.assertLessEqual(max(result) - min(result), 1)

    def test_boundary_keys(self):
        self.assertEqual(len(REGION), 52)
        self.assertEqual(REGION["08"], "09")
        self.assertEqual(REGION["52"], "19")
        self.assertEqual(level("M01001"), "town")
        self.assertEqual(level("A09"), "region")
        self.assertEqual(level("C13"), "county")
        self.assertEqual(level("P01"), "province")
        self.assertEqual(level("AFG"), "world")
        self.assertEqual(level("EU27"), "aggregate")

    def test_source_pins(self):
        pins = load_pins()
        self.assertGreater(len(pins), 10)
        name, next_pin = next(iter(pins.items()))
        for url in [
            "https://raw.githubusercontent.com/a/t/main/data.csv",
            "file:///local/data",
            "https://github.com/" + "f" * 40,
        ]:
            with self.assertRaises(ValueError):
                validate_pin(name, dict(next_pin, url=url))
        for path in ["../row", "sub/row", "./invalid", "..", ""]:
            with self.assertRaises(ValueError):
                validate_pin(path, next_pin)

    def test_indicator_dictionary(self):
        configs = list(dictionary())
        self.assertGreater(len(configs), 100)
        self.assertEqual(len(configs), len({x[0] for x in configs}))
        self.assertEqual(len(configs), len({x[2] for x in configs}))
        self.assertTrue(all(x[-1] for x in configs))

    def test_real_growth_uses_exact_quarters(self):
        archive = StatisticalExtract.__new__(StatisticalExtract)
        archive.values = lambda _: {
            "2024-01-01": 100,
            "2024-04-01": 200,
            "2025-01-01": 0,
            "2025-04-01": 300,
        }
        yearly = archive.observations("gdp", "Q", "year")
        quarterly = archive.observations("gdp", "Q", "quarter")
        self.assertEqual(yearly, {"2025-Q1": -100, "2025-Q2": 50})
        self.assertEqual(quarterly, {"2024-Q2": 100})


class EurostatChecks(TestCase):
    def cube(self):
        return {
            "class": "dataset",
            "version": "2.0",
            "source": "ESTAT",
            "id": ["freq", "geo", "time"],
            "size": [1, 2, 3],
            "dimension": {
                "freq": {"category": {"index": ["A"]}},
                "geo": {"category": {"index": {"PT": 1, "ES": 0}}},
                "time": {"category": {"index": {"2023": 1, "2022": 0, "2024": 2}}},
            },
            "value": {"0": 0, "2": 12.3, "3": 18, "4": 1, "5": 2},
            "status": {"2": "p", "3": "b e", "4": "c", "5": "f"},
        }

    def test_sparse_jsonstat(self):
        from observatory.accounts import jsonstat

        records = list(jsonstat(self.cube()))
        self.assertEqual(len(records), 3)
        self.assertEqual(records[0], ({"geo": "ES", "freq": "A", "time": "2022"}, 0, ""))
        self.assertEqual(records[1], ({"geo": "ES", "freq": "A", "time": "2024"}, 12.3, "p"))
        self.assertEqual(records[2], ({"geo": "PT", "freq": "A", "time": "2022"}, 18, "be"))

    def test_dense_jsonstat(self):
        from observatory.accounts import jsonstat

        expected = list(jsonstat(self.cube()))
        dense = self.cube() | {
            "value": [0, None, 12.3, 18, 1, 2],
            "status": ["", "", "p", "b e", "c", "f"],
        }
        self.assertEqual(list(jsonstat(dense)), expected)
        dense["size"] = [1, 3, 3]
        with self.assertRaises(AssertionError):
            list(jsonstat(dense))

    def test_regions(self):
        from observatory.accounts import NUTS2

        self.assertEqual(len(NUTS2), 19)
        self.assertEqual(set(NUTS2.values()), set(REGION.values()))
        self.assertEqual(NUTS2["ES51"], REGION["08"])


class ReconciliationTests(TestCase):
    def test_counties_require_all_members_even_when_subtotal_is_zero(self):
        from observatory.consistency import check_counties

        areas = {"M01001": ["Uno", "P01", "C01"], "M01002": ["Dos", "P01", "C01"]}
        towns = {
            "periods": ["2020", "2021", "2022"],
            "values": {"M01001": [3, None, 0], "M01002": [3, 4, 0]},
        }
        totals = {"periods": towns["periods"], "values": {"C01": [6, None, 0]}}
        self.assertEqual(check_counties(areas, towns, totals, "2020"), 2)
        totals["values"]["C01"][1] = 4
        with self.assertRaises(AssertionError):
            check_counties(areas, towns, totals, "2020")

    def test_public_accounts_reconcile_only_same_places_and_dates(self):
        from observatory.consistency import relation

        series = [
            {("ESP", "2022"): 5, ("ESP", "2023"): 6},
            {("ESP", "2023"): 7, ("PRT", "2022"): 5},
            {("ESP", "2023"): -1},
        ]
        self.assertEqual(relation("saldo", series, lambda a, b: a - b, 0.1), 1)
        series[-1][("ESP", "2023")] = 1
        with self.assertRaises(ValueError):
            relation("saldo", series, lambda a, b: a - b, 0.1)
        with self.assertRaises(ValueError):
            relation("saldo", series[:2] + [{}], lambda a, b: a - b, 0.1)


class InventoryTests(TestCase):
    def test_calendar_holes_exclude_leading_and_trailing_missing_data(self):
        from observatory.inventory import get_level, safe, summarize

        matrix = {
            "periods": ["2020", "2021", "2022", "2023"],
            "values": {"MEX": [None, 0, None, 1], "M08019": [1, 2, None, None]},
            "flags": {"MEX": {"2023": "p"}},
        }
        cover, areas = summarize(matrix)
        self.assertEqual(get_level("MAR"), "world")
        self.assertEqual(get_level("PRT"), "world")
        self.assertEqual(get_level("WLD"), "aggregate")
        self.assertEqual(get_level("C13"), "county")
        self.assertEqual(areas["MEX"], ("world", "2021", "2023", 2, 1, "p"))
        self.assertEqual(areas["M08019"], ("town", "2020", "2021", 2, 0, ""))
        self.assertEqual(cover["world"]["2021"], 1)
        self.assertEqual(cover["world"]["2020"], 0)
        self.assertEqual(safe(" =1"), "' =1")
        self.assertEqual(safe(-1.5), "-1,5")
