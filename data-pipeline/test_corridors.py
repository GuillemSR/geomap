"""Regression checks independent of DuckDB and of the external archives."""

from calendar import monthrange
from datetime import date
import unittest

from extract_corridors import (
    MONTHS,
    index,
    monthly,
    peak,
    record,
    stores,
    consumption,
    bulletin,
)


class MonthlyObservations(unittest.TestCase):
    def test_calendar(self):
        self.assertEqual(MONTHS, 70)
        self.assertEqual(index(date(2024, 2, 29)), 37)
        self.assertEqual(index(date(2026, 10, 31)), MONTHS - 1)
        self.assertEqual(index(date(2026, 11, 1)), MONTHS)

    def test_missing_is_different_from_zero(self):
        self.assertEqual(monthly({}), [None, 0, 0, None, None, None, 0, 0, None])
        self.assertEqual(monthly({4: 0}), [0.0, 1, 1, 4, 4, None, 8, 8, None])

    def test_dates_are_preserved_inside_the_month(self):
        sample = monthly({1: 12, 4: 0, 15: 67, 31: 0})
        self.assertEqual(sample[6], 1 | 8 | (1 << 14) | (1 << 30))
        self.assertEqual(sample[7], 8 | (1 << 30))
        self.assertIsNone(sample[8])
        # Ties go to the first full week, even if rows arrive in reverse order.
        equal = monthly({d: 2 for d in reversed(range(6, 32))})
        self.assertEqual(equal[8], 6)
        gap = monthly({1: 3, 2: 3, **{d: 2 for d in range(25, 32)}})
        self.assertEqual(gap[8], 25)
        self.assertEqual(gap[5], 2)

    def test_no_interpolation_in_maximum(self):
        self.assertIsNone(peak({k: 10 for k in [1, 2, 3, 5, 6, 7, 8]}))
        self.assertEqual(peak({k: k for k in range(1, 10)}), 6.0)
        self.assertEqual(peak({1: 10000, **{k: 7 for k in range(3, 10)}}), 7)

    def test_invalid_or_duplicate_record(self):
        day = date(2026, 10, 1)
        where = {}
        for v in [-1, float("inf"), float("nan")]:
            with self.assertRaises(ValueError):
                record(where, day, v)
        record(where, day, 0)
        with self.assertRaises(ValueError):
            record(where, day, 1)

    def test_no_unit_substitution(self):
        with self.assertRaisesRegex(ValueError, "gie_storage_it_withdrawal"):
            stores(
                [
                    (
                        "gie_agsi",
                        "gie_storage_it_withdrawal",
                        "2024-01-01",
                        50,
                        "TWh",
                        "IT",
                    )
                ]
            )

    def test_stock_is_a_level_not_a_sum_and_both_daily_measures_are_complete(self):
        def sample():
            for country in ["IT", "ES", "BE", "FR", "NL"]:
                prefix = "gie_storage_" + country.lower() + "_"
                for i in range(MONTHS):
                    y, m = 2021 + i // 12, 1 + i % 12
                    for day in range(1, 1 + monthrange(y, m)[1]):
                        iso = date(y, m, day).isoformat()
                        yield (
                            "gie_agsi",
                            prefix + "gas_in_storage",
                            iso,
                            day,
                            "TWh",
                            country,
                        )
                        yield "gie_agsi", prefix + "withdrawal", iso, 30, "GWh", country

        self.assertEqual(stores(sample())["ITA"][37], [15000, 30, 30, 29])
        with self.assertRaisesRegex(ValueError, "ITA/0"):
            stores([row for row in sample() if row[2] != "2021-01-31"])

    def test_consumption_does_not_infer_months(self):
        def sample():
            for country in ("IT", "ES", "FR", "BE", "NL"):
                for m in range(70):
                    value = 0 if country == "ES" and m == 67 else 1.2345
                    yield (
                        "eurostat_gas",
                        f"eurostat_gas_consumption_{country.lower()}",
                        f"{2021 + m // 12}-{m % 12 + 1:02d}",
                        value,
                        "TWh",
                        country,
                    )

        rows = list(sample())
        actual = consumption(rows)
        self.assertEqual(actual["ITA"][0], 1234.5)
        self.assertEqual(actual["ESP"][67], 0)
        with self.assertRaisesRegex(ValueError, "Mes ausente"):
            consumption(rows[1:])
        for col, value in [(3, 0), (3, float("nan")), (4, "GWh"), (5, "IT:p")]:
            altered = list(rows[0])
            altered[col] = value
            with self.assertRaisesRegex(ValueError, "no comparable"):
                consumption([altered, *rows[1:]])
        with self.assertRaisesRegex(ValueError, "no comparable"):
            consumption([rows[0], *rows])

    def test_spanish_bulletin_requires_signed_balances_and_matching_capacity(self):
        def sample():
            for m in range(19):
                base = dict(
                    periodo=f"{2025 + m // 12}-{1 + m % 12:02d}",
                    fuente_doc="boletin",
                    agregacion="mes",
                )
                for point, val in [("Tarifa", "-734"), ("Almería", "9200")]:
                    yield dict(
                        base,
                        dimension=point,
                        metrica_id="conexion_internacional_saldo",
                        valor=val,
                        unidad="GWh",
                        pagina=11,
                    )
                for key, val in [
                    ("total", "60295"),
                    ("disponible", "40500"),
                    ("contratada", "19795"),
                ]:
                    yield dict(
                        base,
                        dimension="",
                        metrica_id="tvb_capacidad_regasificacion_" + key,
                        valor=val,
                        unidad="GWh/mes",
                        pagina=15,
                    )

        rows = list(sample())
        self.assertEqual(bulletin(rows)[0], [9200, -734, 60295, 19795, 40500, 15])
        for bad in [
            rows[1:],
            [rows[0], *rows],
            [*rows[:-1], dict(rows[-1], valor="19796")],
            [*rows[:-1], dict(rows[-1], unidad="TWh")],
        ]:
            with self.assertRaises(ValueError):
                bulletin(bad)
