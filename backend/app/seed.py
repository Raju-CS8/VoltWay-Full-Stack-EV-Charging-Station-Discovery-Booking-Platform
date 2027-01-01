"""Add fictional demo stations for an existing owner.

Usage: python -m app.seed owner@example.com
"""

import sys
from datetime import time

from sqlalchemy import select

from app.database import get_session_factory
from app.models.charger import Charger
from app.models.station import Station, StationApproval
from app.models.user import User, UserRole
from app.repositories.user_repository import UserRepository
from app.schemas.station import ChargerInput, StationInput

ALWAYS = (time(0), time(0))
DAYTIME = (time(6), time(22))

# name, area, latitude, longitude, hours, chargers (connector, kW, paise per kWh)
DEMO_STATIONS = [
    ("Demo Hub Indiranagar", "Indiranagar", 12.9719, 77.6412, ALWAYS,
     [("CCS2", 50, 1800), ("TYPE2", 22, 1400)]),
    ("Demo Hub Koramangala", "Koramangala", 12.9352, 77.6245, DAYTIME,
     [("CCS2", 60, 1900), ("CHADEMO", 50, 1850)]),
    ("Demo Hub Whitefield", "Whitefield", 12.9698, 77.7500, ALWAYS,
     [("CCS2", 120, 2200), ("TYPE2", 11, 1200)]),
    ("Demo Hub Jayanagar", "Jayanagar", 12.9250, 77.5938, DAYTIME,
     [("TYPE2", 22, 1350)]),
    ("Demo Hub Hebbal", "Hebbal", 13.0358, 77.5970, ALWAYS,
     [("CCS2", 30, 1600), ("TYPE2", 7.4, 1100)]),
]


def main() -> None:
    if len(sys.argv) != 2:
        raise SystemExit("Usage: python -m app.seed OWNER_EMAIL")

    with get_session_factory()() as session:
        owner = UserRepository(session).get_by_email(sys.argv[1])
        if owner is None or owner.role is not UserRole.OWNER:
            raise SystemExit("No station owner has that email. Sign one up first.")

        existing = set(
            session.scalars(select(Station.name).where(Station.owner_id == owner.id))
        )
        added = 0
        for name, area, latitude, longitude, (opens, closes), chargers in DEMO_STATIONS:
            if name in existing:
                continue
            # The same validation as the API, so demo data cannot break the rules.
            details = StationInput(
                name=name,
                address=f"Demo location, {area}, Bengaluru",
                latitude=latitude,
                longitude=longitude,
                opens_at=opens,
                closes_at=closes,
            )
            station = Station(
                owner_id=owner.id,
                approval=StationApproval.APPROVED,
                **details.model_dump(),
            )
            session.add(station)
            session.flush()
            for number, (connector, power, price) in enumerate(chargers, start=1):
                charger = ChargerInput(
                    label=f"Charger {number}",
                    connector=connector,
                    power_kw=power,
                    price_paise_per_kwh=price,
                )
                session.add(Charger(station_id=station.id, **charger.model_dump()))
            added += 1
        session.commit()
    print(f"Added {added} demo stations.")


if __name__ == "__main__":
    main()