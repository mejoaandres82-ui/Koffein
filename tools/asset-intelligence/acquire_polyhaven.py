#!/usr/bin/env python3
"""Acquire curated Poly Haven CC0 scanned bases with their original BLEND and dependencies.

Downloads are immutable source packages. The realism stack never edits them in place.
"""
from __future__ import annotations

import hashlib
import json
import os
import re
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SOURCE_REGISTRY = ROOT / "catalog/food-beverage-source-registry.v1.json"
OUTPUT_ROOT = ROOT / "assets/3d-library/external/polyhaven"
USER_AGENT = "KoffeinReplicaIntake/1.0 (+https://github.com/mejoaandres82-ui/Koffein)"
API_ROOT = "https://api.polyhaven.com"
ASSET_IDS = ("croissant", "carrot_cake", "lemon")


def request_bytes(url: str, timeout: int = 120) -> bytes:
    parsed = urllib.parse.urlparse(url)
    if parsed.scheme != "https":
        raise ValueError("Poly Haven download URLs must use HTTPS")
    if parsed.hostname not in {"api.polyhaven.com", "dl.polyhaven.org", "cdn.polyhaven.com"}:
        raise ValueError("Unexpected Poly Haven host: " + str(parsed.hostname))
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    with urllib.request.urlopen(req, timeout=timeout) as response:
        return response.read()


def get_json(url: str) -> dict:
    return json.loads(request_bytes(url, 30).decode("utf-8"))


def safe_child(root: Path, relative: str) -> Path:
    candidate = Path(relative)
    if candidate.is_absolute() or ".." in candidate.parts:
        raise ValueError("Unsafe Poly Haven dependency path: " + relative)
    resolved_root = root.resolve()
    target = (resolved_root / candidate).resolve()
    if target != resolved_root and resolved_root not in target.parents:
        raise ValueError("Dependency path escapes asset root: " + relative)
    return target


def choose_blend_entry(files: dict, preferred: str = "2k") -> tuple[str, dict]:
    variants = files.get("blend", {})
    if not isinstance(variants, dict) or not variants:
        raise ValueError("Asset has no downloadable .blend files")
    preferred_order = [preferred, "4k", "2k", "1k", "8k", "16k"]
    ordered = []
    for value in preferred_order:
        if value in variants and value not in ordered:
            ordered.append(value)
    ordered.extend(sorted(key for key in variants if key not in ordered))
    for resolution in ordered:
        entry = variants[resolution].get("blend") if isinstance(variants[resolution], dict) else None
        if isinstance(entry, dict) and entry.get("url"):
            return resolution, entry
    raise ValueError("No .blend file entry with a download URL was found")


def verify_payload(data: bytes, metadata: dict, label: str) -> dict:
    expected_size = metadata.get("size") or metadata.get("filesize") or metadata.get("bytes")
    if expected_size is not None and int(expected_size) != len(data):
        raise ValueError(f"{label}: size mismatch expected={expected_size} actual={len(data)}")
    md5 = hashlib.md5(data).hexdigest()
    expected_md5 = metadata.get("md5")
    if expected_md5 and expected_md5.lower() != md5:
        raise ValueError(f"{label}: MD5 mismatch")
    return {"bytes": len(data), "md5": md5, "sha256": hashlib.sha256(data).hexdigest()}


def acquire_asset(asset_id: str, catalog: dict, output_root: Path) -> dict:
    if asset_id not in catalog:
        raise ValueError("Asset ID is not present in Poly Haven model catalog: " + asset_id)
    info = catalog[asset_id]
    file_map = get_json(API_ROOT + "/files/" + urllib.parse.quote(asset_id, safe=""))
    resolution, entry = choose_blend_entry(file_map, "2k")
    destination_root = output_root / asset_id / resolution
    destination_root.mkdir(parents=True, exist_ok=True)

    files_manifest = []
    includes = entry.get("include", {}) or {}
    for relative, metadata in sorted(includes.items()):
        if not isinstance(metadata, dict) or not metadata.get("url"):
            raise ValueError(f"{asset_id}: invalid dependency metadata for {relative}")
        target = safe_child(destination_root, relative)
        payload = request_bytes(metadata["url"])
        checks = verify_payload(payload, metadata, asset_id + "/" + relative)
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(payload)
        files_manifest.append({
            "relative_path": str(target.relative_to(ROOT)).replace(os.sep, "/"),
            "source_url": metadata["url"],
            **checks
        })

    model_url = entry["url"]
    model_name = Path(urllib.parse.urlparse(model_url).path).name or (asset_id + ".blend")
    if not model_name.lower().endswith(".blend"):
        raise ValueError(asset_id + ": selected main model is not a .blend")
    model_path = safe_child(destination_root, model_name)
    model_data = request_bytes(model_url)
    model_checks = verify_payload(model_data, entry, asset_id + "/" + model_name)
    model_path.write_bytes(model_data)

    authors = info.get("authors", {})
    author_names = list(authors.keys()) if isinstance(authors, dict) else list(authors or [])
    return {
        "asset_id": asset_id,
        "name": info.get("name", asset_id),
        "page": "https://polyhaven.com/a/" + asset_id,
        "authors": author_names,
        "license": "CC0-1.0",
        "credit": "Powered by Poly Haven — " + info.get("name", asset_id) + " (CC0)",
        "resolution": resolution,
        "main_file": str(model_path.relative_to(ROOT)).replace(os.sep, "/"),
        "main_source_url": model_url,
        "main_integrity": model_checks,
        "dependencies": files_manifest,
        "dependency_count": len(files_manifest),
        "status": "downloaded_source_package_pending_blender_visual_review",
        "source_immutable": True,
        "storefront_approved": False
    }


def main() -> None:
    sources = json.loads(SOURCE_REGISTRY.read_text(encoding="utf-8"))
    source = next((item for item in sources["sources"] if item["id"] == "polyhaven-cc0-models"), None)
    if not source or source.get("license") != "CC0-1.0":
        raise RuntimeError("Poly Haven source registry entry/license is missing or not CC0-1.0")
    catalog = get_json(API_ROOT + "/assets?type=models")
    OUTPUT_ROOT.mkdir(parents=True, exist_ok=True)
    assets = [acquire_asset(asset_id, catalog, OUTPUT_ROOT) for asset_id in ASSET_IDS]
    manifest = {
        "schema_version": "1.0.0",
        "generated_by": "tools/asset-intelligence/acquire_polyhaven.py",
        "api_root": API_ROOT,
        "user_agent": USER_AGENT,
        "license": "CC0-1.0",
        "visible_credit_required": True,
        "asset_count": len(assets),
        "policy": "Downloaded source packages are immutable and unapproved. Adaptations are separate refinement copies.",
        "assets": assets
    }
    (OUTPUT_ROOT / "acquisition-manifest.v1.json").write_text(
        json.dumps(manifest, indent=2, ensure_ascii=False) + "\n", encoding="utf-8"
    )
    print(json.dumps({"asset_count": len(assets), "assets": [item["asset_id"] for item in assets]}, indent=2))


if __name__ == "__main__":
    main()
