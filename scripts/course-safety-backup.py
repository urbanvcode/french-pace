# SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"""Consistent SQLite + local media backup; restore rehearsal never targets the app."""
import argparse
import datetime
import hashlib
import json
import shutil
import sqlite3
import subprocess
import zipfile
from pathlib import Path


def digest(path):
    h = hashlib.sha256()
    with path.open('rb') as f:
        for chunk in iter(lambda: f.read(1024 * 1024), b''):
            h.update(chunk)
    return h.hexdigest()


def database_manifest(path):
    with sqlite3.connect(path.as_uri() + '?mode=ro', uri=True) as db:
        tables = [r[0] for r in db.execute("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name")]
        result = {}
        for table in tables:
            quoted = '"' + table.replace('"', '""') + '"'
            hashes = []
            for row in db.execute('SELECT * FROM ' + quoted):
                values = [({'blob': v.hex()} if isinstance(v, bytes) else v) for v in row]
                hashes.append(hashlib.sha256(json.dumps(values, ensure_ascii=False, separators=(',', ':')).encode()).hexdigest())
            result[table] = {'count': len(hashes), 'sha256': hashlib.sha256(''.join(sorted(hashes)).encode()).hexdigest()}
        integrity = db.execute('PRAGMA integrity_check').fetchone()[0]
        foreign_keys = list(db.execute('PRAGMA foreign_key_check'))
        schedule = list(db.execute('SELECT id, updatedAt FROM StudySchedule WHERE active = 1'))
        attempts = list(db.execute('SELECT id, status, revision FROM ScheduledActivityAttempt ORDER BY id'))
        return {'tables': result, 'integrity': integrity, 'foreignKeyIssues': foreign_keys, 'activeSchedules': schedule, 'attempts': attempts}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--source', required=True)
    parser.add_argument('--destination', required=True)
    args = parser.parse_args()
    source, dest = Path(args.source).resolve(), Path(args.destination).resolve()
    if source == dest or (dest / 'manifest.json').exists():
        raise SystemExit('Choose a new backup directory; existing backups are immutable.')
    live = source / 'prisma/dev.db'
    if not live.is_file():
        raise SystemExit('Source database does not exist.')
    dest.mkdir(parents=True, exist_ok=True)
    snapshot = dest / 'database.sqlite'
    if snapshot.exists():
        raise SystemExit('Snapshot already exists.')
    with sqlite3.connect(live.as_uri() + '?mode=ro', uri=True) as original:
        with sqlite3.connect(snapshot) as copy:
            original.backup(copy)
    manifest = {'version': 1, 'createdAt': datetime.datetime.now(datetime.timezone.utc).isoformat(), 'source': str(source), 'database': database_manifest(snapshot), 'media': [], 'browserPreferences': 'Not included; browser storage is not modified by this work.'}
    for directory in ['data/audio', 'data/exams']:
        for item in sorted((source / directory).rglob('*')):
            if not item.is_file():
                continue
            relative = item.relative_to(source)
            target = dest / 'files' / relative
            target.parent.mkdir(parents=True, exist_ok=True)
            try:
                shutil.copy2(item, target)
            except FileNotFoundError:
                # A live disposable cache can expire during enumeration.
                manifest.setdefault('expiredCacheFiles', []).append(str(relative))
                continue
            manifest['media'].append({'path': relative.as_posix(), 'bytes': target.stat().st_size, 'sha256': digest(target)})
    names = set()
    for command in [['git', 'diff', '--name-only', '-z', 'HEAD'], ['git', 'ls-files', '--others', '--exclude-standard', '-z']]:
        names.update(subprocess.check_output(command, cwd=source).decode().split('\0'))
    with zipfile.ZipFile(dest / 'working-source.zip', 'x', zipfile.ZIP_DEFLATED) as archive:
        for name in sorted(filter(None, names)):
            item = source / name
            if item.is_file() and not name.startswith(('exports/', 'docs/media/footage/')):
                archive.write(item, name)
    rehearsal = dest / 'restore-rehearsal'
    rehearsal.mkdir(exist_ok=False)
    restored_db = rehearsal / 'prisma/dev.db'
    restored_db.parent.mkdir(parents=True)
    shutil.copy2(snapshot, restored_db)
    restored = database_manifest(restored_db)
    if restored != manifest['database'] or restored['integrity'] != 'ok':
        raise RuntimeError('Database restore verification failed.')
    for media in manifest['media']:
        target = rehearsal / media['path']
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(dest / 'files' / media['path'], target)
        if digest(target) != media['sha256']:
            raise RuntimeError('Media restore verification failed: ' + media['path'])
    manifest['restoreVerification'] = {'databaseTablesAndContentsMatch': True, 'allMediaHashesMatch': True, 'mediaFiles': len(manifest['media']), 'directory': str(rehearsal)}
    (dest / 'manifest.json').write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding='utf8')
    print(json.dumps({'backup': str(dest), 'tables': len(restored['tables']), 'mediaFiles': len(manifest['media']), 'mediaBytes': sum(m['bytes'] for m in manifest['media']), 'integrity': restored['integrity'], 'restoreVerified': True}))


if __name__ == '__main__':
    main()
