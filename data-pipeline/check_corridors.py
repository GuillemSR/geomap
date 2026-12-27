"""Independent checks for the corridor panel and compact trade indices."""

from calendar import monthrange
from math import isfinite

from check_relations import PRODUCTS, require


def check_matrix(table):
    codes = table("market")["areas"]
    members = set(table("gas")["members"])
    products = ["ALL", *sorted(PRODUCTS)]
    packed = {code: table("matrix-" + code) for code in [*codes, "EU27"]}
    years = {"2022", "2023", "2024"}
    require(
        len(members) == 27 and members <= set(codes),
        "Miembros de la UE sin mercado",
    )
    for code, data in packed.items():
        require(
            set(data) == years
            and all(len(row) == len(products) for row in data.values()),
            f"Cobertura incorrecta de la matriz de {code}",
        )

    def decode(values):
        require(len(values) % 2 == 0, "Falta un importe en la matriz")
        result = {}
        for i in range(0, len(values), 2):
            peer, amount = values[i], values[i + 1]
            require(
                type(peer) is int
                and 0 <= peer < len(codes)
                and type(amount) is int
                and amount > 0
                and codes[peer] not in result,
                "Importe o clave incorrectos en la matriz",
            )
            result[codes[peer]] = amount
        return result

    # Reconstruct each complete directed graph independently from the
    # outgoing and incoming vectors and compare both with the BACI rows.
    for slot, product in enumerate(products):
        for year, rows in table("trade-" + product).items():
            reference = {(a, b): v for a, b, v in rows}
            sales, purchases = {}, {}
            for code in codes:
                sell, buy = packed[code][year][slot]
                for peer, val in decode(sell).items():
                    sales[code, peer] = val
                for peer, val in decode(buy).items():
                    purchases[peer, code] = val
            require(
                reference == sales == purchases,
                f"Matriz distinta de la tabla de {product} en {year}",
            )
            for lane in (0, 1):
                external = {}
                for row in rows:
                    member, peer = row[lane], row[1 - lane]
                    if member in members and peer not in members:
                        external[peer] = external.get(peer, 0) + row[2]
                require(
                    decode(packed["EU27"][year][slot][lane]) == external,
                    f"Agregado erróneo de la UE en {product} en {year}",
                )


def check_corridors(data, assets, old):
    points, storage = data["points"], data["storage"]
    require(
        len(points) == 30 and set(storage) == {"ITA", "ESP", "BEL", "FRA", "NLD"},
        "Cobertura de corredores",
    )
    demand, regas = data["demand"], data["regas"]
    require(set(storage) == set(demand), "Países de consumo y reservas")
    for code, values in demand.items():
        require(
            len(values) == 70 and all(isfinite(x) and 0 <= x < 150000 for x in values),
            "Mes o unidad de consumo interior",
        )
        require(
            [i for i, x in enumerate(values) if x == 0]
            == ([67] if code == "ESP" else []),
            "Ceros pendientes de revisión en Eurostat",
        )
    require(
        round(sum(demand["ITA"][24:36]), 1) == 653139.7
        and round(sum(demand["ESP"][24:36]), 1) == 326187.3,
        "IC_OBS en GWh",
    )
    require(len(regas) == 19, "Cobertura de los boletines de Enagás")
    for i, (almeria, tarifa, total, booked, available, page) in enumerate(regas):
        days = monthrange(2025 + i // 12, 1 + i % 12)[1]
        require(
            0 < almeria < 20000
            and -5000 < tarifa < 0
            and page in (15, 16)
            and total == days * 1945
            and booked + available == total
            and 0 <= booked <= total,
            "Saldo o TVB incoherente",
        )
    require(
        [sum(col) for col in zip(*regas[:12])][:5]
        == [107179, -10375, 709925, 219750, 490175],
        "Comprobar el balance de 2025",
    )
    count, matched, complete = 0, 0, 0
    for key, p in points.items():
        require(
            p["country"] in {*storage, "PRT"}
            and p["name"]
            and p["operator"]
            and p["operatorName"],
            "Falta el declarante",
        )
        asset = p["asset"]
        if asset:
            rec = assets[asset]
            require(
                p["country"] in rec["countries"]
                and rec["kind"] == ("lng" if key.startswith("LNG") else "gas"),
                "Cruce de activo no justificado",
            )
        for side in ("entry", "exit"):
            if side == "exit" and side not in p:
                continue
            rows = p[side]
            require(len(rows) == 70, "Calendario mensual incompleto")
            for i, row in enumerate(rows):
                total, n, zeros, first, last, peak, present, zero, start = row
                days = monthrange(2021 + i // 12, 1 + i % 12)[1]
                require(0 <= zeros <= n <= days, "Cobertura de gas incompatible")
                require(
                    type(present) is int
                    and type(zero) is int
                    and 0 <= present < (1 << days)
                    and 0 <= zero <= present
                    and not (zero & ~present)
                    and n == present.bit_count()
                    and zeros == zero.bit_count(),
                    "Fechas de observación o de flujo nulo incompatibles",
                )
                windows = {
                    d for d in range(1, days - 5) if ((present >> (d - 1)) & 127) == 127
                }
                require(
                    (not windows and start is None and peak is None)
                    or (type(start) is int and start in windows and peak is not None),
                    "El máximo semanal cruza una fecha ausente o está incompleto",
                )
                if not n:
                    require(
                        total is None
                        and first is None
                        and last is None
                        and peak is None,
                        "Un dato ausente se ha convertido en un cero",
                    )
                    continue
                count += n
                require(
                    isfinite(total)
                    and 0 <= total <= 2500 * n
                    and first == (present & -present).bit_length()
                    and last == present.bit_length()
                    and n <= last - first + 1,
                    "Magnitud o intervalo incorrectos",
                )
                if peak is not None:
                    require(
                        7 <= n and 0 <= peak and 7 * peak <= total + 0.005,
                        "Máximo semanal incorrecto",
                    )
                if side == "entry" and key in old["points"] and i < 27:
                    before = old["points"][key]["months"][60 + i]
                    if n == before[1]:
                        complete += n == days
                        require(
                            abs(before[0] / 1e6 - total) < 0.000501,
                            "Revisar el cruce entre archivos de gas",
                        )
                        matched += 1
    require(
        count == 65287 and matched == 208 and complete == 205,
        "Muestra ENTSOG inesperada",
    )
    for months in storage.values():
        require(len(months) == 70, "Cobertura de existencias")
        for i, (stock, rate, peak, days) in enumerate(months):
            require(
                days == monthrange(2021 + i // 12, 1 + i % 12)[1]
                and 0 < stock < 500000
                and 0 <= rate <= 3000
                and 0 <= peak <= 3000,
                "Comprobar las unidades y el periodo de GIE",
            )
    require(
        points["ITP-00093"]["entry"][25]
        == [16849.158, 28, 0, 1, 28, 674.647, (1 << 28) - 1, 0, 4],
        "Revisar Mazara del Vallo",
    )
    require(
        storage["ITA"][24] == [152013.1, 707.942, 1085.857, 31],
        "Revisar existencias de Italia",
    )
