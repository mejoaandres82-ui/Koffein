#!/usr/bin/env python3
"""Analyze batches of open-license candidates using local Ollama; cache images outside Git."""
from __future__ import annotations
import argparse, base64, hashlib, json, mimetypes, pathlib, sys, time, urllib.error, urllib.parse, urllib.request

ROOT = pathlib.Path(__file__).resolve().parents[2]
DEFAULT_CORPUS = ROOT / "research/editorial-3d/01-image-corpus.json"
DEFAULT_OUTPUT = ROOT / "research/editorial-3d/02-visual-analysis.json"
SCHEMA_PATH = ROOT / "catalog/research/schemas/editorial-visual-analysis.schema.json"
DEFAULT_CACHE = ROOT / ".cache/koffein-editorial-3d/images"
MAX_BYTES = 25 * 1024 * 1024
DISCLAIMER = "Visual observations only. This external reference does not establish the actual Koffein product, recipe, vessel, or physical dimensions."

def license_precheck(name: str, url: str) -> bool:
    label = (name or "").strip().lower()
    href = (url or "").strip().lower()
    if not label or not href.startswith("https://"):
        return False
    if any(token in label for token in ("noncommercial", "non-commercial", "nc-", "no derivatives", "no-derivatives")):
        return False
    return any(token in label for token in ("cc0", "pdm", "public domain", "public-domain", "cc by", "cc-by", "by-sa", "by"))

def write_json(path: pathlib.Path, data: dict) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(path.suffix + ".tmp")
    tmp.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    tmp.replace(path)

def download_image(url: str, cache: pathlib.Path) -> tuple[pathlib.Path, str]:
    parsed = urllib.parse.urlparse(url)
    if parsed.scheme != "https" or not parsed.netloc:
        raise ValueError("Solo se permiten URLs HTTPS.")
    req = urllib.request.Request(url, headers={"User-Agent": "KoffeinEditorial3DResearch/1.0", "Accept": "image/*"})
    with urllib.request.urlopen(req, timeout=35) as response:
        mime = response.headers.get_content_type()
        if not mime.startswith("image/"):
            raise ValueError("La URL no devolvió imagen: " + mime)
        data = response.read(MAX_BYTES + 1)
    if not data or len(data) > MAX_BYTES:
        raise ValueError("Imagen vacía o mayor a 25 MB.")
    digest = hashlib.sha256(data).hexdigest()
    ext = mimetypes.guess_extension(mime) or ".img"
    cache.mkdir(parents=True, exist_ok=True)
    path = cache / (digest + ext)
    if not path.exists():
        path.write_bytes(data)
    return path, digest

def analyze_with_ollama(image_path: pathlib.Path, reference_id: str, archetype: str, model: str, host: str, schema: dict) -> dict:
    encoded = base64.b64encode(image_path.read_bytes()).decode("ascii")
    system = ("Analista visual editorial 3D. Describe solo lo visible. No inventes dimensiones, receta, marca, focal exacta, "
              "material físico no visible ni valores PBR. Sin ancla métrica la escala absoluta no puede recuperarse; dimensiones null.")
    user = ("Responde JSON según el esquema. Analiza composición normalizada, vista, silueta, piezas visibles, proporciones relativas, "
            "señales de material, dirección aparente de luz, sombras, contraste y oclusiones. Focal solo con EXIF inequívoco; si no, null "
            "y estimate_status=unknown. No afirmes que sea producto Koffein. Arquetipo candidato: " + archetype)
    payload = {"model": model, "stream": False, "format": schema, "options": {"temperature": 0},
               "messages": [{"role": "system", "content": system}, {"role": "user", "content": user, "images": [encoded]}]}
    req = urllib.request.Request(host.rstrip("/") + "/api/chat", data=json.dumps(payload).encode("utf-8"),
                                 headers={"Content-Type": "application/json"})
    with urllib.request.urlopen(req, timeout=240) as response:
        body = json.loads(response.read().decode("utf-8"))
    result = json.loads(body.get("message", {}).get("content", ""))
    allowed = schema["properties"]["archetype_id"]["enum"]
    result.update({"schema_version": "1.0.0", "reference_id": reference_id,
                   "analysis_status": "analyzed_pending_review",
                   "archetype_id": archetype if archetype in allowed else "other_unclassified",
                   "model_disclaimer": DISCLAIMER})
    scale = result.get("scale_assessment", {})
    scale.update({"absolute_scale_recoverable": False, "method": "none", "known_reference": None, "status": "unresolved"})
    dimensions = scale.get("dimensions_mm") or {"height": None, "width": None, "depth": None}
    scale["dimensions_mm"] = {key: None for key in dimensions}
    scale["limitations"] = list(scale.get("limitations") or []) + ["Visión monocular sin ancla métrica: escala física no recuperable."]
    result["scale_assessment"] = scale
    return result

