import unittest
from engine_resources import file_ranges


class PackageIndex(unittest.TestCase):
    script = ('loadPackage({files:[{filename:"/tabcolordialog.ui",start:0,end:14924e3},'
              '{filename:"/textimportcsv.ui",start:14924e3,end:14977937}],remote_package_size:14977937})')

    def test_scientific_boundary(self):
        self.assertEqual(file_ranges(self.script, 14977937), [
            ('/tabcolordialog.ui', 0, 14924000), ('/textimportcsv.ui', 14924000, 14977937)])

    def test_reject_partial_or_ambiguous_index(self):
        for old, new in [('start:0', 'start:1'), ('start:14924e3', 'start:14924001'),
                         ('start:14924e3', 'start:14923999'), ('end:14924e3', 'end:14924e-3'),
                         ('end:14924e3', 'end:14924e999'), ('end:14977937', 'end:14977936'),
                         ('end:14977937', 'end:14977938'), ('end:14924e3', 'end:0'),
                         ('/textimportcsv.ui', '/tabcolordialog.ui'), ('/textimportcsv.ui', '/../a'),
                         ('},{filename', '},unknown,{filename'), ('size:14977937', 'size:0')]:
            with self.subTest(new=new), self.assertRaises(ValueError):
                file_ranges(self.script.replace(old,new), 14977937)
        with self.assertRaises(ValueError):
            file_ranges(self.script+self.script, 14977937)
        with self.assertRaises(ValueError):
            file_ranges(self.script, 14977938)


class RegistryChecks(unittest.TestCase):
    def test_incomplete_or_incorrect_registries(self):
        from engine_resources import generated_resource
        for path, data in [
            ('program/services.rdb', b'<components xmlns="http://openoffice.org/2010/uno-components"/>'),
            ('program/types.rdb', b'UNOIDL\xff\0'),
            ('program/types/oovbaapi.rdb', b'LibreOffice 24.8.8.0 unoidl-write'),
            ('share/registry/main.xcd', b'<data/>'),
        ]:
            with self.subTest(path=path), self.assertRaises(ValueError):
                generated_resource('/instdir/'+path, data)

    def test_empty_registry_has_structure_only(self):
        from engine_resources import generated_resource
        entry = generated_resource('/instdir/share/registry/ctlseqcheck.xcd',
                                   b'<data xmlns="http://openoffice.org/2001/registry"/>')
        self.assertEqual(entry['comparison'], 'structure-only')
        self.assertEqual(entry['children'], 0)
