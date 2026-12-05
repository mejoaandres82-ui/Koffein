#!/usr/bin/env python3
"""Analyze one selected image using Ollama locally; never infer absolute scale."""
from __future__ import annotations
import argparse,base64,json,mimetypes,pathlib,sys,urllib.error,urllib.request
ROOT=pathlib.Path(__file__).resolve().parents[2]
SCHEMA=json.loads((ROOT/"catalog/3d-scenes/reference-analysis.schema.json").read_text(encoding="utf-8"))
DISCLAIMER="Visual observations only. This external reference does not establish the actual Koffein product, recipe, vessel, or physical dimensions."
def main():
    p=argparse.ArgumentParser(description="Analiza una referencia visual con Ollama local.")
    p.add_argument("--image",required=True);p.add_argument("--reference-id",required=True);p.add_argument("--model",default="moondream");p.add_argument("--host",default="http://127.0.0.1:11434");p.add_argument("--out")
    a=p.parse_args(); image=pathlib.Path(a.image).expanduser().resolve()
    if not image.is_file(): raise FileNotFoundError(f"No existe la imagen: {image}")
    mime=mimetypes.guess_type(image.name)[0] or ""
    if mime not in {"image/jpeg","image/png","image/webp"}: raise ValueError("Usa JPG, PNG o WebP.")
    encoded=base64.b64encode(image.read_bytes()).decode("ascii")
    system=("Analista visual para reconstrucción 3D. Describe solo evidencia visible. No adivines dimensiones, receta, marca, volumen ni identidad. Sin ancla métrica coplanar, absolute_scale_recoverable=false y dimensiones null. Devuelve JSON conforme al esquema.")
    user=("Analiza categoría, vista, piezas visibles, silueta, proporciones relativas, señales de material, oclusiones y desconocidos. No afirmes que sea producto Koffein. Usa height_to_width solo si el objeto completo es visible. Sin referencia métrica identificable y coplanar: method=none, status=unresolved y dimensiones null.")
    payload={"model":a.model,"stream":False,"format":SCHEMA,"options":{"temperature":0},"messages":[{"role":"system","content":system},{"role":"user","content":user,"images":[encoded]}]}
    req=urllib.request.Request(a.host.rstrip("/")+"/api/chat",data=json.dumps(payload).encode(),headers={"Content-Type":"application/json"})
    try:
        with urllib.request.urlopen(req,timeout=180) as response: body=json.loads(response.read().decode())
    except urllib.error.URLError as e: raise RuntimeError("No se pudo conectar con Ollama. Comprueba que esté abierto y el modelo instalado.") from e
    result=json.loads(body.get("message",{}).get("content",""))
    result.update({"schema_version":"1.0.0","reference_id":a.reference_id,"analysis_status":"analyzed_pending_review","model_disclaimer":DISCLAIMER})
    # A VLM cannot certify metric calibration from an image. Keep all physical
    # dimensions unresolved here; the separate scale tool requires human-supplied
    # anchor measurements and explicit perspective confirmation.
    scale=result.get("scale_assessment",{})
    scale["absolute_scale_recoverable"]=False
    scale["method"]="none"
    scale["known_reference"]=None
    scale["status"]="unresolved"
    scale["dimensions_mm"]={k:None for k in (scale.get("dimensions_mm") or {"height":None,"width":None})}
    scale["limitations"]=list(scale.get("limitations") or [])+["La etapa de visión no calibra escala métrica. Usa estimate-scale.py solo después de verificar manualmente un ancla coplanar."]
    text=json.dumps(result,ensure_ascii=False,indent=2)+"\n"
    if a.out:
        out=pathlib.Path(a.out).expanduser().resolve();out.parent.mkdir(parents=True,exist_ok=True);out.write_text(text,encoding="utf-8")
    print(text,end="")
if __name__=="__main__":
    try: main()
    except Exception as e: print("[reference-analysis] "+str(e),file=sys.stderr);sys.exit(1)
