#!/usr/bin/env python3
"""Deterministic pixel-to-mm transfer from a known coplanar metric anchor."""
from __future__ import annotations
import argparse,json,math,sys
def main():
    p=argparse.ArgumentParser(description="Calcula escala solo con referencia métrica conocida.")
    p.add_argument("--known-mm",type=float,required=True);p.add_argument("--known-px",type=float,required=True);p.add_argument("--target-px",type=float,required=True)
    p.add_argument("--tolerance-mm",type=float,default=0.0);p.add_argument("--perspective-corrected",action="store_true");a=p.parse_args()
    vals=[a.known_mm,a.known_px,a.target_px,a.tolerance_mm]
    if not all(math.isfinite(v) for v in vals) or min(vals[:3])<=0 or a.tolerance_mm<0: raise ValueError("Dimensiones y píxeles deben ser positivos y finitos; tolerancia no negativa.")
    ratio=a.known_mm/a.known_px; estimate=a.target_px*ratio; uncertainty=a.target_px*a.tolerance_mm/a.known_px
    status="calibrated_estimate" if a.perspective_corrected else "provisional_same_plane_only"
    limits=["El ancla y el objetivo deben compartir plano/profundidad aproximada.","La incertidumbre solo propaga la tolerancia del ancla; no incluye error de selección de píxeles."]
    if not a.perspective_corrected: limits.append("No se confirmó corrección de perspectiva.")
    result={"method":"known_reference_same_plane","unit":"mm","mm_per_pixel":round(ratio,8),"target_estimate_mm":round(estimate,4),"interval_mm":[round(max(0,estimate-uncertainty),4),round(estimate+uncertainty,4)],"known_reference_mm":a.known_mm,"known_reference_pixel_span":a.known_px,"target_pixel_span":a.target_px,"perspective_corrected":a.perspective_corrected,"status":status,"limitations":limits,"warning":"Sin ancla métrica coplanar, una imagen no determina escala absoluta."}
    print(json.dumps(result,ensure_ascii=False,indent=2))
if __name__=="__main__":
    try: main()
    except Exception as e: print("[scale-estimator] "+str(e),file=sys.stderr);sys.exit(1)
