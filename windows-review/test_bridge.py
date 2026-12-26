"""Offline regression tests. No CLI, repository writes or model calls."""
import base64
import json
import copy
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch
import bridge as b


def sample():
    repo = {"full_name": b.REPO}
    return dict(number=8, node_id="PR_test", state="open", draft=False, title="Update", body="", labels=[],
                user={"login":b.OWNER}, mergeable=True, mergeable_state="clean",
                head=dict(ref="codex/site", repo=repo, sha="a"*40),
                base=dict(ref="main", repo=repo, sha="b"*40))


class Flow(unittest.TestCase):
    def setUp(self):
        self.p = sample()
        self.command = {"id":"1"*32, "mode":"start", "received":True}
        self.receipts = []
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.writes = []
        self.votes = []
        self.people = []
        self.tests = []
        self.status = "success"
        self.edit = True
        self.ctx = dict(head="a"*40, base="b"*40, paths=["README.md"], files={"README.md":"a"})
        methods = patch.multiple(b, ROOT=Path(self.temp.name), fetch=lambda *_: None,
                                 github=self.github, context=lambda p:copy.deepcopy(self.ctx),
                                 git=lambda *args:b"b"*40, ask=self.ai,
                                 smoke=lambda *args:self.tests.append(args))
        methods.start()
        self.addCleanup(methods.stop)

    def github(self, path, method="GET", body=None):
        if path == b.CONTROL_PATH + "?ref=" + b.CONTROL_BRANCH:
            return {"type":"file", "encoding":"base64", "sha":"d"*40,
                    "content":base64.b64encode(json.dumps(self.command).encode()).decode()}
        if path == b.CONTROL_PATH and method == "PUT":
            self.assertEqual(body["branch"], "review-control")
            self.assertEqual(body["sha"], "d"*40)
            self.assertEqual(body["author"], b.IDENTITY)
            self.assertEqual(body["committer"], b.IDENTITY)
            self.command = json.loads(base64.b64decode(body["content"]))
            self.receipts.append(self.command.copy())
            return {}
        if method != "GET":
            self.writes.append((path, body))
            if path == "graphql":
                return {"data":{"mergePullRequest":{"pullRequest":{"merged":True,"mergeCommit":{"oid":"c"*40}}}}}
            return {"sha":"c"*40}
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
            return dict(sha="a"*40,reason="private",edits=[dict(path="README.md",old="a",new="b")] if self.edit else [])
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
        self.assertEqual(self.writes[-1][0],"graphql")
        args = self.writes[-1][1]["variables"]["input"]
        self.assertEqual(args["expectedHeadOid"], "a"*40)
        self.assertEqual(args["pullRequestId"],"PR_test")
        self.assertEqual(args["mergeMethod"],"SQUASH")
        self.assertEqual(args["authorEmail"],"332906570+Yoshi2026s@users.noreply.github.com")
        self.assertEqual(args["commitBody"],"")

    def test_merge_saved_for_restart(self):
        self.votes=["approve"]
        self.go()
        state=json.loads(next(b.ROOT.glob("pr-8-*.json")).read_text(encoding="utf-8"))
        self.assertEqual((state["done"],state["merge_sha"]),("merged","c"*40))
        self.assertEqual(json.loads((b.ROOT/"pages-8.json").read_text()),{"sha":"c"*40})
        before=copy.deepcopy(self.writes)
        self.go()
        self.assertEqual(self.writes,before)

    def test_pending_preview_does_not_block_next_pr_or_pages(self):
        other=dict(self.p,number=9)
        def listing(path,*args):
            if path.startswith("pulls?"):
                return [self.p,other]
            if path=="pulls/9":
                return other
            return self.github(path,*args)
        self.votes=["approve"]
        with patch.object(b,"github",side_effect=listing),patch.object(b,"git",side_effect=[b"0"*40,b"b"*40]),patch.object(b,"check_pages") as pages:
            b.scan()
        pages.assert_called_once_with()
        self.assertFalse(list(b.ROOT.glob("pr-8-*.json")))
        self.assertEqual([w[0] for w in self.writes],["issues/9/comments","graphql"])

    def test_fix_then_second_review(self):
        self.votes = ["fix","edit","approve"]
        self.go()
        self.assertEqual(self.writes[-1][1], {"sha":"c"*40, "force":False})
        self.p["head"]["sha"] = self.ctx["head"] = "c"*40
        self.go()
        self.assertEqual(self.people,["claude","codex","claude"])
        self.assertEqual(self.writes[-1][1]["variables"]["input"]["expectedHeadOid"],"c"*40)
        self.assertEqual(self.writes[-1][0],"graphql")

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
        self.assertEqual(self.writes[-1][0],"graphql")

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


    def test_commit_identity(self):
        b.commit(self.p, {"README.md":"test"})
        path, body = self.writes[-2]
        self.assertEqual(path,"git/commits")
        self.assertEqual(body["author"],b.IDENTITY)
        self.assertEqual(body["committer"],b.IDENTITY)
        self.assertEqual(body["parents"],["a"*40])

    def test_update_branch_requires_current_preview(self):
        self.p["merge_commit_sha"]="f"*40
        test=dict(sha="f"*40,tree={"sha":"e"*40},parents=[{"sha":"b"*40},{"sha":"a"*40}])
        def preview(path,*args):
            if path=="git/commits/"+"f"*40:
                return test
            return self.github(path,*args)
        with patch.object(b,"github",side_effect=preview):
            for pos in [0,1]:
                with patch.dict(test["parents"][pos],sha="0"*40):
                    self.assertIsNone(b.update_branch(self.p))
            self.assertFalse(self.writes)
            b.update_branch(self.p)
        path, body = self.writes[0]
        self.assertEqual(path,"git/commits")
        self.assertEqual(body["tree"],"e"*40)
        self.assertEqual(body["parents"],["a"*40,"b"*40])
        self.assertEqual(body["author"],b.IDENTITY)
        self.assertEqual(body["committer"],b.IDENTITY)
        self.assertEqual(self.writes[1],("git/refs/heads/codex/site",{"sha":"c"*40,"force":False}))

    def test_no_fallback_on_graphql_error(self):
        def reject(path,*args):
            if path=="graphql":
                return {"errors":[{"message":"rejected"}]}
            return self.github(path,*args)
        with patch.object(b,"github",side_effect=reject), self.assertRaises(b.Stop):
            b.squash(self.p)
        self.assertFalse(self.writes)

    def test_ack_once_and_restart(self):
        self.command.update(mode="stop",received=False)
        for _ in range(2):
            with self.assertRaises(b.Paused):
                b.scan()
        self.assertEqual(self.receipts,[{"mode":"stop","received":True,"id":"1"*32}])
        self.assertFalse(self.writes or self.people)
        self.command.update(mode="start",received=False,id="2"*32)
        self.assertEqual(b.control(), "2"*32)
        self.assertEqual(len(self.receipts), 2)

    def test_without_public_receipt(self):
        self.command.update(received=None)
        self.assertEqual(b.control(), "1"*32)
        self.assertFalse(self.receipts)

    def test_fail_closed(self):
        for key, invalid in (("mode","anything"),("received",1),("id","bad"),("extra","field")):
            with patch.dict(self.command, {key:invalid}), self.assertRaises(b.Paused):
                b.squash(self.p)
        with patch.object(b,"github",side_effect=ConnectionError), self.assertRaises(b.Paused):
            b.scan()
        self.assertFalse(self.people or self.writes)

    def test_ack_race(self):
        self.command.update(received=False)
        def race(path, method="GET", body=None):
            if method == "PUT":
                raise b.Stop("409 conflict")
            return self.github(path)
        with patch.object(b,"github",side_effect=race), self.assertRaises(b.Paused):
            b.control()
        self.assertFalse(self.writes)

    def test_local_stop_overrides_start(self):
        for flag in ("PAUSE","STOP"):
            with self.subTest(flag=flag):
                f = b.ROOT / flag
                f.touch()
                with self.assertRaises(b.Paused):
                    b.control()
                f.unlink()

    def test_pause_after_review_no_duplicate_model_call(self):
        self.votes = ["approve"]
        def pause(who, prompt):
            self.command["mode"] = "stop"
            return self.ai(who, prompt)
        with patch.object(b, "ask", side_effect=pause), self.assertRaises(b.Paused):
            self.go()
        self.assertFalse(self.writes)
        self.command["mode"] = "start"
        self.go()
        self.assertEqual(self.people, ["claude"])
        self.assertEqual(self.writes[-1][0],"graphql")

    def test_pause_before_merge(self):
        self.votes = ["approve"]
        def pause(*args):
            self.command["mode"] = "stop"
        with patch.object(b, "smoke", side_effect=pause), self.assertRaises(b.Paused):
            self.go()
        self.assertEqual([w[0] for w in self.writes],["issues/8/comments"])
        self.command["mode"] = "start"
        self.go()
        self.assertEqual([w[0] for w in self.writes],["issues/8/comments","graphql"])

    def test_pause_during_fix_keeps_reply(self):
        self.votes = ["fix","edit"]
        def pause(who, prompt):
            if who == "codex":
                self.command["mode"] = "stop"
            return self.ai(who, prompt)
        with patch.object(b,"ask",side_effect=pause), self.assertRaises(b.Paused):
            self.go()
        self.assertEqual(len(self.writes),1)
        self.command["mode"] = "start"
        self.go()
        self.assertEqual(self.people, ["claude","codex"])
        self.assertEqual(self.writes[-1][0],"git/refs/heads/codex/site")


