import json, math, pathlib, unittest
BASE=pathlib.Path(__file__).resolve().parents[1]
def load(name): return json.loads((BASE/name).read_text(encoding='utf-8'))
class LowTumblerRecipeTests(unittest.TestCase):
    def test_parameter_ids_unique_and_under_limit(self):
        d=load('parameter_registry.json'); ids=[p['parameter_id'] for p in d['parameters']]
        self.assertEqual(len(ids),len(set(ids)))
        self.assertLessEqual(d['parameter_counts']['active_total'],1000)
    def test_dependencies_resolve(self):
        d=load('parameter_registry.json'); ids={p['parameter_id'] for p in d['parameters']}
        for p in d['parameters']:
            for dep in p['dependencies']: self.assertIn(dep,ids)
    def test_numeric_ranges(self):
        d=load('parameter_registry.json')
        for p in d['parameters']:
            v=p['value']; r=p['valid_range']
            if isinstance(v,(int,float)) and not isinstance(v,bool) and r:
                self.assertGreaterEqual(v,r['min'],p['parameter_id']); self.assertLessEqual(v,r['max'],p['parameter_id'])
    def test_nominal_capacity_conversion(self):
        d=load('parameter_registry.json'); p={x['parameter_id']:x for x in d['parameters']}
        self.assertAlmostEqual(p['GEO_CAPACITY_ML']['value'],8*29.5735295625,places=5)
    def test_geometry_profile_bounds(self):
        g=load('geometry_recipe.json'); z=[p[1] for p in g['profile_coordinates_rz_mm']]
        self.assertAlmostEqual(min(z),0.0); self.assertAlmostEqual(max(z),82.55)
        self.assertGreaterEqual(min(p[0] for p in g['profile_coordinates_rz_mm']),0)
    def test_profile_ring_parameter_matches_geometry(self):
        g=load('geometry_recipe.json'); d=load('parameter_registry.json')
        p={x['parameter_id']:x for x in d['parameters']}
        self.assertEqual(p['GEO_PROFILE_RING_COUNT']['value'],len(g['profile_coordinates_rz_mm']))
        self.assertEqual(g['topology']['profile_rings'],len(g['profile_coordinates_rz_mm']))
    def test_base_contact_diameter_matches_profile(self):
        g=load('geometry_recipe.json'); d=load('parameter_registry.json')
        p={x['parameter_id']:x for x in d['parameters']}
        self.assertAlmostEqual(2*g['profile_coordinates_rz_mm'][1][0],p['GEO_CONTACT_FLAT_DIAMETER_MM']['value'])
    def test_seed_has_integer_type(self):
        d=load('parameter_registry.json'); p={x['parameter_id']:x for x in d['parameters']}
        self.assertIsInstance(p['VARIATION_SEED']['value'],int)
        self.assertNotIsInstance(p['VARIATION_SEED']['value'],bool)
    def test_evidence_references_resolve(self):
        d=load('parameter_registry.json'); ev=load('evidence_register.json'); ids={x['evidence_id'] for x in ev['sources']}
        for p in d['parameters']:
            for eid in p['evidence_ids']: self.assertIn(eid,ids,p['parameter_id'])
if __name__=='__main__': unittest.main()