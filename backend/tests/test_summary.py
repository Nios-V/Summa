from app.models import CategoryType
from app.parsers.base import MovementType
from app.services.summary import CategoryInfo, GroupTotal, summarize

CARGO = MovementType.CARGO
ABONO = MovementType.ABONO

CATEGORIES = {
    1: CategoryInfo(1, "Comida", CategoryType.GASTO, None),
    2: CategoryInfo(2, "Delivery", CategoryType.GASTO, 1),
    3: CategoryInfo(3, "Compras", CategoryType.GASTO, None),
    4: CategoryInfo(4, "Sueldo", CategoryType.INGRESO, None),
    5: CategoryInfo(5, "Inversiones", CategoryType.AHORRO, None),
    6: CategoryInfo(6, "Entre mis cuentas", CategoryType.TRANSFERENCIA_INTERNA, None),
}


def by_name(summary):
    return {category.name: category for category in summary.categories}


def test_sin_movimientos_no_divide_por_cero():
    summary = summarize([], CATEGORIES)

    assert summary.total_spent == 0
    assert summary.categories == []
    assert summary.uncategorized.percent == 0.0


def test_los_cargos_sin_clasificar_cuentan_en_el_gasto_total():
    summary = summarize(
        [
            GroupTotal(3, CARGO, 75_000, 3),
            GroupTotal(None, CARGO, 25_000, 5),
        ],
        CATEGORIES,
    )

    assert summary.total_spent == 100_000
    assert by_name(summary)["Compras"].percent == 75.0
    assert summary.uncategorized.amount == 25_000
    assert summary.uncategorized.percent == 25.0
    assert summary.uncategorized.count == 5


def test_un_reembolso_resta_del_gasto_de_su_categoria():
    summary = summarize(
        [
            GroupTotal(3, CARGO, 30_000, 1),
            GroupTotal(3, ABONO, 10_000, 1),
        ],
        CATEGORIES,
    )

    assert by_name(summary)["Compras"].amount == 20_000
    assert summary.total_spent == 20_000


def test_una_compra_reembolsada_entera_no_aparece():
    summary = summarize(
        [
            GroupTotal(1, CARGO, 10_000, 1),
            GroupTotal(3, CARGO, 5_000, 1),
            GroupTotal(3, ABONO, 5_000, 1),
        ],
        CATEGORIES,
    )

    assert list(by_name(summary)) == ["Comida"]


def test_la_subcategoria_suma_en_su_padre():
    summary = summarize(
        [
            GroupTotal(1, CARGO, 38_000, 4),
            GroupTotal(2, CARGO, 12_000, 2),
        ],
        CATEGORIES,
    )

    comida = by_name(summary)["Comida"]
    assert comida.amount == 50_000
    assert [sub.name for sub in comida.subcategories] == ["Delivery"]
    assert comida.subcategories[0].amount == 12_000
    assert comida.subcategories[0].percent == 24.0  # Sobre el gasto total, no sobre Comida.


def test_el_padre_aparece_aunque_solo_su_subcategoria_tenga_movimientos():
    summary = summarize([GroupTotal(2, CARGO, 12_000, 2)], CATEGORIES)

    assert by_name(summary)["Comida"].amount == 12_000


def test_ingreso_ahorro_y_transferencias_internas():
    summary = summarize(
        [
            GroupTotal(4, ABONO, 1_700_000, 1),
            GroupTotal(5, CARGO, 1_000_000, 3),
            GroupTotal(6, ABONO, 500_000, 2),
            GroupTotal(None, ABONO, 44_000, 2),
            GroupTotal(3, CARGO, 100_000, 1),
        ],
        CATEGORIES,
    )

    assert summary.total_income == 1_700_000
    assert summary.total_saved == 1_000_000
    assert summary.uncategorized_income == 44_000
    # Ni el ahorro ni las transferencias internas cuentan como gasto.
    assert summary.total_spent == 100_000
    assert list(by_name(summary)) == ["Compras"]


def test_categorias_ordenadas_de_mayor_a_menor():
    summary = summarize(
        [
            GroupTotal(1, CARGO, 10_000, 1),
            GroupTotal(3, CARGO, 90_000, 1),
        ],
        CATEGORIES,
    )

    assert [category.name for category in summary.categories] == ["Compras", "Comida"]


def test_los_gastos_hormiga_se_informan_aparte_sin_sumarse_de_nuevo():
    summary = summarize(
        [
            GroupTotal(1, CARGO, 40_000, 2),
            GroupTotal(1, CARGO, 10_000, 4, small_expense=True),
            GroupTotal(None, CARGO, 2_000, 1, small_expense=True),
        ],
        CATEGORIES,
    )

    # El café hormiga sigue sumando en Comida y en el total.
    assert by_name(summary)["Comida"].amount == 50_000
    assert summary.total_spent == 52_000
    assert summary.small_expenses.amount == 12_000
    assert summary.small_expenses.count == 5
    assert summary.small_expenses.percent == 23.1


def test_un_gasto_hormiga_fuera_del_gasto_no_cuenta():
    summary = summarize(
        [
            GroupTotal(3, CARGO, 10_000, 1),
            GroupTotal(5, CARGO, 5_000, 1, small_expense=True),
        ],
        CATEGORIES,
    )

    assert summary.small_expenses.amount == 0
    assert summary.small_expenses.percent == 0.0
