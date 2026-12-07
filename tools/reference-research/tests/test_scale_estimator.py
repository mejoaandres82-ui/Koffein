import json
import pathlib
import subprocess
import sys
import unittest

ROOT = pathlib.Path(__file__).resolve().parents[3]
SCRIPT = ROOT / "tools/reference-research/estimate-scale.py"

class ScaleEstimatorTests(unittest.TestCase):
    def run_tool(self, *args):
        return subprocess.run([sys.executable, str(SCRIPT), *args], capture_output=True, text=True)

    def test_known_same_plane_anchor(self):
        result = self.run_tool("--known-mm", "60", "--known-px", "300", "--target-px", "180", "--tolerance-mm", "1", "--perspective-corrected")
        self.assertEqual(result.returncode, 0, result.stderr)
        data = json.loads(result.stdout)
        self.assertEqual(data["target_estimate_mm"], 36.0)
        self.assertEqual(data["interval_mm"], [35.4, 36.6])
        self.assertEqual(data["status"], "calibrated_estimate")

    def test_without_perspective_confirmation_stays_provisional(self):
        result = self.run_tool("--known-mm", "60", "--known-px", "300", "--target-px", "180")
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(json.loads(result.stdout)["status"], "provisional_same_plane_only")

    def test_zero_pixel_span_is_rejected(self):
        result = self.run_tool("--known-mm", "60", "--known-px", "0", "--target-px", "180")
        self.assertNotEqual(result.returncode, 0)

if __name__ == "__main__":
    unittest.main()
