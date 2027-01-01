"""Load test of the public read endpoints. Run only against your own server."""

import random

from locust import HttpUser, between, task

API = "/api/v1"
# Around Bengaluru. Change these to match where your stations are.
AREA = {"south": 12.8, "west": 77.4, "north": 13.1, "east": 77.8}
FILTERS = [{}, {"connector": "CCS2"}, {"min_power_kw": 22}, {"available_only": "true"}]


class Visitor(HttpUser):
    # Each visitor pauses like a person before the next action.
    wait_time = between(1, 3)

    def on_start(self) -> None:
        response = self.client.get(f"{API}/stations", params=AREA, name="search")
        response.raise_for_status()
        self.station_ids = [station["id"] for station in response.json()]

    @task(3)
    def search(self) -> None:
        self.client.get(
            f"{API}/stations",
            params=AREA | random.choice(FILTERS),
            name="search",
        )

    @task(1)
    def station_details(self) -> None:
        if self.station_ids:
            station_id = random.choice(self.station_ids)
            self.client.get(f"{API}/stations/{station_id}", name="station details")