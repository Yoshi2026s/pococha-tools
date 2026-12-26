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


class BrowserDiagnostics(unittest.TestCase):
    def test_actual_launch_boundary_and_redaction(self):
        from playwright._impl._errors import TargetClosedError
        with patch.object(b, "git", return_value=b'{"tools":[]}'), \
             patch.object(b, "game_catalog", return_value=b.GAMES), \
             patch("playwright.sync_api.sync_playwright") as runtime:
            runtime.return_value.__enter__.return_value.chromium.launch.side_effect = TargetClosedError("private")
            try:
                b.smoke("a"*40)
            except TargetClosedError as exc:
                retry, detail = b.ui_error(exc)
            else:
                self.fail("closure not propagated")
        self.assertTrue(retry)
        self.assertEqual(detail, "TargetClosedError stage=launch width=0")

    def test_page_crash_callback(self):
        from playwright.sync_api import Error
        with patch.object(b, "git", return_value=b'{"tools":[]}'), \
             patch.object(b, "game_catalog", return_value=b.GAMES), \
             patch("playwright.sync_api.sync_playwright") as runtime:
            browser = runtime.return_value.__enter__.return_value.chromium.launch.return_value
            page = browser.new_context.return_value.new_page.return_value
            events = {}
            page.on.side_effect = lambda key, fn:events.update({key:fn})
            def crash(url):
                events["crash"]()
                raise Error("private")
            page.goto.side_effect = crash
            try:
                b.smoke("a"*40)
            except Error as exc:
                retry, detail = b.ui_error(exc)
            else:
                self.fail("crash not propagated")
        self.assertTrue(retry)
        self.assertEqual(detail, "Error stage=navigate width=390 page_crash")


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
                                 git=lambda *args:b"b"*40, ask=self.ai, check_login=lambda cwd:None,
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


    def record(self):
        return json.loads(next(b.ROOT.glob("pr-8-*.json")).read_text(encoding="utf-8"))

    def test_first_probe_timeout_only_rechecks_login(self):
        self.votes = ["approve"]
        with patch.object(b, "check_login", side_effect=b.subprocess.TimeoutExpired("status", 30)):
            self.go()
            self.go()
        self.assertFalse(list(b.ROOT.glob("pr-8-*.json")))
        self.assertFalse(self.people or self.writes)
        self.go()
        self.go()
        self.assertEqual(self.people, ["claude"])
        self.assertEqual(self.record()["done"], "merged")

    def test_probe_timeout_during_wait_or_dispatch_preserves_state(self):
        with patch.object(b, "check_login", side_effect=b.LoginRequired("expired")):
            self.go()
        before = self.record()
        timeout = b.subprocess.TimeoutExpired("status", 30)
        for replies in ([timeout], [None,timeout]):
            with patch.object(b, "check_login", side_effect=replies):
                self.go()
            self.assertEqual(before, self.record())
            self.assertFalse(self.people or self.writes)
        self.votes = ["approve"]
        self.go()
        self.go()
        self.assertEqual(self.people, ["claude"])
        self.assertEqual(len(self.writes), 2)

    def test_probe_timeout_before_reply_keeps_posted_vote(self):
        self.p["head"]["ref"] = "claude/ui"
        self.votes = ["fix","edit"]
        with patch.object(b, "check_login", side_effect=b.subprocess.TimeoutExpired("status", 30)):
            self.go()
        self.assertTrue(self.record()["posted"])
        self.assertNotIn("done", self.record())
        self.go()
        self.go()
        self.assertEqual(self.people, ["codex","claude"])
        self.assertEqual(sum(p.endswith("/comments") for p,_ in self.writes), 1)

    def test_inference_timeout_is_never_retried(self):
        with patch.object(b, "ask", side_effect=b.subprocess.TimeoutExpired("private",900)) as ask:
            self.go()
            self.go()
            self.assertEqual(ask.call_count, 1)
        self.assertEqual(self.record()["done"], "stopped")
        self.assertNotIn("private", str(self.record()))
        self.assertFalse(self.writes)

    def test_auth_wait_restart_then_single_review_and_post(self):
        self.votes = ["approve"]
        with patch.object(b, "check_login", side_effect=b.LoginRequired("expired")):
            self.go()
            old = self.record()
            self.go()
            self.assertEqual(self.record(), old)
            self.assertEqual(old["auth_wait"]["phase"], "review")
            self.assertNotIn("done", old)
            self.assertFalse(self.people or self.writes)
        self.go()
        self.go()
        self.assertEqual(self.people, ["claude"])
        self.assertEqual([p for p,_ in self.writes], ["issues/8/comments", "graphql"])
        self.assertNotIn("auth_wait", self.record())
        self.assertEqual(self.record()["done"], "merged")

    def test_auth_wait_does_not_repeat_previous_review_or_charge_round(self):
        self.p["head"]["ref"] = "claude/ui"
        self.votes = ["fix","edit"]
        with patch.object(b, "check_login", side_effect=b.LoginRequired("expired")):
            self.go()
            self.go()
            self.assertEqual(self.record()["auth_wait"]["phase"], "reply")
            self.assertTrue(self.record()["posted"])
            self.assertFalse((b.ROOT/"rounds-8.json").exists())
        self.go()
        self.go()
        self.assertEqual(self.people, ["codex","claude"])
        self.assertEqual(sum(p.endswith("/comments") for p,_ in self.writes), 1)
        self.assertEqual((b.ROOT/"rounds-8.json").read_text(), "1")
        self.assertEqual(self.record()["exchange"][0]["review"]["verdict"], "fix")

    def test_401_after_preflight_has_only_one_retry(self):
        with patch.object(b, "ask", side_effect=b.LoginRequired("HTTP 401")) as call:
            self.go()
            self.go()
            self.go()
            self.assertEqual(call.call_count, 2)
        self.assertFalse(self.writes)
        self.assertEqual(self.record()["done"], "stopped")

    def test_401_with_same_known_expiry_waits_for_renewal(self):
        self.votes = ["approve"]
        with patch.object(b, "check_login",return_value=1234):
            with patch.object(b, "ask",side_effect=b.LoginRequired("HTTP 401")):
                self.go()
            self.go()
            self.assertFalse(self.people or self.writes)
        with patch.object(b, "check_login",return_value=1235):
            self.go()
            self.go()
        self.assertEqual(self.people,["claude"])
        self.assertNotIn("rejected_expiry",self.record())

    def test_auth_wait_respects_hold_stop_and_changed_revision(self):
        with patch.object(b, "check_login", side_effect=b.LoginRequired("expired")):
            self.go()
        self.p["labels"] = [{"name":"hold"}]
        self.go()
        self.p["labels"] = []
        self.command["mode"] = "stop"
        with self.assertRaises(b.Paused):
            self.go()
        self.command["mode"] = "start"
        old = copy.deepcopy(self.p)
        self.p["head"]["sha"] = "c"*40
        b.process(old)
        self.assertEqual(self.record()["done"], "stopped")
        self.assertFalse(self.people or self.writes)

    def test_do_not_resume_legacy_stop_or_ambiguous_work(self):
        path = b.ROOT / ("pr-8-"+"b"*40+"-"+"a"*40+".json")
        for item in ({"done":"stopped","error":"claude 終了コード 1 "},
                     {"claude_inflight":"review"}, {"posting":True}):
            b.save(path,item)
            self.go()
            self.assertEqual(self.record()["done"], "stopped")
            if item.get("done"):
                self.assertEqual(self.record(), item)
        self.assertFalse(self.people or self.writes)

    def test_crash_during_recovered_review_is_not_replayed(self):
        with patch.object(b, "check_login", side_effect=b.LoginRequired("expired")):
            self.go()
        with patch.object(b, "ask", side_effect=SystemExit), self.assertRaises(SystemExit):
            self.go()
        self.assertEqual(self.record()["claude_inflight"], "review")
        self.go()
        self.assertFalse(self.people or self.writes)

    def test_crash_after_comment_does_not_post_twice(self):
        self.votes=["approve"]
        def crash(*args):
            self.writes.append(args)
            raise SystemExit
        with patch.object(b, "notify", side_effect=crash), self.assertRaises(SystemExit):
            self.go()
        self.go()
        self.assertEqual(len(self.writes),1)
        self.assertEqual(self.people,["claude"])
        self.assertEqual(self.record()["done"],"stopped")

    def test_quota_is_terminal(self):
        with patch.object(b, "ask", side_effect=b.Stop("HTTP 429")) as call:
            self.go()
            self.go()
            self.assertEqual(call.call_count,1)
        self.assertNotIn("auth_wait",self.record())
        self.assertFalse(self.writes)

    def test_two_closures_one_vote_one_post_one_merge(self):
        from playwright._impl._errors import TargetClosedError
        self.votes = ["approve"]
        with patch.object(b.time, "sleep") as wait, patch.object(
                b, "smoke", side_effect=[TargetClosedError("private"), TargetClosedError(), None]) as ui:
            self.go()
            self.go()
        self.assertEqual([c.args[0] for c in wait.call_args_list], [2, 4])
        self.assertEqual(ui.call_count, 3)
        self.assertEqual(self.people, ["claude"])
        self.assertEqual([x[0] for x in self.writes], ["issues/8/comments", "graphql"])
        self.assertEqual(self.record()["ui"]["attempts"], 3)
        self.assertNotIn("private", (b.ROOT/"activity.log").read_text(encoding="utf8"))

    def test_third_closure_is_terminal_across_scans(self):
        from playwright._impl._errors import TargetClosedError
        self.votes = ["approve"]
        with patch.object(b.time, "sleep"), patch.object(b, "smoke", side_effect=TargetClosedError()) as ui:
            self.go()
            snapshot = self.record()
            self.go()
        self.assertEqual(ui.call_count, 3)
        self.assertEqual(self.record(), snapshot)
        self.assertEqual(snapshot["done"], "stopped")
        self.assertTrue(snapshot["posted"])
        self.assertNotIn("tested", snapshot)
        self.assertEqual(self.people, ["claude"])
        self.assertEqual(len(self.writes), 1)

    def test_closure_keeps_budget_after_pause(self):
        from playwright._impl._errors import TargetClosedError
        self.votes = ["approve"]
        def stop(delay):
            self.command["mode"] = "stop"
        with patch.object(b.time, "sleep", side_effect=stop), patch.object(
                b, "smoke", side_effect=TargetClosedError()) as ui, self.assertRaises(b.Paused):
            self.go()
        self.assertEqual(ui.call_count, 1)
        self.command["mode"] = "start"
        with patch.object(b.time, "sleep"), patch.object(b, "smoke", side_effect=TargetClosedError()) as ui:
            self.go()
        self.assertEqual(ui.call_count, 2)
        self.assertEqual(self.record()["done"], "stopped")
        self.assertEqual(self.people, ["claude"])
        self.assertEqual(len(self.writes), 1)

    def test_revision_change_aborts_ui_retry(self):
        from playwright._impl._errors import TargetClosedError
        self.votes = ["approve"]
        def race(_):
            self.p["head"]["sha"] = "e"*40
        with patch.object(b.time, "sleep", side_effect=race), patch.object(
                b, "smoke", side_effect=TargetClosedError()) as ui:
            self.go()
        self.assertEqual(ui.call_count, 1)
        self.assertEqual(self.record()["done"], "stopped")
        self.assertEqual(len(self.writes), 1)

    def test_timeout_and_text_do_not_trigger_ui_retry(self):
        from playwright.sync_api import TimeoutError, Error
        for exc in (TimeoutError("TargetClosedError"), Error("Page crashed"),
                    b.Stop("TargetClosedError"), OSError("closed")):
            with self.subTest(exc=type(exc)), patch.object(b, "smoke", side_effect=exc) as ui:
                with self.assertRaises(type(exc)):
                    b.verify_ui(b.ROOT/"test.json", {}, p=self.p)
                self.assertEqual(ui.call_count, 1)

    def test_fix_retries_only_ui(self):
        from playwright._impl._errors import TargetClosedError
        self.votes = ["fix","edit"]
        with patch.object(b.time, "sleep"), patch.object(
                b, "smoke", side_effect=[TargetClosedError(), None]) as ui:
            self.go()
            self.go()
        self.assertEqual(ui.call_count, 2)
        self.assertEqual(ui.call_args_list[0], ui.call_args_list[1])
        self.assertEqual(self.people, ["claude", "codex"])
        self.assertEqual([x[0] for x in self.writes],
                         ["issues/8/comments","git/trees","git/commits","git/refs/heads/codex/site"])

    def test_merge_interrupted_after_send_is_never_replayed(self):
        self.votes = ["approve"]
        with patch.object(b, "squash", side_effect=SystemExit) as merge:
            with self.assertRaises(SystemExit):
                self.go()
            self.go()
        self.assertEqual(merge.call_count, 1)
        self.assertEqual(self.record()["done"], "stopped")
        self.assertEqual(self.people, ["claude"])
        self.assertEqual(len(self.writes), 1)

    def test_interruption_during_ui_is_not_automatic_success(self):
        self.votes = ["approve"]
        with patch.object(b, "smoke", side_effect=SystemExit) as ui:
            with self.assertRaises(SystemExit):
                self.go()
            self.go()
        self.assertEqual(ui.call_count, 1)
        self.assertEqual(self.record()["done"], "stopped")
        self.assertEqual(len(self.writes), 1)

    def test_pages_bound_survives_multiple_scans(self):
        from playwright._impl._errors import TargetClosedError
        pending = b.ROOT/"pages-8.json"
        b.save(pending, {"sha":"c"*40})
        with patch.object(b, "api", return_value={"status":"built","commit":"c"*40}), \
             patch.object(b.time, "sleep"), patch.object(b, "smoke", side_effect=TargetClosedError()) as ui:
            for _ in range(4):
                b.check_pages()
        self.assertEqual(ui.call_count, 3)
        self.assertEqual(json.loads(pending.read_text())["ui_stop"], "TargetClosedError")
        self.assertFalse(pending.with_suffix(".checked").exists())
        self.assertFalse(self.people or self.writes)

    def test_pages_retry_only_on_same_deployment(self):
        from playwright._impl._errors import TargetClosedError
        pending = b.ROOT/"pages-8.json"
        b.save(pending, {"sha":"c"*40})
        with patch.object(b, "api", side_effect=[{"status":"built","commit":s*40} for s in "cd"]), \
             patch.object(b.time, "sleep"), patch.object(b, "smoke", side_effect=TargetClosedError()) as ui:
            b.check_pages()
        self.assertEqual(ui.call_count, 1)
        self.assertTrue(pending.exists())
        self.assertFalse(self.people or self.writes)


