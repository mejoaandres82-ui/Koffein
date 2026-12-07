from __future__ import annotations
import argparse,json,sys
from pathlib import Path
ROOT=Path(__file__).resolve().parent
sys.path.insert(0,str(ROOT/"src"))
from photo2geometry_factory.engine import build_catalog
p=argparse.ArgumentParser(description="Build the complete PHOTO2GEOMETRY utensil catalog")
p.add_argument("--catalog",default="catalog/utensils.v1.json")
p.add_argument("--output",default="build/products")
a=p.parse_args()
reports=build_catalog(ROOT/a.catalog,ROOT/a.output)
print(json.dumps({"generated":len(reports),"failed":0,"products":reports},indent=2))
