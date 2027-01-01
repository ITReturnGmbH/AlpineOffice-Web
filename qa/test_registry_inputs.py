"""Regression cases for the two register comparisons, without an SDK."""
from pathlib import Path
from runpy import run_path
import unittest

from registry_inputs import registries

base = Path(__file__).resolve().parent
types = run_path(str(base/'type-registers.py'))
services = run_path(str(base/'service-registers.py'))


class RegistryTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.data = registries()

    def test_exact_or_known_producer_only(self):
        for path, data in self.data.items():
            if '/types' not in path:
                continue
            with self.subTest(path=path):
                self.assertEqual(types['compare'](data, data), 'identical')
                noble = data.replace(b'24.8.8.0', b'24.2.7.2', 1)
                self.assertIn('[46, 48, 50]', types['compare'](data, noble))
                for i in [46, 48, 50, 51, len(data)-1]:
                    changed = bytearray(noble)
                    changed[i] ^= 1
                    with self.assertRaises(ValueError):
                        types['compare'](data, changed)
                sdk = data.replace(b'24.8.8.0', b'26.8.0.0', 1)
                self.assertIn('producer differs', types['compare'](data, sdk))
                for i in [0, 8, 44, 48, 69, len(data)-1]:
                    changed = bytearray(sdk)
                    changed[i] ^= 1
                    with self.assertRaises(ValueError):
                        types['compare'](data, changed)
                with self.assertRaises(ValueError):
                    types['compare'](data, sdk[:-1])

    def test_wrong_service_order(self):
        path = '/instdir/program/services.rdb'
        source = self.data[path]
        a = source.index(b'<component ')
        b = source.index(b'<component ', a+1)
        c = source.index(b'<component ', b+1)
        changed = source[:a]+source[b:c]+source[a:b]+source[c:]
        with self.assertRaisesRegex(ValueError, 'services.rdb'):
            services['compare']({**self.data, path: changed})


if __name__ == '__main__':
    unittest.main()