class ModelOutput(unittest.TestCase):
    def setUp(self):
        self.obj = dict(sha="a"*40,reason="確認",verdict="approve")
        self.raw = json.dumps(self.obj)

    def test_plain_bom_or_single_fenced_object(self):
        for text in (self.raw, "\ufeff "+self.raw, "```json\n"+self.raw+"\n```",
                     "```JSON\r\n"+self.raw+"\r\n```", "```\n"+self.raw+"\n```"):
            self.assertEqual(b.parse_answer("claude",text), self.obj)

    def test_reject_prose_or_ambiguous_verdict(self):
        for text in (None, "", "private "+self.raw, self.raw+" private", "[]",
                     self.raw+self.raw, '{"verdict":"fix","verdict":"approve"}',
                     "```json\n"+self.raw+"\n```\n```json\n"+self.raw+"\n```"):
            with self.assertRaises(b.Stop) as error:
                b.parse_answer("claude",text)
            self.assertNotIn("private",str(error.exception))

    def test_cli_envelope_and_result_diagnosed_separately(self):
        for payload,label in [(b"","標準出力が空"),(b"private","標準出力の JSON"),
                              (b'{"is_error":false,"result":""}',"回答本文が空"),
                              (b'{"is_error":false,"result":"private"}',"回答本文の JSON")]:
            with patch.object(b,"run",return_value=payload),self.assertRaises(b.Stop) as error:
                b.ask("claude","sample")
            self.assertIn(label,str(error.exception))
            self.assertNotIn("private",str(error.exception))

    def test_fence_does_not_bypass_sha_or_schema(self):
        for change in ({"sha":"b"*40}, {"verdict":"ok"}, {"also":"fix"}, {"reason":""}):
            text = "```json\n"+json.dumps(dict(self.obj,**change))+"\n```"
            payload = json.dumps(dict(is_error=False,result=text)).encode()
            with patch.object(b,"run",return_value=payload), patch.object(b,"control"), self.assertRaises(b.Stop):
                b.answer("claude",{"head":"a"*40})

    def test_github_bad_json_is_distinguishable(self):
        with patch.object(b,"run",return_value=b"private"), self.assertRaises(b.Stop) as error:
            b.github("pulls/51")
        self.assertIn("GitHub", str(error.exception))
        self.assertNotIn("private",str(error.exception))


