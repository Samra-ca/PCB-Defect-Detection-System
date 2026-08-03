"""Business logic: repair cost estimation and OK/REPAIRABLE/SCRAP status.

Single source of truth for per-defect repair costs (``REPAIR_COSTS``).
``evaluate_board`` decides the board disposition:

    - no defects               -> OK
    - total cost <= 75% value  -> REPAIRABLE
    - total cost >  75% value  -> SCRAP
"""

OK = "OK"
REPAIRABLE = "REPAIRABLE"
SCRAP = "SCRAP"

# Estimated repair cost (currency units) per defect type.
REPAIR_COSTS = {
    "missing_hole": 5.0,
    "mouse_bite": 8.0,
    "open_circuit": 12.0,
    "short": 15.0,
    "spur": 4.0,
    "spurious_copper": 6.0,
}

# Threshold ratio of repair cost to board value above which a board is scrapped.
SCRAP_RATIO = 0.75


def estimate_repair_cost(defect_type: str) -> float:
    """Return the estimated repair cost for a single defect type.

    Unknown defect types cost nothing (defensive default).
    """
    return float(REPAIR_COSTS.get(defect_type, 0.0))


def evaluate_board(defects_detected: list[str], board_value: float) -> tuple[str, float]:
    """Decide board status from the detected defects and its value.

    Parameters
    ----------
    defects_detected : list[str]
        Defect type per detected defect instance (duplicates allowed).
    board_value : float
        Replacement value of the board (currency units).

    Returns
    -------
    (status, total_cost) : (str, float)
        status is OK, REPAIRABLE, or SCRAP; total_cost is the summed
        estimated repair cost of all defects.
    """
    total_cost = sum(estimate_repair_cost(d) for d in defects_detected)

    if not defects_detected:
        return OK, total_cost
    if total_cost > SCRAP_RATIO * board_value:
        return SCRAP, total_cost
    return REPAIRABLE, total_cost
