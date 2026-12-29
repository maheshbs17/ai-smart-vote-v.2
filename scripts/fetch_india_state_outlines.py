#!/usr/bin/env python3
"""Fetch the pinned, non-official state outlines used by the historical map."""

import json
import math
from pathlib import Path
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / "frontend" / "public" / "data" / "india-state-outlines.geojson"
REPOSITORY = "Marma-Fintech-Organization/india-electoral-boundaries"
COMMIT = "3e4e9f347b260040278c36f563fb2efa28e2a476"
BASE_URL = f"https://raw.githubusercontent.com/{REPOSITORY}/{COMMIT}"
STATES_API = (
    f"https://api.github.com/repos/{REPOSITORY}/contents/data/states?ref={COMMIT}"
)
SIMPLIFICATION_TOLERANCE_DEGREES = 0.01


def fetch_json(url: str) -> dict:
    request = Request(
        url,
        headers={"User-Agent": "AI-Smart-Vote boundary asset importer"},
    )
    with urlopen(request, timeout=30) as response:
        return json.load(response)


def perpendicular_distance(point: list[float], start: list[float], end: list[float]) -> float:
    dx = end[0] - start[0]
    dy = end[1] - start[1]
    if dx == 0 and dy == 0:
        return math.dist(point, start)
    return abs(
        dy * point[0] - dx * point[1] + end[0] * start[1] - end[1] * start[0]
    ) / math.hypot(dx, dy)


def simplify_open_line(points: list[list[float]], tolerance: float) -> list[list[float]]:
    if len(points) <= 2:
        return points

    retained = {0, len(points) - 1}
    segments = [(0, len(points) - 1)]
    while segments:
        start_index, end_index = segments.pop()
        furthest_index = -1
        furthest_distance = tolerance
        for index in range(start_index + 1, end_index):
            distance = perpendicular_distance(
                points[index],
                points[start_index],
                points[end_index],
            )
            if distance > furthest_distance:
                furthest_index = index
                furthest_distance = distance
        if furthest_index >= 0:
            retained.add(furthest_index)
            segments.extend(
                [(start_index, furthest_index), (furthest_index, end_index)]
            )
    return [points[index] for index in sorted(retained)]


def simplify_ring(ring: list[list[float]]) -> list[list[float]]:
    if len(ring) <= 4:
        return ring
    open_ring = ring[:-1]
    start = open_ring[0]
    pivot = max(
        range(1, len(open_ring)),
        key=lambda index: math.dist(open_ring[index], start),
    )
    first_half = simplify_open_line(
        open_ring[: pivot + 1],
        SIMPLIFICATION_TOLERANCE_DEGREES,
    )
    second_half = simplify_open_line(
        open_ring[pivot:] + [start],
        SIMPLIFICATION_TOLERANCE_DEGREES,
    )
    simplified = first_half[:-1] + second_half[:-1] + [start]
    return simplified if len(simplified) >= 4 else ring


def simplify_geometry(geometry: dict) -> None:
    polygons = (
        [geometry["coordinates"]]
        if geometry["type"] == "Polygon"
        else geometry["coordinates"]
    )
    for polygon in polygons:
        for index, ring in enumerate(polygon):
            polygon[index] = simplify_ring(ring)


def main() -> None:
    request = Request(
        STATES_API,
        headers={"User-Agent": "AI-Smart-Vote boundary asset importer"},
    )
    with urlopen(request, timeout=30) as response:
        state_directories = json.load(response)

    features = []
    for entry in state_directories:
        if entry.get("type") != "dir":
            continue
        state_code = entry["name"]
        feature = fetch_json(f"{BASE_URL}/data/states/{state_code}/outline.geojson")
        geometry = feature.get("geometry")
        if feature.get("type") != "Feature" or not geometry or not geometry.get("coordinates"):
            raise ValueError(f"Invalid state outline for {state_code}")
        properties = feature.get("properties") or {}
        state_name = properties.get("ST_NAME") or properties.get("AC_NAME")
        if not properties.get("ST_CODE") or not state_name:
            raise ValueError(f"Missing state identifiers in outline for {state_code}")
        properties["ST_CODE"] = properties["ST_CODE"].upper()
        properties["ST_NAME"] = state_name.title()
        simplify_geometry(geometry)
        features.append(feature)

    if len(features) != 36:
        raise ValueError(f"Expected 36 state/UT outline features, received {len(features)}")

    output = {
        "type": "FeatureCollection",
        "features": sorted(features, key=lambda feature: feature["properties"]["ST_NAME"]),
    }
    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    OUTPUT.write_text(
        json.dumps(output, ensure_ascii=False, separators=(",", ":")) + "\n",
        encoding="utf-8",
    )
    print(f"Fetched {len(features)} state/UT outline features to {OUTPUT}")


if __name__ == "__main__":
    main()