class Authentication(unittest.TestCase):
    def setUp(self):
        self.logged = dict(loggedIn=True, authMethod="claude.ai", subscriptionType="max")
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        commands = patch.object(b.shutil,"which",return_value="mock-claude")
        commands.start()
        self.addCleanup(commands.stop)
        runner = patch.object(b.subprocess,"run")
        self.run = runner.start()
        self.addCleanup(runner.stop)

    def output(self, data, code=0, stderr=b""):
        raw = data if isinstance(data,bytes) else json.dumps(data).encode()
        self.run.return_value = b.subprocess.CompletedProcess([],code,raw,stderr)

    def test_auth_status_expiry_and_invalid_json(self):
        for expiry in (0.5, 1000000000001, "2000-01-01T00:00:00Z"):
            self.output(dict(self.logged,loginExpiresAt=expiry))
            with self.assertRaises(b.LoginRequired):
                b.check_login(self.temp.name)
        self.output({"loggedIn":False},1)
        with self.assertRaises(b.LoginRequired):
            b.check_login(self.temp.name)
        for data in (b"not json",{},[],dict(self.logged,loginExpiresAt="invalid"),
                     dict(self.logged,authMethod="api_key"),dict(self.logged,subscriptionType="unknown")):
            self.output(data)
            with self.assertRaises(b.Stop):
                b.check_login(self.temp.name)

    def test_max_only_and_no_key_forwarding(self):
        self.output(dict(self.logged,loginExpiresAt=None))
        with patch.dict(b.os.environ, {"ANTHROPIC_API_KEY":"private","ANTHROPIC_AUTH_TOKEN":"private",
                                      "CLAUDE_CODE_USE_VERTEX":"1","CLAUDE_CODE_OAUTH_TOKEN":"private"}):
            b.check_login(self.temp.name)
        env=self.run.call_args.kwargs["env"]
        self.assertEqual(env["CLAUDE_CODE_DISABLE_FAST_MODE"],"1")
        self.assertNotIn("ANTHROPIC_API_KEY",env)
        self.assertNotIn("ANTHROPIC_AUTH_TOKEN",env)
        self.assertNotIn("CLAUDE_CODE_USE_VERTEX",env)
        self.assertNotIn("CLAUDE_CODE_OAUTH_TOKEN",env)
        self.assertEqual(self.run.call_args.args[0][1:],["auth","status"])

    def test_readonly_diagnostic_never_prints_payload_or_runs_review(self):
        self.output(dict(self.logged,email="private",loginExpiresAt="2099-12-01T00:00:00Z"))
        with patch("builtins.print") as echo:
            self.assertTrue(b.login_diagnostic())
            self.output(dict(loggedIn=False,email="private"),1)
            self.assertFalse(b.login_diagnostic())
            self.output(b"private",1,b"private")
            self.assertFalse(b.login_diagnostic())
        self.assertNotIn("private",str(echo.call_args_list))
        for call in self.run.call_args_list:
            self.assertEqual(call.args[0][1:],["auth","status"])

    def test_codex_failure_categories_hide_payload(self):
        for detail, label in [("401 unauthorized","認証エラー"),("429 quota","利用上限"),("unknown","原因未特定")]:
            self.output(b"private",1,("secret " + detail).encode())
            with self.assertRaises(b.Stop) as caught:
                b.run("codex","exec",agent=True)
            self.assertIs(type(caught.exception), b.Stop)
            self.assertIn(label, str(caught.exception))
            self.assertNotIn("secret", str(caught.exception))
            self.assertNotIn("private", str(caught.exception))

    def test_classify_stdout_and_stderr_without_secret(self):
        for status,code,expected in [(401,1,b.LoginRequired),(401,0,b.LoginRequired),
                                     (403,1,b.Stop),(429,1,b.Stop),(500,1,b.Stop)]:
            self.output(dict(is_error=True,api_error_status=status,result="private"),code,b"hidden")
            with self.assertRaises(b.Stop) as caught:
                b.run("claude","-p",agent=True)
            self.assertIs(type(caught.exception),expected)
            self.assertIn(str(status), str(caught.exception))
            self.assertNotIn("private",str(caught.exception))
            self.assertNotIn("hidden",str(caught.exception))
        for text in ("Login expired","Not logged in","Please run /login"):
            self.output(dict(result=text),1)
            with self.assertRaises(b.LoginRequired):
                b.run("claude","-p",agent=True)
        self.output(b"",1,b"private")
        with self.assertRaises(b.Stop) as error:
            b.run("claude","-p",agent=True)
        self.assertIs(type(error.exception),b.Stop)
        self.assertNotIn("private",str(error.exception))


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
