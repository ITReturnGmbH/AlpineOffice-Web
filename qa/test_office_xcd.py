"""Reject modified Core inputs before invoking any downloaded build code."""
from pathlib import Path
import shutil
import sys
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

import office_xcd

core = None


class OfficeInputs(unittest.TestCase):
    def test_pinned_inputs(self):
        if core is None:
            self.skipTest("Run directly with a local Core tree")
        with TemporaryDirectory(prefix='test-xcd-') as name:
            work = Path(name)
            subset = work/'subset'
            office_xcd.stage(core, subset)
            script = subset/office_xcd.merger
            schema = subset/'officecfg/registry/component-update.dtd'
            for path in (script, schema):
                with self.subTest(path=path), patch.object(office_xcd, 'filters') as merge:
                    original = path.read_bytes()
                    path.write_bytes(original+b' ')
                    with self.assertRaisesRegex(ValueError, 'input digest'):
                        office_xcd.rebuild(subset, work)
                    merge.assert_not_called()
                    path.write_bytes(original)
            folder = subset/office_xcd.fragments
            shutil.copyfile(next(folder.rglob('*.xcu')), folder/'extra.xcu')
            with self.assertRaisesRegex(ValueError, 'input count'):
                office_xcd.stage(subset, work/'extra')


if __name__ == '__main__':
    core = Path(sys.argv.pop(1))
    unittest.main()
