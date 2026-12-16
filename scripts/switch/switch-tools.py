# SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"""Read-only helpers for the weekend switch (private/docs/overhaul/SWITCH.md).

  python -I scripts/switch/switch-tools.py backup  <live.db> <folder>
  python -I scripts/switch/switch-tools.py snapshot <db> <snapshot.json>   counts, columns, row digests
  python -I scripts/switch/switch-tools.py verify  <snapshot.json> <db>    every old row still there, unchanged
  python -I scripts/switch/switch-tools.py counts  <db> <counts.json>
  python -I scripts/switch/switch-tools.py compare <before.json> <db>
  python -I scripts/switch/switch-tools.py audio   <db> <data-folder>
  python -I scripts/switch/switch-tools.py restore-test <backup.db> <counts-before.json> <scratch.db>

The live database is only ever opened read-only. `restore-test` overwrites the
scratch copy you name, never the live file.
"""
import hashlib, json, os, re, sqlite3, sys, time

def tables(c):
    return [r[0] for r in c.execute("select name from sqlite_master where type='table' and name not like 'sqlite_%' order by 1")]

def count_all(path, readonly=True):
    c = sqlite3.connect(("file:%s?mode=ro" % path.replace("\\", "/")) if readonly else path, uri=readonly, timeout=10)
    out = {t: c.execute('select count(*) from "%s"' % t).fetchone()[0] for t in tables(c)}
    integrity = c.execute("pragma integrity_check").fetchone()[0]
    c.close()
    return out, integrity

def digest(path, names):
    c = sqlite3.connect("file:%s?mode=ro" % path.replace("\\", "/"), uri=True)
    h = hashlib.sha256()
    for t in sorted(names):
        for r in c.execute('select * from "%s" order by 1' % t):
            h.update(repr(r).encode())
    c.close()
    return h.hexdigest()[:16]

def snapshot(path):
    """Per table: row count, column names and a digest of every row over those columns."""
    c = sqlite3.connect("file:%s?mode=ro" % path.replace("\\", "/"), uri=True)
    out = {}
    for t in tables(c):
        cols = [r[1] for r in c.execute('pragma table_info("%s")' % t)]
        out[t] = {"rows": c.execute('select count(*) from "%s"' % t).fetchone()[0], "columns": cols, "digest": table_digest(c, t, cols)}
    c.close()
    return out

def table_digest(c, t, cols):
    h = hashlib.sha256()
    sel = ", ".join('"%s"' % x for x in cols)
    rows = [repr(r) for r in c.execute('select %s from "%s"' % (sel, t))]
    for r in sorted(rows):  # order-independent: a table rebuild may change rowid order
        h.update(r.encode())
    return h.hexdigest()[:24]

def verify(before, path):
    """Every table and column in `before` still there, with the same rows over those columns."""
    c = sqlite3.connect("file:%s?mode=ro" % path.replace("\\", "/"), uri=True)
    now = set(tables(c))
    problems, same = [], 0
    for t, info in before.items():
        if t not in now:
            problems.append("%s: table missing" % t); continue
        cols = [r[1] for r in c.execute('pragma table_info("%s")' % t)]
        gone = [x for x in info["columns"] if x not in cols]
        if gone:
            problems.append("%s: columns missing %s" % (t, gone)); continue
        n = c.execute('select count(*) from "%s"' % t).fetchone()[0]
        d = table_digest(c, t, info["columns"])
        if n != info["rows"] or d != info["digest"]:
            problems.append("%s: rows %d -> %d, content %s" % (t, info["rows"], n, "same" if d == info["digest"] else "CHANGED"))
        else:
            same += 1
    integrity = c.execute("pragma integrity_check").fetchone()[0]
    added = sorted(now - set(before))
    c.close()
    return integrity, same, problems, added

def main(argv):
    cmd = argv[1] if len(argv) > 1 else ""
    if cmd == "snapshot":
        snap = snapshot(argv[2]); json.dump(snap, open(argv[3], "w"), indent=1)
        print("tables", len(snap), "rows", sum(v["rows"] for v in snap.values())); return 0
    if cmd == "verify":
        integrity, same, problems, added = verify(json.load(open(argv[2])), argv[3])
        print("integrity", integrity)
        print("tables unchanged row for row:", same)
        print("new tables:", added or "none")
        print("problems:", problems or "none")
        return 0 if integrity == "ok" and not problems else 1
    if cmd == "backup":
        live, folder = argv[2], argv[3]
        os.makedirs(folder, exist_ok=True)
        if os.path.exists(live + "-journal") or os.path.exists(live + "-wal"):
            print("STOP: a journal or WAL file exists next to the live database; close the app first."); return 1
        src = sqlite3.connect("file:%s?mode=ro" % live.replace("\\", "/"), uri=True, timeout=10)
        target = os.path.join(folder, "backup.db")
        if os.path.exists(target):
            print("STOP: %s already exists." % target); return 1
        dst = sqlite3.connect(target)
        t = time.time(); src.backup(dst, pages=2000); dst.commit(); dst.close(); src.close()
        counts, integrity = count_all(target)
        live_counts, _ = count_all(live)
        json.dump(counts, open(os.path.join(folder, "counts-before.json"), "w"), indent=1)
        print("backup %.1fs integrity=%s tables=%d rows=%d" % (time.time() - t, integrity, len(counts), sum(counts.values())))
        print("matches live right now:", counts == live_counts)
        return 0 if integrity == "ok" and counts == live_counts else 1
    if cmd == "counts":
        counts, integrity = count_all(argv[2]); json.dump(counts, open(argv[3], "w"), indent=1)
        print("integrity", integrity, "tables", len(counts), "rows", sum(counts.values())); return 0
    if cmd == "compare":
        before = json.load(open(argv[2])); after, integrity = count_all(argv[3])
        lost = {t: (n, after.get(t)) for t, n in before.items() if after.get(t, -1) < n}
        print("integrity", integrity)
        print("new tables:", [t for t in after if t not in before])
        print("tables with fewer rows or missing:", lost or "none")
        print("tables with more rows (live use since backup):", {t: (before[t], after[t]) for t in before if after.get(t, 0) > before[t]} or "none")
        return 0 if integrity == "ok" and not lost else 1
    if cmd == "audio":
        db, data = argv[2], argv[3]
        c = sqlite3.connect("file:%s?mode=ro" % db.replace("\\", "/"), uri=True)
        pat = re.compile(r"/api/exams/assets/([A-Za-z0-9_\-]+\.(?:mp3|wav|ogg|m4a|webm))")
        refs = set()
        for (t,) in c.execute("select name from sqlite_master where type='table' and name not like 'sqlite_%'").fetchall():
            for col in [r[1] for r in c.execute('pragma table_info("%s")' % t) if r[2].upper() in ("TEXT", "")]:
                for (v,) in c.execute('select "%s" from "%s" where "%s" like \'%%/api/exams/assets/%%\'' % (col, t, col)):
                    refs |= set(pat.findall(v or ""))
        have = set()
        for r, _, fs in os.walk(os.path.join(data, "exams")): have |= set(fs)
        missing = sorted(refs - have)
        print("exam audio references: %d, missing files: %s" % (len(refs), missing or "none"))
        for sub in ("audio", "exams", "speaking-notes", "cache"):
            n = sum(len(fs) for _, _, fs in os.walk(os.path.join(data, sub)))
            print("  data/%s: %d files" % (sub, n))
        return 1 if missing else 0
    if cmd == "restore-test":
        backup, before_json, scratch = argv[2:5]
        before = json.load(open(before_json))
        src = sqlite3.connect("file:%s?mode=ro" % backup.replace("\\", "/"), uri=True)
        dst = sqlite3.connect(scratch); src.backup(dst); dst.commit(); dst.close(); src.close()
        after, integrity = count_all(scratch)
        same = after == before and digest(backup, before) == digest(scratch, before)
        print("integrity", integrity, "| counts and rows identical to backup:", same)
        return 0 if same and integrity == "ok" else 1
    print(__doc__); return 2

if __name__ == "__main__":
    sys.exit(main(sys.argv))
