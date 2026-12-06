"""Run MaterialCreator's headless CLI and ingest its Blender PBR export.

MaterialCreator is an optional external executable. This bridge never vendors
or installs MaterialCreator; it runs a pinned user-provided binary and records
its source/version/provenance in a PHOTO2GEOMETRY map manifest.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import shutil
import subprocess
from pathlib import Path
from typing import Any

MATERIALCREATOR_VERSION = "0.2.0"
MATERIALCREATOR_COMMIT = "aeeb8c7497f5df1dc054dc13f7b7247984692845"

MAP_SPECS = {
    "base_color": ("BaseColor", "sRGB", True),
    "normal": ("Normal_GL", "Non-Color", False),
    "height": ("Height", "Non-Color", False),
    "roughness": ("Roughness", "Non-Color", False),
    "metallic": ("Metallic", "Non-Color", False),
    "ambient_occlusion": ("AO", "Non-Color", False),
}


class MaterialCreatorError(RuntimeError):
    """Raised when MaterialCreator cannot render or its output is incomplete."""


def sha256_file(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as stream:
        for chunk in iter(lambda: stream.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def discover_blender_maps(output_dir: str | Path, graph_name: str) -> dict[str, dict[str, Any]]:
    """Find maps using MaterialCreator's documented Blender naming preset."""
    root = Path(output_dir).resolve()
    maps: dict[str, dict[str, Any]] = {}
    for map_id, (suffix, color_space, required) in MAP_SPECS.items():
        path = root / f"{graph_name}_{suffix}.png"
        if path.is_file():
            maps[map_id] = {
                "path": path.as_posix(),
                "file_name": path.name,
                "color_space": color_space,
                "required": required,
                "format": "PNG",
                "size_bytes": path.stat().st_size,
                "sha256": sha256_file(path),
                "source_type": "procedural_external_generator",
            }
    return maps


def build_map_manifest(
    graph_path: str | Path,
    output_dir: str | Path,
    *,
    resolution: int,
    maps: dict[str, dict[str, Any]] | None = None,
) -> dict[str, Any]:
    graph = Path(graph_path).resolve()
    root = Path(output_dir).resolve()
    found = maps if maps is not None else discover_blender_maps(root, graph.stem)
    missing = [map_id for map_id, spec in MAP_SPECS.items() if spec[2] and map_id not in found]
    if missing:
        raise MaterialCreatorError(
            "MaterialCreator export is missing required map(s): " + ", ".join(missing)
        )
    return {
        "schema_version": "0.1.0",
        "engine": "MaterialCreator",
        "engine_version": MATERIALCREATOR_VERSION,
        "engine_commit": MATERIALCREATOR_COMMIT,
        "graph": graph.as_posix(),
        "graph_name": graph.stem,
        "preset": "blender",
        "resolution": int(resolution),
        "maps": found,
        "normal_map_convention": "OpenGL_Y_plus",
        "required_maps_present": True,
        "status": "maps_exported_pending_visual_review",
        "notes": [
            "MaterialCreator's Blender preset writes BaseColor, Normal_GL, Height, Roughness, Metallic and AO PNG maps when those output nodes exist in the graph.",
            "The normal map uses the OpenGL convention.",
            "A procedural map export is not proof that the pattern matches a real ceramic specimen.",
            "Map physical scale is not inferred from pixel dimensions; it must be specified in the graph and material metadata.",
        ],
    }


def run_materialcreator(
    graph_path: str | Path,
    output_dir: str | Path,
    *,
    executable: str | Path = "mc_cli",
    resolution: int = 2048,
    variations: int = 1,
    timeout_seconds: int = 900,
) -> dict[str, Any]:
    graph = Path(graph_path).resolve()
    root = Path(output_dir).resolve()
    if not graph.is_file() or graph.suffix.lower() != ".mcgraph":
        raise MaterialCreatorError(f"A readable .mcgraph file is required: {graph}")
    if resolution < 256 or resolution > 8192:
        raise MaterialCreatorError("resolution must be between 256 and 8192")
    if variations < 1 or variations > 32:
        raise MaterialCreatorError("variations must be between 1 and 32")

    cli = str(executable)
    resolved = shutil.which(cli)
    if resolved:
        cli = resolved
    elif Path(cli).is_file():
        cli = str(Path(cli).resolve())
    else:
        raise MaterialCreatorError(
            "MaterialCreator CLI was not found. Build the pinned v0.2.0 source with "
            "'cargo build --release -p mc_cli', then pass --executable with the mc_cli binary path."
        )

    root.mkdir(parents=True, exist_ok=True)
    command = [
        cli, "render", str(graph), "--preset", "blender", "--res", str(resolution),
        "--out", str(root),
    ]
    if variations > 1:
        command.extend(["--variations", str(variations)])
    try:
        completed = subprocess.run(
            command, check=False, capture_output=True, text=True, timeout=timeout_seconds
        )
    except subprocess.TimeoutExpired as exc:
        raise MaterialCreatorError(
            f"MaterialCreator exceeded timeout of {timeout_seconds} seconds"
        ) from exc
    if completed.returncode != 0:
        raise MaterialCreatorError(
            f"MaterialCreator failed with exit code {completed.returncode}:\n{completed.stderr[-5000:]}"
        )

    manifest = build_map_manifest(graph, root, resolution=resolution)
    manifest["command"] = command
    manifest["stdout_tail"] = completed.stdout[-3000:]
    manifest["stderr_tail"] = completed.stderr[-3000:]
    manifest_path = root / f"{graph.stem}_p2g_maps.json"
    manifest_path.write_text(
        json.dumps(manifest, indent=2, ensure_ascii=False) + "\n", encoding="utf-8"
    )
    manifest["manifest_path"] = manifest_path.as_posix()
    return manifest


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--graph", required=True, help="MaterialCreator .mcgraph path")
    parser.add_argument("--output-dir", required=True)
    parser.add_argument("--executable", default="mc_cli", help="Path to mc_cli binary or executable name")
    parser.add_argument("--resolution", type=int, default=2048)
    parser.add_argument("--variations", type=int, default=1)
    args = parser.parse_args()
    try:
        result = run_materialcreator(
            args.graph, args.output_dir,
            executable=args.executable,
            resolution=args.resolution,
            variations=args.variations,
        )
    except MaterialCreatorError as exc:
        parser.exit(2, f"ERROR: {exc}\n")
    print(json.dumps(result, indent=2, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
