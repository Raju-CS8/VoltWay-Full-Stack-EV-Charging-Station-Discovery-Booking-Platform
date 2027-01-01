"""Pretends to be one charger. Demo only: no real hardware or electricity.

Type a command and press Enter: offline, fault, duplicate, late, recover, quit
"""

import argparse
import os
import threading
import time
from pathlib import Path

import httpx
from dotenv import dotenv_values

ENV_FILE = Path(__file__).resolve().parents[1] / "backend" / ".env"


class SimulatedCharger:
    def __init__(self, client: httpx.Client, charger_id: int, interval: int, speed: int):
        self.client = client
        self.base = f"/device/chargers/{charger_id}"
        self.interval = interval
        self.speed = speed
        self.mode = "normal"
        self.charging = False
        self.energy_wh = 0.0
        self.readings: list[dict] = []

    def post(self, path: str, body: dict) -> dict:
        response = self.client.post(self.base + path, json=body)
        response.raise_for_status()
        return response.json()

    def tick(self) -> None:
        if self.mode == "offline":
            print("offline: sending nothing")
            return
        if self.mode == "fault":
            status = "FAULTY"
        else:
            status = "BUSY" if self.charging else "FREE"

        reply = self.post("/heartbeat", {"status": status})
        was_charging, self.charging = self.charging, reply["charging"]
        if not self.charging:
            self.readings.clear()
            print(f"{status}: idle")
            return
        if not was_charging:
            # Continue from what the server has, for example after a restart.
            self.energy_wh = float(reply["energy_wh"])
            return

        hours = self.interval * self.speed / 3600
        self.energy_wh += float(reply["max_power_kw"]) * 1000 * hours
        # Time-based numbers keep increasing even if the simulator restarts.
        reading = {"sequence": int(time.time()), "energy_wh": int(self.energy_wh)}
        self.post("/readings", reading)
        self.readings = (self.readings + [reading])[-2:]
        print(f"charging: {reading['energy_wh'] / 1000:.2f} kWh")

    def command(self, name: str) -> None:
        if name in ("offline", "fault"):
            self.mode = name
        elif name == "recover":
            self.mode = "normal"
        elif name == "duplicate" and self.readings:
            print(self.post("/readings", self.readings[-1]))
        elif name == "late" and len(self.readings) > 1:
            print(self.post("/readings", self.readings[0]))
        else:
            print("Unknown command, or there are no readings yet.")


def main() -> None:
    parser = argparse.ArgumentParser(description="Simulated charger")
    parser.add_argument("charger_id", type=int)
    parser.add_argument("--api", default="http://127.0.0.1:8000/api/v1")
    parser.add_argument("--interval", type=int, default=10, help="seconds")
    parser.add_argument("--speed", type=int, default=1, help="speed up energy for demos")
    args = parser.parse_args()

    key = os.environ.get("DEVICE_KEY") or dotenv_values(ENV_FILE).get("DEVICE_KEY")
    if not key:
        raise SystemExit(f"DEVICE_KEY is missing from {ENV_FILE}")

    stop = threading.Event()
    with httpx.Client(base_url=args.api, headers={"X-Device-Key": key}, timeout=5) as client:
        charger = SimulatedCharger(client, args.charger_id, args.interval, args.speed)

        def read_commands() -> None:
            while not stop.is_set():
                try:
                    name = input().strip().lower()
                except EOFError:
                    return
                if name == "quit":
                    stop.set()
                    return
                try:
                    charger.command(name)
                except httpx.HTTPError as error:
                    print(f"Request failed: {error}")

        threading.Thread(target=read_commands, daemon=True).start()
        while not stop.is_set():
            try:
                charger.tick()
            except httpx.HTTPError as error:
                print(f"Request failed: {error}")
            stop.wait(args.interval)


if __name__ == "__main__":
    try:
        main()
    except KeyboardInterrupt:
        print("Simulator stopped.")

