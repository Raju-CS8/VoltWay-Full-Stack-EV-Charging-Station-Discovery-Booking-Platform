"""How a session's cost is worked out. Money is in whole paise."""

from typing import Protocol

WH_PER_KWH = 1000


class PricingStrategy(Protocol):
    def cost_paise(self, energy_wh: int, price_paise_per_kwh: int) -> int: ...


class EnergyPricing:
    """Energy used multiplied by the price saved at booking time.

    Integer arithmetic avoids floating point errors; half a paisa rounds up.
    """

    def cost_paise(self, energy_wh: int, price_paise_per_kwh: int) -> int:
        if energy_wh < 0 or price_paise_per_kwh < 0:
            raise ValueError("Energy and price cannot be negative")
        return (energy_wh * price_paise_per_kwh + WH_PER_KWH // 2) // WH_PER_KWH