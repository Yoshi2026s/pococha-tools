"""Offline regression tests. No CLI, repository writes or model calls."""
import copy
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch
import bridge as b


def sample():
    repo = {"full_name": b.REPO}
    return dict(number=8, state="open", draft=False, title="Update", body="", labels=[],
                user={"login":b.OWNER}, mergeable=True, mergeable_state="clean",
                head=dict(ref="codex/site", repo=repo, sha="a"*40),
                base=dict(ref="main", repo=repo, sha="b"*40))


class Flow(unittest.TestCase):
    def setUp(self):
        self.p = sample()
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.writes = []
        self.votes = []
        self.people = []
        self.tests = []
        self.status = "success"
        self.edit = True
        self.ctx = dict(head="a"*40, base="b"*40, paths=["app.js"], files={"app.js":"a"})
        methods = patch.multiple(b, ROOT=Path(self.temp.name), fetch=lambda *_: None,
                                 api=self.github, context=lambda p:copy.deepcopy(self.ctx),
                                 git=lambda *args:b"b"*40, ask=self.ai,
                                 smoke=lambda *args:self.tests.append(args))
        methods.start()
        self.addCleanup(methods.stop)

    def github(self, path, method="GET", body=None):
        if method != "GET":
            self.writes.append((path, body))
            return {"merged":True,"sha":"c"*40}
        if path.endswith("/status"):
            return {"total_count":1, "state":self.status}
        if "check-runs" in path:
            return {"total_count":0,"check_runs":[]}
        if path.startswith("git/commits/"):
            return {"tree":{"sha":"t"}}
        return self.p

    def ai(self, who, prompt):
        self.people.append(who)
        if self.votes[0] == "edit":
            self.votes.pop(0)
            return dict(sha="a"*40,reason="private",edits=[dict(path="app.js",old="a",new="b")] if self.edit else [])
        return dict(sha=self.ctx["head"], reason="private", verdict=self.votes.pop(0))

    def go(self):
        b.process(copy.deepcopy(self.p))

    def test_both_directions_and_no_duplicate(self):
        self.p["head"]["ref"] = "claude/tasks"
        self.votes = ["approve"]
        self.go()
        self.go()
        self.assertEqual(self.people,["codex"])
        self.assertNotIn("private",str(self.writes))
        self.assertEqual(self.writes[-1], ("pulls/8/merge",dict(merge_method="squash",sha="a"*40)))

    def test_fix_then_second_review(self):
        self.votes = ["fix","edit","approve"]
        self.go()
        self.assertEqual(self.writes[-1][1], {"sha":"c"*40, "force":False})
        self.p["head"]["sha"] = self.ctx["head"] = "c"*40
        self.go()
        self.assertEqual(self.people,["claude","codex","claude"])
        self.assertEqual(self.writes[-1][1]["sha"],"c"*40)
        self.assertEqual(self.writes[-1][0],"pulls/8/merge")

    def test_four_permanent_hold(self):
        self.p["number"] = 4
        self.votes = ["approve"]
        self.go()
        self.assertEqual([x[0] for x in self.writes], ["issues/4/comments"])

    def test_hold_changes_and_forks(self):
        for title in ("[hold]", "マージ保留"):
            self.p["title"] = title
            self.assertTrue(b.held(self.p))
        self.p["head"]["repo"] = {"full_name":"other/repo"}
        self.assertFalse(b.eligible(self.p))

    def test_sha_race(self):
        old = copy.deepcopy(self.p)
        self.p["head"]["sha"] = "d"*40
        self.votes = ["approve"]
        b.process(old)
        self.assertFalse(self.writes)

    def test_failed_checks(self):
        self.votes = ["approve"]
        self.status = "failure"
        self.go()
        self.assertEqual(len(self.writes),1)
        self.status = "success"
        self.go()
        self.assertEqual(self.writes[-1][0],"pulls/8/merge")

    def test_two_rounds(self):
        self.votes = ["fix","edit","fix","edit","fix"]
        self.edit = False
        self.go()
        self.assertEqual(self.people,["claude","codex"]*2+["claude"])
        self.assertTrue(all(x[0].endswith("/comments") for x in self.writes))

    def test_no_unsafe_replacement(self):
        with self.assertRaises(b.Stop):
            b.replacements(self.ctx,[dict(path="../other",old="a",new="b")])

    def test_bad_reply(self):
        self.votes=["not JSON"]
        self.go()
        self.assertFalse(self.writes)

    def test_failed_smoke(self):
        self.votes=["approve"]
        with patch.object(b,"smoke",side_effect=b.Stop("UI failure")):
            self.go()
        self.assertEqual(len(self.writes),1)


if __name__ == "__main__":
    unittest.main()
