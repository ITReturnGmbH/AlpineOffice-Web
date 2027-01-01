from hashlib import sha256
from pathlib import Path
from runpy import run_path
from tempfile import TemporaryDirectory
import unittest

check = run_path(str(Path(__file__).with_name("compare-0213.py")))
inventory, digest, verify = (check[name] for name in ("inventory", "digest", "verify"))


class ArchiveTest(unittest.TestCase):
    def setUp(self):
        tmp = TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.worker = self.root / "sw.js"
        self.worker.write_bytes(b"worker")
        (self.root / "assets").mkdir()
        (self.root / "assets/ä.txt").write_bytes(b"data")
        self.expected = digest(inventory(self.root))

    def test_manifest(self):
        lines = (f"{sha256(b'data').hexdigest()}  assets/ä.txt\n"
                 f"{sha256(b'worker').hexdigest()}  sw.js\n")
        verify(inventory(self.root), sha256(lines.encode()).hexdigest())

    def test_changes(self):
        self.worker.write_bytes(b"edit")
        with self.assertRaises(ValueError):
            verify(inventory(self.root), self.expected)
        self.worker.unlink()
        with self.assertRaises(ValueError):
            verify(inventory(self.root), self.expected)
        self.worker.write_bytes(b"worker")
        (self.root / "extra").write_bytes(b"")
        with self.assertRaises(ValueError):
            verify(inventory(self.root), self.expected)

    def test_links(self):
        for target in (self.worker, self.root, self.root / "missing"):
            with self.subTest(target=target):
                link = self.root / "link"
                link.symlink_to(target)
                with self.assertRaises(ValueError):
                    inventory(self.root)
                link.unlink()


if __name__ == "__main__":
    unittest.main()
