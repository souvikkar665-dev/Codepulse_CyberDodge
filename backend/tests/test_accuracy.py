import importlib.util
from pathlib import Path

spec = importlib.util.spec_from_file_location("accuracy", Path(__file__).parents[2] / "accuracy.py")
accuracy = importlib.util.module_from_spec(spec)
spec.loader.exec_module(accuracy)


def test_score_splits_correct_missed_wrong():
    result = accuracy.score([["feature", "blog"], ["budget", "500"]], [("feature", "blog"), ("feature", "login")])
    assert [len(r) for r in result] == [1, 1, 1]
