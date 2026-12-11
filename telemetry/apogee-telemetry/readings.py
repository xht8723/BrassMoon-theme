import math
import os
from pathlib import Path
import time


def read_line(path):
    try:
        with path.open() as source:
            return source.readline().strip()
    except OSError:
        return None


def read_integer(path):
    try:
        return int(read_line(path))
    except (TypeError, ValueError):
        return None


def percentage(value):
    if value is None or not math.isfinite(value):
        return None
    return math.floor(max(0, min(100, value)) + 0.5)


class Readings:
    def __init__(self):
        self.previous_cpu = None
        self.disk_value = None
        self.next_disk = 0
        self.next_discovery = 0
        self.batteries = []
        self.package_sensors = []
        self.core_sensors = []

    def cpu(self):
        line = read_line(Path("/proc/stat"))
        before = self.previous_cpu
        self.previous_cpu = None
        if not line or not line.startswith("cpu "):
            return None
        try:
            # Guest time is already included in user and nice.
            counters = list(map(int, line.split()[1:9]))
            total = sum(counters)
            idle = counters[3] + counters[4]
        except (IndexError, ValueError):
            return None
        self.previous_cpu = total, idle
        if before is None:
            return None
        delta_total, delta_idle = total - before[0], idle - before[1]
        if not 0 <= delta_idle <= delta_total or delta_total == 0:
            return None
        return 100 * (delta_total - delta_idle) / delta_total

    def ram(self):
        try:
            with Path("/proc/meminfo").open() as source:
                values = {}
                for line in source:
                    key, _, value = line.partition(":")
                    if key in ("MemTotal", "MemAvailable"):
                        values[key] = int(value.split()[0])
                        if len(values) == 2:
                            break
            return 100 * (values["MemTotal"] - values["MemAvailable"]) / values["MemTotal"]
        except (OSError, ValueError, IndexError, KeyError, ZeroDivisionError):
            return None

    def disk(self, now):
        if now >= self.next_disk:
            self.next_disk = now + 30
            self.disk_value = None
            try:
                stats = os.statvfs("/")
                used = stats.f_blocks - stats.f_bfree
                accessible = used + stats.f_bavail
                # Match df's upward rounding and exclusion of reserved free blocks.
                if accessible > 0:
                    self.disk_value = (100 * used + accessible - 1) // accessible
            except OSError:
                pass
        return self.disk_value

    def discover_sensors(self):
        self.batteries = [
            path for path in sorted(Path("/sys/class/power_supply").glob("*"))
            if read_line(path / "type") == "Battery"
            and read_line(path / "scope") != "Device"
            and read_line(path / "present") != "0"
        ]
        self.package_sensors = []
        self.core_sensors = []
        for device in sorted(Path("/sys/class/hwmon").glob("hwmon*")):
            if read_line(device / "name") != "coretemp":
                continue
            for label_path in sorted(device.glob("temp*_label")):
                label = read_line(label_path) or ""
                input_path = label_path.with_name(label_path.name.replace("_label", "_input"))
                if label.startswith("Package id "):
                    self.package_sensors.append(input_path)
                elif label.startswith("Core "):
                    self.core_sensors.append(input_path)

    def battery(self):
        if len(self.batteries) == 1:
            path = self.batteries[0]
            return read_integer(path / "capacity") if read_line(path / "present") != "0" else None
        stored = total = 0
        for path in self.batteries:
            if read_line(path / "present") == "0":
                return None
            full = read_integer(path / "energy_full")
            current = read_integer(path / "energy_now")
            if full is None or full <= 0:
                return None
            if current is None:
                capacity = percentage(read_integer(path / "capacity"))
                if capacity is None:
                    return None
                current = full * capacity / 100
            stored += current
            total += full
        return 100 * stored / total if total else None

    def temperature(self):
        for path in self.package_sensors:
            if (current := read_integer(path)) is not None:
                return current, True
        hottest = max(
            (value for path in self.core_sensors if (value := read_integer(path)) is not None),
            default=None,
        )
        return hottest, False

    def sample(self):
        now = time.monotonic()
        if now >= self.next_discovery:
            self.discover_sensors()
            self.next_discovery = now + 30
        battery = self.battery()
        temperature, package_available = self.temperature()
        if battery is None or not package_available:
            self.next_discovery = min(self.next_discovery, now + 5)
        return {
            "cpu": percentage(self.cpu()),
            "ram": percentage(self.ram()),
            "ssd": percentage(self.disk(now)),
            "bat": percentage(battery),
            "temp": math.floor(temperature / 1000 + 0.5) if temperature is not None else None,
        }
