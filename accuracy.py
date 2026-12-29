"""Score the Python rule engine against labelled samples. Matches field and quote, not status."""
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT / "backend"))
from app import analysis  # noqa: E402


def score(expected, found):
    left, correct = list(found), []
    missed = []
    for field, quote in expected:
        hit = next((f for f in left if f[0] == field and (quote.lower() in f[1].lower() or f[1].lower() in quote.lower())), None)
        if hit:
            left.remove(hit)
            correct.append(hit)
        else:
            missed.append((field, quote))
    return correct, missed, left


def main():
    totals = [0, 0, 0]
    samples = json.loads((ROOT / "accuracy_samples.json").read_text(encoding="utf-8"))
    for n, sample in enumerate(samples, 1):
        items = analysis.analyse(sample["text"], None, "").model_dump()["items"]
        found = [(i["field"], i["evidence"]["text"]) for i in items if i["status"] != "missing" and i["evidence"]]
        result = score(sample["expected"], found)
        totals = [t + len(r) for t, r in zip(totals, result)]
        print(f"Sample {n} ({'reviewed' if sample['reviewed'] else 'UNREVIEWED'}): {len(result[0])} correct")
        for tag, rows in (("missed", result[1]), ("wrong", result[2])):
            for field, quote in rows:
                print(f"  {tag}: {field}: {quote}")
    print("Total: {} correct, {} missed, {} wrong".format(*totals))
    if not all(s["reviewed"] for s in samples):
        print("Labels are unreviewed drafts. Do not quote these counts as final accuracy.")


if __name__ == "__main__":
    main()
