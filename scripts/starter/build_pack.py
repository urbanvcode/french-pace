# SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"""Builds the offline starter pack (starter/pack.json and starter/audio/) from a COPY of a study
database and its data folder. The pack holds finished, checked content in a fresh state: no
answers, scores, feedback or personal text. The app installs it with src/lib/server/starter-pack.ts.

usage: python scripts/starter/build_pack.py --db <copy.db> --data <copy data folder> [--out starter]
The live learner database (prisma/dev.db or FRENCHPREP_DATA_DIR) is refused.
"""
import argparse, json, os, re, shutil, sqlite3, sys, uuid
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
PICKS = json.loads((Path(__file__).parent / "picks.json").read_text(encoding="utf-8"))
SCHEDULE_ID = "starter-pack"
PERSONAL = re.compile(PICKS.get("personalPattern", r"(?!x)x"), re.I)
LEVEL_ORDER = {"A1": 0, "A2": 1, "B1": 2, "B2": 3, "C1": 4, "C2": 5}
SKILL_ORDER = ["listening", "reading", "writing", "speaking", "grammar", "vocabulary"]


def rows(c, table, where, args=()):
    cols = c.execute(f'pragma table_info("{table}")').fetchall()
    types = {col[1]: col[2] for col in cols}
    out = []
    for r in c.execute(f'select * from "{table}" where {where}', args).fetchall():
        item = {}
        for (name, value) in zip(types, r):
            kind = types[name]
            if kind == "BOOLEAN":
                value = bool(value)
            elif kind == "DATETIME" and value is not None:
                value = None  # every date is set again at install
            item[name] = value
        out.append(item)
    return out


def one(c, table, where, args=()):
    found = rows(c, table, where, args)
    if len(found) != 1:
        sys.exit(f"{table} {args}: expected one row, found {len(found)}")
    return found[0]


def clean(row, table):
    """Dates are set at install; personal text is never shipped."""
    for key in [k for k, v in row.items() if v is None]:
        del row[key]
    text = json.dumps(row, ensure_ascii=False)
    if PERSONAL.search(text):
        sys.exit(f"{table} {row.get('id')}: personal text found, choose another")
    return row


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--db", required=True)
    ap.add_argument("--data", required=True)
    ap.add_argument("--out", default=str(ROOT / "starter"))
    a = ap.parse_args()
    db = Path(a.db).resolve()
    live = [ROOT / "prisma" / "dev.db"]
    if os.environ.get("FRENCHPREP_DATA_DIR"):
        live.append(Path(os.environ["FRENCHPREP_DATA_DIR"]).resolve())
    if any(db == p.resolve() or p.resolve() in db.parents for p in live if p.exists()):
        sys.exit("Refused: build from a copy, never the live learner database.")
    c = sqlite3.connect(f"file:{db.as_posix()}?mode=ro", uri=True)
    out = Path(a.out)
    audio_out = out / "audio"
    if audio_out.exists():
        shutil.rmtree(audio_out)
    tables = {k: [] for k in ["ScheduledActivityAttempt", "PracticeSession", "WritingPrompt",
                              "GrammarLabLesson", "GrammarLabRevision", "Lesson", "DailyConversation"]}
    activities, files = [], []

    for level, by_skill in PICKS["activities"].items():
        for skill, attempt_id in by_skill.items():
            att = one(c, "ScheduledActivityAttempt", "id = ?", (attempt_id,))
            if not att["generatedJson"]:
                sys.exit(f"{attempt_id}: not prepared yet")
            activity = json.loads(att["activityJson"])
            premium = attempt_id in PICKS.get("premiumVoice", [])
            activity.update({"checked": False, "demo": True, "premiumVoice": premium})
            for key in ["checkedAt"]:
                activity.pop(key, None)
            activities.append(activity)
            att.update({
                "scheduleId": SCHEDULE_ID,
                # « prep- »: prepared content, opened directly but not shown as started until answered.
                "requestId": "prep-" + str(uuid.uuid5(uuid.NAMESPACE_URL, f"frenchpace-starter:{attempt_id}")),
                "activityJson": json.dumps(activity, ensure_ascii=False),
                "responseJson": "{}", "feedbackJson": "", "revision": 0, "status": "in_progress",
                "helpUsed": False, "submissionId": None, "error": None,
                "leaseToken": None, "leaseUntil": None, "completedAt": None,
            })
            if att.get("practiceSessionId"):
                s = one(c, "PracticeSession", "id = ?", (att["practiceSessionId"],))
                s.update({"status": "in_progress", "score": 0, "metaJson": None,
                          "durationSeconds": None, "completedAt": None})
                tables["PracticeSession"].append(clean(s, "PracticeSession"))
            if att.get("writingPromptId"):
                tables["WritingPrompt"].append(clean(one(c, "WritingPrompt", "id = ?", (att["writingPromptId"],)), "WritingPrompt"))
            tables["ScheduledActivityAttempt"].append(clean(att, "ScheduledActivityAttempt"))

    for lesson_id in PICKS.get("grammarLessons", []):
        lesson = one(c, "GrammarLabLesson", "id = ?", (lesson_id,))
        rev = one(c, "GrammarLabRevision", "id = ?", (lesson["activeRevisionId"],))
        tables["GrammarLabLesson"].append(clean(lesson, "GrammarLabLesson"))
        tables["GrammarLabRevision"].append(clean(rev, "GrammarLabRevision"))

    for lesson_id in PICKS.get("readingExams", []):
        lesson = one(c, "Lesson", "id = ?", (lesson_id,))
        lesson["tagsJson"] = json.dumps(["Démo"] + [t for t in json.loads(lesson["tagsJson"]) if t != "Démo"], ensure_ascii=False)
        tables["Lesson"].append(clean(lesson, "Lesson"))
        sets = rows(c, "PracticeSession", "reference = ? and kind = 'reading_exam_set'", (lesson_id,))
        if len(sets) != 1:
            sys.exit(f"{lesson_id}: expected one reading exam set")
        tables["PracticeSession"].append(clean(sets[0], "PracticeSession"))

    for conv_id in PICKS.get("dailyConversations", []):
        conv = one(c, "DailyConversation", "id = ?", (conv_id,))
        conv["dailyKey"] = None
        tables["DailyConversation"].append(clean(conv, "DailyConversation"))

    # Premium audio: each listed attempt's saved versions, and the recordings they point to.
    data = Path(a.data)
    for attempt_id in PICKS.get("premiumVoice", []):
        found = [p for p in (data / "audio" / "listening" / "versions").glob("*/*.json")
                 if json.loads(p.read_text(encoding="utf-8")).get("owner", {}).get("id") == attempt_id
                 or json.loads(p.read_text(encoding="utf-8")).get("attemptId") == attempt_id]
        ready = [p for p in found if json.loads(p.read_text(encoding="utf-8")).get("status") == "ready"]
        if not ready:
            sys.exit(f"{attempt_id}: no ready premium version")
        for version in ready:
            folder = version.parent
            for f in folder.rglob("*"):
                if f.is_file():
                    files.append(f.relative_to(data).as_posix())
            body = version.read_text(encoding="utf-8")
            for audio_id in set(re.findall(r'"id":\s*"([0-9a-f]{64})"', body)):
                for ext in (".wav", ".json", ".mp3"):
                    f = data / "audio" / "listening" / f"{audio_id}{ext}"
                    if f.exists():
                        files.append(f.relative_to(data).as_posix())
    for rel in sorted(set(files)):
        target = audio_out / rel
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(data / rel, target)

    activities.sort(key=lambda x: (LEVEL_ORDER.get(x.get("cefrLevel") or "B1", 9), SKILL_ORDER.index(x["skill"]) if x["skill"] in SKILL_ORDER else 9))
    pack = {
        "format": "frenchpace-starter-v1",
        "schedule": {"id": SCHEDULE_ID, "title": "Pack de démo", "minutes": sum(x.get("minutes", 0) for x in activities)},
        "activities": activities,
        "tables": tables,
        "files": sorted(set(files)),
        "sampleLesson": PICKS.get("sampleLesson", True),
    }
    out.mkdir(parents=True, exist_ok=True)
    # The screens mark the extras « Démo » by id: they keep their own ids, which the app relies on.
    ids = {
        "grammarLessons": [r["id"] for r in tables["GrammarLabLesson"]],
        "lessons": [r["id"] for r in tables["Lesson"]] + (["sample-city"] if pack["sampleLesson"] else []),
        "dailyConversations": [r["id"] for r in tables["DailyConversation"]],
    }
    (ROOT / "src" / "lib" / "starter-pack-ids.json").write_text(json.dumps(ids, indent=2) + "\n", encoding="utf-8")
    (out / "pack.json").write_text(json.dumps(pack, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    size = sum((audio_out / f).stat().st_size for f in set(files)) if files else 0
    print(f"starter/pack.json: {len(activities)} activities, " + ", ".join(f"{k} {len(v)}" for k, v in tables.items()) + f"; {len(set(files))} audio files, {size/1e6:.1f} MB")


if __name__ == "__main__":
    main()
