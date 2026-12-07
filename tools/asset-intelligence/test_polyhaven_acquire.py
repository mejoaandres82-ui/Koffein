import hashlib
import tempfile
import unittest
from pathlib import Path

from acquire_polyhaven import choose_blend_entry, safe_child, verify_payload


class PolyHavenAcquireTests(unittest.TestCase):
    def test_choose_preferred_blend_resolution(self):
        files = {
            "blend": {
                "1k": {"blend": {"url": "https://dl.polyhaven.org/one.blend"}},
                "2k": {"blend": {"url": "https://dl.polyhaven.org/two.blend"}},
                "4k": {"blend": {"url": "https://dl.polyhaven.org/four.blend"}},
            }
        }
        resolution, entry = choose_blend_entry(files, "2k")
        self.assertEqual(resolution, "2k")
        self.assertIn("two.blend", entry["url"])

    def test_fallback_to_available_resolution(self):
        files = {"blend": {"4k": {"blend": {"url": "https://dl.polyhaven.org/four.blend"}}}}
        self.assertEqual(choose_blend_entry(files)[0], "4k")

    def test_rejects_path_traversal(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            with self.assertRaises(ValueError):
                safe_child(root, "../escape.blend")

    def test_validates_size_and_md5(self):
        payload = b"source-data"
        report = verify_payload(payload, {
            "size": len(payload),
            "md5": hashlib.md5(payload).hexdigest()
        }, "test-asset")
        self.assertEqual(report["sha256"], hashlib.sha256(payload).hexdigest())
        with self.assertRaises(ValueError):
            verify_payload(payload, {"size": len(payload) + 1}, "bad-asset")

    def test_rejects_non_https_or_unknown_hosts(self):
        from acquire_polyhaven import request_bytes
        with self.assertRaises(ValueError):
            request_bytes("http://dl.polyhaven.org/file.blend")
        with self.assertRaises(ValueError):
            request_bytes("https://example.org/file.blend")


if __name__ == "__main__":
    unittest.main()
