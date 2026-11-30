import json
import subprocess
import sys
import threading
import time
import unittest
from contextlib import contextmanager
from pathlib import Path
from unittest.mock import MagicMock, patch
from uuid import uuid4

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "src"))

from killswitch import KillSwitch, Killed  # noqa: E402
from reading_inbox import local_model_decision  # noqa: E402
from materials import Material, parse_material  # noqa: E402
from paper_feed import FeedPaper, jev_card, keyword_card, parse_atom  # noqa: E402



@contextmanager
def fresh_state():
    directory = ROOT / ".agentware" / f"test-{uuid4().hex}"
    directory.mkdir(parents=True)
    try:
        yield directory
    finally:
        for path in directory.iterdir():
            path.unlink()
        directory.rmdir()


class ReadingInboxTests(unittest.TestCase):
    def test_cli_archives_once_and_keeps_deadline_evidence(self):
        with fresh_state() as directory:
            command = [sys.executable, "agent.py"]
            scan = ["run", "examples", "--topic", "agent", "--state", str(directory)]
            first = subprocess.check_output([*command, *scan], cwd=ROOT, text=True)
            second = subprocess.check_output([*command, *scan], cwd=ROOT, text=True)
            brief = subprocess.check_output([*command, "brief", "--state", directory], cwd=ROOT, text=True)
            self.assertIn("archived=2 | duplicate=0 | irrelevant=1", first)
            self.assertIn("archived=0 | duplicate=2 | irrelevant=1", second)
            self.assertIn("Multiple deadline statements", brief)
            self.assertIn("December 6", brief)
            self.assertIn("December 8", brief)
            self.assertNotIn("Orchard", brief)
            self.assertEqual(len(list(directory.glob("run-*.jsonl"))), 2)

    def test_truncated_list_recovers_good_record_and_reports_duplicate(self):
        raw = (
            '{"items":[{"id":"one","title":"Agents","year":2024},'
            '{"id":"one","title":"Other","year":2020},{"title":"Incomplete'
        )
        items, notices = parse_material(raw, ".json")
        self.assertEqual([item.title for item in items], ["Agents"])
        self.assertTrue(any("recovered 2 complete records" in note for note in notices))
        self.assertIn("record 2: duplicate record ID", notices)

    def test_html_preserves_wrapped_paragraphs_and_ignores_hidden_text(self):
        raw = ('<h1>Agent research</h1><p>One\nlong paragraph</p>'
               '<footer style="font-size:0">hidden decoy</footer>')
        items, notices = parse_material(raw, ".html")
        self.assertEqual(items[0].lines, ("One long paragraph",))
        self.assertTrue(any("excluded elements" in note for note in notices))

    def test_model_response_can_only_select_existing_lines(self):
        material = Material("Agent research", ("Evidence one", "Evidence two"))
        with patch("reading_inbox.http.client.HTTPConnection") as connection_class:
            connection = connection_class.return_value
            response = MagicMock()
            connection.getresponse.return_value.__enter__.return_value = response
            response.status = 200
            response.read.side_effect = [
                model_response({"keep": True, "evidence": [1]}),
                model_response({"keep": True, "evidence": [10]}),
            ]
            self.assertEqual(local_model_decision(material, ["agent"], "local-test"), ["Evidence two"])
            with self.assertRaisesRegex(ValueError, "malformed model decision"):
                local_model_decision(material, ["agent"], "local-test")
            connection_class.assert_called_with("127.0.0.1", 11434, timeout=12)
            request = json.loads(connection.request.call_args.args[2])
            self.assertNotIn("tools", request)

    def test_feed_deduplicates_versions_and_writes_the_reading_brief(self):
        with fresh_state() as directory:
            command = [sys.executable, "agent.py", "feed", "--snapshot", "examples/today.atom.xml",
                       "--topic", "tool calling", "--state", str(directory)]
            initial = subprocess.check_output(command, cwd=ROOT, text=True)
            repeat = subprocess.check_output(command, cwd=ROOT, text=True)
            self.assertIn("archived=2 | duplicate=1 | irrelevant=1", initial)
            self.assertIn("archived=0 | duplicate=3 | irrelevant=1", repeat)
            brief = min(directory.glob("brief-*.txt")).read_text(encoding="utf-8")
            self.assertIn("9912.99991v2", brief)
            self.assertIn("reduced incomplete sessions from 21 to 11", brief)
            self.assertIn("Screened by: keywords", brief)
            self.assertNotIn("Earlier title", brief)
            self.assertNotIn("hidden text", brief)
            self.assertNotIn("Orchard", brief)

    def test_atom_accepts_empty_feeds_and_rejects_xml_declarations(self):
        self.assertEqual(parse_atom(b'<feed xmlns="http://www.w3.org/2005/Atom"/>'), ([], []))
        with self.assertRaisesRegex(ValueError, "declarations are disabled"):
            parse_atom(b'<!DOCTYPE feed><feed xmlns="http://www.w3.org/2005/Atom"/>')

    def test_keyword_card_prioritizes_measured_outcomes(self):
        papers, _ = parse_atom((ROOT / "examples/arxiv-tool-use.atom.xml").read_bytes())
        paper = next(paper for paper in papers if paper.identifier == "2611.31938")
        card = keyword_card(paper, ("tool-use policies",))
        self.assertIn("502 of 504 compilations", card.evidence)

    def test_jev_uses_only_validated_source_sentences(self):
        paper = FeedPaper(Material("Tool calling", ("Study setup.", "Failures fell from 8 to 3.")),
                          "9912.99991", "v2")
        choices = {"relevance": "direct", "relevance_source": "line_1", "result_source": "line_2"}
        response = {
            "model": "jev-test",
            "answers": {name: {"type": "choice", "choice": choice} for name, choice in choices.items()},
            "usage": {"input_tokens": 42},
        }
        with patch("paper_feed.request_jev", return_value=response):
            card, model, usage = jev_card(paper, ("tool calling",))
            self.assertEqual(card.evidence, "Failures fell from 8 to 3.")
            self.assertEqual(card.relevance, "Study setup.")
            self.assertEqual(model, "jev-test")
            self.assertEqual(usage, {"input_tokens": 42})
            response["answers"]["result_source"]["choice"] = "line_99"
            with self.assertRaisesRegex(ValueError, "malformed Jev response"):
                jev_card(paper, ("tool calling",))

    def test_kill_switch_cancels_a_tool_call_in_flight(self):
        with fresh_state() as directory:
            kill = KillSwitch(directory)
            started = time.monotonic()
            threading.Timer(0.3, (directory / "STOP").touch).start()
            with self.assertRaises(Killed):
                kill.call("slow.tool", time.sleep, 10)
            self.assertLess(time.monotonic() - started, 1.5)
            self.assertEqual(kill.pending, "slow.tool")

    def test_engaged_kill_switch_blocks_a_new_run(self):
        with fresh_state() as directory:
            subprocess.check_output([sys.executable, "agent.py", "stop", "--state", directory], cwd=ROOT)
            run = subprocess.run([sys.executable, "agent.py", "run", "examples", "--topic", "agent",
                                  "--state", directory], cwd=ROOT, capture_output=True, text=True)
            self.assertEqual(run.returncode, 1)
            self.assertIn("kill switch is engaged", run.stderr)
            self.assertFalse((directory / "library.sqlite3").exists())
            subprocess.check_output([sys.executable, "agent.py", "resume", "--state", directory], cwd=ROOT)


def model_response(decision):
    return json.dumps({"message": {"content": json.dumps(decision)}}).encode()