class CurrentCatalog(unittest.TestCase):
    def setUp(self):
        self.tools = [{"id": name, "public": name in b.GAMES, "url": b.SITE + "run/" + name + "/"}
                      for name in ("wars", "quest", "railway", "town")]

    def test_current_game_routes(self):
        self.assertEqual(b.game_catalog(self.tools), ("railway", "wars"))

    def test_removed_root_cannot_be_automerged(self):
        for path in ("index.html", "style.css", "app.js", "launch.js"):
            self.assertFalse(b.automated({"paths": [path]}))

    def test_duplicate_or_missing_game(self):
        for items in (self.tools[:-1], self.tools + self.tools[:1]):
            with self.assertRaises(b.Stop):
                b.game_catalog(items)

    def test_malformed_visibility(self):
        self.tools[0]["public"] = "false"
        with self.assertRaises(b.Stop):
            b.game_catalog(self.tools)

    def test_delayed_head(self):
        with patch.object(b, "CACHE", Path.cwd()), patch.object(b.time, "sleep"), patch.object(
                b, "git", side_effect=[None, None, b.Stop("not yet"), None, None, None]) as mock:
            b.fetch(6, "b"*40, "a"*40)
            self.assertEqual(mock.call_args.args[-1], "a"*40 + "^{commit}")
            self.assertEqual(mock.call_count, 6)

    def test_missing_head_pauses(self):
        with patch.object(b, "CACHE", Path.cwd()), patch.object(b.time, "sleep"), patch.object(
                b, "git", side_effect=[None, None, b.Stop("missing")]*3):
            with self.assertRaises(b.Paused):
                b.fetch(6, "b"*40, "a"*40)

    def test_wrong_launcher(self):
        self.tools[0]["url"] = b.SITE + "run/railway/"
        with self.assertRaises(b.Stop):
            b.game_catalog(self.tools)


if __name__ == "__main__":
    unittest.main()
