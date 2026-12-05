#!/usr/bin/env python3
"""Aggregate robust per-archetype statistics from inspected reference records."""
from __future__ import annotations
import argparse, json, math, pathlib, statistics, sys

ROOT = pathlib.Path(__file__).resolve().parents[2]
INPUT_DEFAULT = ROOT / "research/editorial-3d/02-visual-analysis.json"
OUTPUT_DEFAULT = ROOT / "research/editorial-3d/03-statistical-results.json"
METRICS = {
    "composition.subject_occupancy_ratio": ("observations.composition.subject_occupancy_ratio", "ratio"),
    "composition.negative_space_ratio": ("observations.composition.negative_space_ratio", "ratio"),
    "composition.visual_center_x": ("observations.composition.visual_center_x", "normalized_x"),
    "composition.visual_center_y": ("observations.composition.visual_center_y", "normalized_y"),
    "geometry.height_to_width_ratio": ("observations.geometry.height_to_width_ratio", "ratio"),
    "geometry.width_to_depth_ratio": ("observations.geometry.width_to_depth_ratio", "ratio"),
    "camera.elevation_degrees": ("observations.camera.elevation_degrees", "degrees"),
    "camera.azimuth_degrees": ("observations.camera.azimuth_degrees", "degrees"),
}
def nested(value, dotted):
    current = value
    for key in dotted.split("."):
        if not isinstance(current, dict) or key not in current:
            return None
        current = current[key]
    return current
def percentile(values, fraction):
    xs = sorted(values)
    position = (len(xs) - 1) * fraction
    lower, upper = int(math.floor(position)), int(math.ceil(position))
    return xs[lower] if lower == upper else xs[lower] + (xs[upper] - xs[lower]) * (position - lower)
def summarize(values, unit):
    xs = sorted(values)
    q1, q3 = percentile(xs, .25), percentile(xs, .75)
    return {"n": len(xs), "unit": unit, "min": xs[0], "p10": percentile(xs, .1), "p25": q1,
            "median": statistics.median(xs), "p75": q3, "p90": percentile(xs, .9), "max": xs[-1], "iqr": q3 - q1}
def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--input", default=str(INPUT_DEFAULT))
    parser.add_argument("--output", default=str(OUTPUT_DEFAULT))
    parser.add_argument("--minimum-sample", type=int, default=25)
    args = parser.parse_args()
    data = json.loads(pathlib.Path(args.input).resolve().read_text(encoding="utf-8"))
    records = data.get("records", [])
    archetypes = ["espresso_beverage", "espresso_long_beverage", "espresso_milk_beverage", "cold_beverage",
                  "carbonated_beverage", "tea_or_infusion", "cacao_or_chocolate_beverage", "plated_food",
                  "bowl_or_plated_bowl", "retail_coffee_package"]
    groups = []
    for archetype in archetypes:
        rows = [row for row in records if archetype in row.get("archetype_ids", []) and
                row.get("analysis_status") in ("analyzed_pending_review", "human_reviewed")]
        reviewed = [row for row in rows if row.get("analysis_status") == "human_reviewed"]
        metrics = {}
        for label, (path, unit) in METRICS.items():
            values = []
            for row in rows:
                value = nested(row, path)
                if isinstance(value, (int, float)) and not isinstance(value, bool) and math.isfinite(value):
                    values.append(float(value))
            metrics[label] = summarize(values, unit) if values else {"n": 0, "unit": unit, "status": "not_computable"}
        groups.append({"archetype_id": archetype, "n_analyzed": len(rows), "n_human_reviewed": len(reviewed),
                       "status": "candidate_statistics_only" if len(rows) >= args.minimum_sample else "insufficient_sample",
                       "final_selection_eligible": len(reviewed) >= args.minimum_sample, "metrics": metrics})
    result = {"schema_version": "1.0.0", "research_id": "KOFFEIN_EDITORIAL_3D",
              "status": "per_archetype_statistics_generated_pending_review" if any(row["n_analyzed"] for row in groups) else "not_computable_insufficient_sample",
              "minimum_sample": args.minimum_sample,
              "methodology": {"estimators": ["median", "p10", "p25", "p75", "p90", "min", "max", "iqr"],
                              "per_archetype_only": True, "human_review_for_final_selection": True, "holdout_fraction": .2},
              "archetypes": groups,
              "note": "Automated observations remain provisional. Human review, holdout comparison and Blender render validation are required before final parameter selection."}
    output = pathlib.Path(args.output).resolve()
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_text(json.dumps(result, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps({"status": result["status"], "archetypes_with_samples": sum(1 for row in groups if row["n_analyzed"]), "output": str(output)}, indent=2))
if __name__ == "__main__":
    try:
        main()
    except Exception as exc:
        print("[editorial-statistics] " + str(exc), file=sys.stderr)
        sys.exit(1)
