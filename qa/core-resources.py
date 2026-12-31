"""Verify the inventory against published Git tree metadata, without sending files."""
import argparse
import json
from pathlib import Path
from urllib.request import urlopen

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('--cache', type=Path, help='Use previously saved GitHub responses offline')
args = parser.parse_args()
root = Path(__file__).resolve().parents[1]
report = json.loads((root/'suite-030/results/engine-inventory.json').read_bytes())
commit = 'd1c9e0e4e1ddeb24fe8f93e56860b3765043f8b1'
api = 'https://api.github.com/repos/LibreOffice/core/'
if report['coreBuildId'] != commit:
    raise ValueError('Review Core revision')


def read(name, endpoint):
    if args.cache:
        return json.loads((args.cache/(name+'.json')).read_bytes())
    with urlopen(api+endpoint, timeout=90) as response:
        return json.load(response)


def tree(name, oid, recursive=True):
    data = read(name, 'git/trees/'+oid+('?recursive=1' if recursive else ''))
    if data['sha'] != oid or (not recursive and data['truncated']):
        raise ValueError('Invalid Git tree '+name)
    return data['tree']


revision = read('commit', 'commits/'+commit)
if revision['sha'] != commit:
    raise ValueError('Unexpected commit')
oid = revision['commit']['tree']['sha']
roots = {item['path']: item['sha'] for item in tree('root', oid, False) if item['type']=='tree'}
# GitHub truncates the recursive result for the full Core repository. Resolve
# missing paths through their own top-level trees. Never infer a missing match.
blobs = {item['path']: item['sha'] for item in tree('core', oid) if item['type']=='blob'}
checked = set()
for section, expected in [('resources', 1677), ('colibre', 4526)]:
    rows = [item for item in report[section] if 'corePath' in item]
    if len(rows) != expected:
        raise ValueError('Unexpected match count for '+section)
    for row in rows:
        path = row['corePath']
        parent = path.split('/')[0]
        if path not in blobs and parent not in checked:
            checked.add(parent)
            blobs.update({parent+'/'+item['path']: item['sha']
                          for item in tree(parent, roots[parent]) if item['type']=='blob'})
        if blobs.get(path) != row['gitBlob']:
            raise ValueError('No matching Core blob at '+path)
    print('PASS', len(rows), section, 'matches at', commit)
