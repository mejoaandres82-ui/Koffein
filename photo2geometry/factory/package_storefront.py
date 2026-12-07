from __future__ import annotations

import argparse
import hashlib
import json
import shutil
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
PLUGIN_ASSETS = ROOT / "wordpress-plugin" / "koffein-coffee-experience" / "assets"
FACTORY = ROOT / "photo2geometry" / "factory"


def sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def main() -> None:
    parser = argparse.ArgumentParser(description="Package PHOTO2GEOMETRY outputs for the V15 Koffein digital menu.")
    parser.add_argument("--generated", default=str(FACTORY / "library" / "generated"))
    parser.add_argument("--output", default=str(PLUGIN_ASSETS / "serviceware"))
    parser.add_argument("--quality", type=int, default=84)
    args = parser.parse_args()

    generated = Path(args.generated).resolve()
    output = Path(args.output).resolve()
    catalog = json.loads((FACTORY / "catalog" / "utensils.v1.json").read_text(encoding="utf-8"))
    mapping = json.loads((ROOT / "catalog" / "kcx-menu-serviceware-map.v1.json").read_text(encoding="utf-8"))
    menu = json.loads((ROOT / "catalog" / "koffein-digital-menu.v15.json").read_text(encoding="utf-8"))
    factory_manifest = json.loads((generated / "factory_manifest.json").read_text(encoding="utf-8"))
    blender_manifest = json.loads((generated / "blender_render_manifest.json").read_text(encoding="utf-8"))

    specs = {item["product_id"]: item for item in catalog["products"]}
    reports = {item["product_id"]: item for item in factory_manifest.get("products", [])}
    renders = {item["product_id"]: item for item in blender_manifest.get("rendered_products", [])}
    if len(specs) != len(catalog["products"]):
        raise SystemExit("Duplicate product_id in PHOTO2GEOMETRY catalog.")
    if len(reports) != len(specs):
        raise SystemExit("Factory manifest does not include every serviceware SKU.")
    if len(renders) != len(specs):
        raise SystemExit("Blender Cycles manifest does not include every serviceware SKU.")

    models_dir = output / "models"
    renders_dir = output / "renders"
    sources_dir = output / "sources"
    models_dir.mkdir(parents=True, exist_ok=True)
    renders_dir.mkdir(parents=True, exist_ok=True)
    sources_dir.mkdir(parents=True, exist_ok=True)

    assets: dict[str, dict] = {}
    for product_id, spec in specs.items():
        report = reports.get(product_id)
        render = renders.get(product_id)
        folder = generated / product_id
        glb_path = folder / (report["glb"] if report else product_id + ".glb")
        blend_path = folder / (render["blend"] if render else product_id + ".blend")
        preview_path = folder / (render["render"] if render else product_id + "_studio.png")
        if not glb_path.is_file() or not blend_path.is_file() or not preview_path.is_file():
            raise SystemExit(f"Missing GLB, Blender source or Cycles render for {product_id}.")
        with glb_path.open("rb") as handle:
            if handle.read(4) != b"glTF":
                raise SystemExit(f"Invalid GLB signature for {product_id}.")

        webp_path = renders_dir / (product_id + ".webp")
        with Image.open(preview_path) as image:
            image.convert("RGB").save(webp_path, "WEBP", quality=args.quality, method=6)
        model_target = models_dir / (product_id + ".glb")
        blend_target = sources_dir / (product_id + ".blend")
        shutil.copy2(glb_path, model_target)
        shutil.copy2(blend_path, blend_target)

        assets[product_id] = {
            "id": product_id,
            "name": product_id.replace("_", " ").replace("-", " ").title(),
            "family": spec["family"],
            "shape": spec["shape"],
            "material": spec["material"],
            "dimensions_mm": spec["dimensions_mm"],
            "model": "models/" + model_target.name,
            "render": "renders/" + webp_path.name,
            "blender_source": "sources/" + blend_target.name,
            "model_sha256": sha256(model_target),
            "poster_sha256": sha256(webp_path),
            "source_glb_bytes": glb_path.stat().st_size,
            "render_bytes": webp_path.stat().st_size,
            "status": report.get("status", "prototype_generated"),
            "quality_stage": report.get("quality_stage", "prototype"),
            "quality_stage_label": "PROTO · VALIDACIÓN PENDIENTE",
            "commercial_ready": False,
            "approved": False,
            "review_status": "pending_visual_ergonomic_and_material_review",
            "required_next_gates": report.get("required_next_gates", [])
        }

    products: dict[str, dict] = {}
    valid_ids = set(assets)
    for assignment in mapping.get("assignments", []):
        product_id = assignment["product_id"]
        if product_id not in {p["id"] for p in menu["products"]}:
            raise SystemExit("Serviceware assignment references an unknown menu item: " + product_id)
        unknown = set(assignment.get("serviceware_ids", [])) - valid_ids
        if unknown:
            raise SystemExit("Unknown serviceware IDs in " + product_id + ": " + ", ".join(sorted(unknown)))
        products[product_id] = {
            "serviceware_ids": assignment.get("serviceware_ids", []),
            "equipment_product_id": assignment.get("equipment_product_id"),
            "assignment_status": assignment.get("assignment_status", "proposal"),
            "source_rule": assignment.get("source_rule", "")
        }

    if len(products) != len(menu["products"]):
        raise SystemExit("Serviceware assignment must cover all 62 menu products.")

    manifest = {
        "schema_version": "1.0.0",
        "catalog_version": catalog.get("catalog_version", "unknown"),
        "menu_version": menu.get("menu_version"),
        "asset_count": len(assets),
        "product_assignment_count": len(products),
        "unit": "mm",
        "source": "PHOTO2GEOMETRY automatic factory + Blender Cycles",
        "quality_policy": {
            "generated_assets_are_prototypes": True,
            "commercial_ready": False,
            "approved": False,
            "review_status": "pending_visual_ergonomic_and_material_review",
            "warning": "Proporciones y materiales son propuestas paramétricas, no medidas ni vajilla real verificada de Koffein."
        },
        "assets": assets,
        "products": products
    }
    manifest_path = output / "kcx-serviceware-assets.v1.json"
    manifest_path.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    map_output = PLUGIN_ASSETS / "kcx-menu-serviceware-map.v1.json"
    map_output.parent.mkdir(parents=True, exist_ok=True)
    map_output.write_text(json.dumps(mapping, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    checksum_path = output / "SHA256SUMS.txt"
    files = sorted([*models_dir.glob("*.glb"), *renders_dir.glob("*.webp"), *sources_dir.glob("*.blend"), manifest_path])
    checksum_path.write_text("".join(f"{sha256(path)}  {path.relative_to(output).as_posix()}\n" for path in files), encoding="utf-8")

    print(json.dumps({
        "serviceware_assets": len(assets),
        "menu_products_mapped": len(products),
        "generated_glb_count": len(reports),
        "cycles_render_count": len(renders),
        "manifest": str(manifest_path),
        "status": "prototypes_only_approval_pending"
    }, indent=2))


if __name__ == "__main__":
    main()
