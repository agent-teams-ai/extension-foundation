"""Read-only observation of one P7 grant in disposable Notes TEST data."""
import json
import sqlite3
import sys
from pathlib import Path

if len(sys.argv) not in (3, 4):
    raise SystemExit(2)
path, mode = Path(sys.argv[1]), sys.argv[2]
expected = sys.argv[3] if len(sys.argv) == 4 else None
connection = sqlite3.connect((path / 'notes.db').as_uri() + '?mode=ro', uri=True)
try:
    connection.execute('BEGIN')
    rows = connection.execute("SELECT value FROM plugin_record WHERE kind='grants' AND deleted=0").fetchall()
    grants = [grant for (value,) in rows for grant in json.loads(value).get('grants', [])]
    exact = [grant for grant in grants if grant.get('contribution') == 'bob/history/tab'
             and grant.get('target') == 'test/projects.readHistory'
             and grant.get('for') == 'person:local' and grant.get('answer') == 'yes'
             and grant.get('lasts') == 'once'
             and grant.get('object') == {'type': 'test/project', 'id': ['P7']}
             and grant.get('input') == 'sha256:7c30f223fb2b2868607de1e6cb32e57ae1aa10678ac7fb62f374d333dbe86b09']
    if mode == 'before' and len(exact) == 1 and 'root' not in exact[0]:
        decisions = [json.loads(value) for (value,) in connection.execute('SELECT line FROM history_row')]
        if not any(item.get('kind') == 'decision' and item.get('plugin') == 'bob/history'
                   and item.get('target') == 'test/projects.readHistory' and item.get('by') == {'kind': 'person', 'id': 'local'}
                   and item.get('objects') == [{'type': 'test/project', 'id': ['P7']}]
                   and item.get('what') == 'once ' + exact[0]['id'].rsplit('#', 1)[0] for item in decisions):
            raise SystemExit(1)
        print(exact[0]['id'])
    elif mode == 'after' and expected is not None and not any(item.get('id') == expected for item in grants):
        print('consumed')
    else:
        raise SystemExit(1)
finally:
    connection.close()
