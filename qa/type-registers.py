"""Recompile the three UNO type registries from a local Core checkout."""
import argparse
from hashlib import sha256
from pathlib import Path
import re
import subprocess
from tempfile import TemporaryDirectory

from registry_inputs import registries, require

# Dependency order, target, IDL count, release entity count and input manifest.
targets = {
    'udkapi': ('types.rdb', 418, 416, '51c27bc6d6d5ab5518dc109666b248444b96470d1f1642b41e0a3009f8448914'),
    'offapi': ('types/offapi.rdb', 3965, 3951, 'ab1523a40af39e03d5bde590abebb0a7526ac8cc3c78c1184ad172b8c107e345'),
    'oovbaapi': ('types/oovbaapi.rdb', 1061, 1061, 'f13ccb2146be853e4cbc05ac3a5579a8197b3c49231134f2e963b2f3f00d21b6'),
}


def entities(root, api):
    _, count, selected, digest = targets[api]
    rule = 'UnoApi_'+api+'.mk'
    paths = [path.relative_to(root).as_posix() for path in root.rglob('*.idl')]
    require(len(paths) == count, api+' IDL count')
    listing = ''.join(sha256((root/path).read_bytes()).hexdigest()+'  '+path+'\n'
                      for path in sorted([rule, *paths]))
    require(sha256(listing.encode()).hexdigest() == digest, api+' inputs')
    # Read the fixed Makefile declarations, excluding the release-inactive
    # Emscripten debug block. Never execute Makefile commands from a checkout.
    text = (root/rule).read_text(encoding='utf-8')
    text = re.sub(r'(?ms)^ifeq \(\$\(OS\)-\$\(ENABLE_DBGUTIL\),EMSCRIPTEN-TRUE\).*?^endif$', '', text)
    pattern = r'gb_UnoApi_add_idlfiles(?:_nohdl|_noheader)?,'+api+r',([^,]*),(.*?)\)\)'
    names = [path.replace('/', '.')+'.'+name
             for path, group in re.findall(pattern, text, re.S)
             for name in group.replace('\\', ' ').split()]
    require(len(names) == len(set(names)) == selected, api+' entities')
    return ' '.join(names)


def compare(original, rebuilt):
    if original == rebuilt:
        return 'identical'
    # Constrain the exception to explicit SDK releases. Check both
    # full producer fields as well as every byte before and after the field.
    def stamp(version):
        return b'\0** Created by LibreOffice '+version+b' unoidl-write **\0'
    require(original.startswith(stamp(b'24.8.8.0'), 16), 'original producer')
    versions = {b'26.8.0.0': [44, 48], b'24.2.7.2': [46, 48, 50]}
    version = next((v for v in versions if rebuilt.startswith(stamp(v), 16)), None)
    require(version is not None, 'SDK producer '+repr(rebuilt[43:51]))
    require(len(original) == len(rebuilt), 'registry size')
    differences = [i for i, (a, b) in enumerate(zip(original, rebuilt)) if a != b]
    require(differences == versions[version], 'registry content')
    return 'producer differs only at offsets '+str(differences)+' with SDK '+version.decode('ascii')


def check(core, tool, temp):
    original = registries()
    dependencies = []
    for api, (path, _, count, _) in targets.items():
        root = core/api
        response = temp/(api+'.txt')
        response.write_text(entities(root, api), encoding='utf-8')
        output = temp/(api+'.rdb')
        subprocess.run([tool, *dependencies, root, '@'+str(response), output],
                       cwd=temp, check=True, timeout=120)
        data = original['/instdir/program/'+path]
        status = compare(data, output.read_bytes())
        print('PASS', path, count, 'entities,', len(data), 'bytes,', status)
        dependencies.append(output)


if __name__ == '__main__':
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument('core', type=Path, help='Core tree containing udkapi, offapi and oovbaapi')
    cli.add_argument('--tool', type=Path, required=True, help='Trusted SDK unoidl-write executable')
    args = cli.parse_args()
    with TemporaryDirectory(prefix='writer-types-') as name:
        check(args.core.resolve(), args.tool.absolute(), Path(name).resolve())