def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--corpus", default=str(DEFAULT_CORPUS))
    parser.add_argument("--output", default=str(DEFAULT_OUTPUT))
    parser.add_argument("--cache-dir", default=str(DEFAULT_CACHE))
    parser.add_argument("--host", default="http://127.0.0.1:11434")
    parser.add_argument("--model", default="moondream")
    parser.add_argument("--batch-size", type=int, default=25)
    parser.add_argument("--pause-seconds", type=float, default=0.5)
    args = parser.parse_args()
    corpus = json.loads(pathlib.Path(args.corpus).resolve().read_text(encoding="utf-8"))
    schema = json.loads(SCHEMA_PATH.read_text(encoding="utf-8"))
    output = pathlib.Path(args.output).resolve()
    cache = pathlib.Path(args.cache_dir).resolve()
    prior = json.loads(output.read_text(encoding="utf-8")) if output.exists() else {"records": [], "errors": []}
    records = list(prior.get("records", []))
    done = {row.get("reference_id") for row in records}
    candidates = [row for row in corpus.get("references", []) if row.get("selected_for_analysis")]
    pending = [row for row in candidates if row.get("reference_id") not in done][:max(1, args.batch_size)]
    errors = list(prior.get("errors", []))
    skipped = []
    for index, ref in enumerate(pending, 1):
        ref_id = ref.get("reference_id") or ref.get("id") or "unknown"
        if not license_precheck(ref.get("license", ""), ref.get("license_url", "")):
            skipped.append({"reference_id": ref_id, "status": "metadata_only", "reason": "license_not_prechecked"})
            continue
        try:
            image_path, digest = download_image(ref.get("image_url", ""), cache)
            archetype = (ref.get("archetype_ids") or ["other_unclassified"])[0]
            observation = analyze_with_ollama(image_path, ref_id, archetype, args.model, args.host, schema)
            records.append({"reference_id": ref_id, "archetype_ids": ref.get("archetype_ids", []),
                            "editorial_set_ids": ref.get("editorial_set_ids", []),
                            "source_metadata": {key: ref.get(key) for key in ("providers", "title", "creator", "source_url", "image_url", "license", "license_version", "license_url", "attribution", "width", "height", "queries")},
                            "local_image_sha256": digest, "analysis_model": args.model,
                            "analysis_status": "analyzed_pending_review", "observations": observation})
            write_json(output, {"schema_version": "1.0.0", "research_id": "KOFFEIN_EDITORIAL_3D",
                                "status": "batch_in_progress", "records": records, "errors": errors, "skipped": skipped})
        except (OSError, ValueError, urllib.error.URLError, json.JSONDecodeError, KeyError) as exc:
            errors.append({"reference_id": ref_id, "error": str(exc)})
            write_json(output, {"schema_version": "1.0.0", "research_id": "KOFFEIN_EDITORIAL_3D",
                                "status": "batch_in_progress", "records": records, "errors": errors, "skipped": skipped})
        if index < len(pending):
            time.sleep(max(0, args.pause_seconds))
    final = {"schema_version": "1.0.0", "research_id": "KOFFEIN_EDITORIAL_3D",
             "status": "batch_in_progress" if pending else "no_pending_selected_references",
             "updated_at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
             "records": records, "errors": errors, "skipped": skipped,
             "progress": {"records_analyzed": len(records),
                          "human_reviewed": sum(1 for row in records if row.get("analysis_status") == "human_reviewed"),
                          "metadata_only_skipped": len(skipped)}}
    write_json(output, final)
    print(json.dumps(final["progress"], ensure_ascii=False, indent=2))
    return 0

if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except Exception as exc:
        print("[editorial-analysis] " + str(exc), file=sys.stderr)
        raise SystemExit(1)
