"""Dependency-free validation regressions and installed-skill CLI smoke tests."""
from copy import deepcopy
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import unittest

from locale_runner import cp949_file_defaults
from validation_cases import atlas_graph, graph, layout, render_graph

ROOT = Path(__file__).resolve().parents[1]
FLOW = ROOT / "skills/code-flow"
sys.path.insert(0, str(FLOW / "scripts"))
import schema_validation as validation
import s2s


class ValidationTests(unittest.TestCase):
    def assert_invalid(self, data, path, stage="internal", contract=None):
        with self.assertRaises(validation.InvalidSchemaData) as caught:
            validation.validate(data, contract or s2s.schema(stage), stage)
        self.assertEqual(caught.exception.path, tuple(path))

    def test_valid_graphs_keep_inputs_unchanged(self):
        for stage, data in (("internal", graph()), ("internal", atlas_graph()), ("render", render_graph())):
            before = deepcopy(data)
            self.assertIs(s2s.validate(data, stage), data)
            self.assertEqual(data, before)

    def test_required_property_and_unknown_property_paths(self):
        data = graph()
        del data["snapshot"]["repository"]
        self.assert_invalid(data, ["snapshot"])
        data = graph()
        data["nodes"][0]["unexpected"] = True
        self.assert_invalid(data, ["nodes", 0])

    def test_type_errors_have_stable_paths(self):
        for value in (None, False, 1, [], "text"):
            with self.subTest(value=value):
                self.assert_invalid(value, [])
        data = graph()
        data["evidence"][0]["startLine"] = True
        self.assert_invalid(data, ["evidence", 0, "startLine"])

    def test_integer_accepts_integral_json_numbers(self):
        data = graph()
        data["evidence"][0]["startLine"] = 1.0
        validation.validate(data, s2s.schema("internal"))
        data["evidence"][0]["startLine"] = 1.5
        self.assert_invalid(data, ["evidence", 0, "startLine"])

    def test_patterns_retain_previous_trailing_newline_semantics(self):
        data = graph()
        data["nodes"][0]["id"] += "\n"
        validation.validate(data, s2s.schema("internal"))
        data["nodes"][0]["id"] += "\n"
        self.assert_invalid(data, ["nodes", 0, "id"])

    def test_invalid_hash_reports_anyof_parent(self):
        data = graph()
        data["evidence"][0]["contentHash"] = "not-a-hash"
        self.assert_invalid(data, ["evidence", 0, "contentHash"])

    def test_context_only_node_disallows_claims_and_actions(self):
        for key, value in (("confidence", "exact"), ("actions", [graph()["nodes"][0]["actions"][0]])):
            data = graph()
            data["nodes"][1][key] = value
            self.assert_invalid(data, ["nodes", 1] if key == "confidence" else ["nodes", 1, "actions"])
        data = graph()
        del data["nodes"][0]["confidence"]
        self.assert_invalid(data, ["nodes", 0])

    def test_oneof_requires_exactly_one_step_target(self):
        data = graph()
        data["scenarios"][0]["steps"][0]["nodeId"] = "node-main"
        self.assert_invalid(data, ["scenarios", 0, "steps", 0])
        del data["scenarios"][0]["steps"][0]["edgeId"]
        validation.validate(data, s2s.schema("internal"))
        del data["scenarios"][0]["steps"][0]["nodeId"]
        self.assert_invalid(data, ["scenarios", 0, "steps", 0])

    def test_uniqueness_and_missing_link_command(self):
        data = graph()
        data["rules"][0]["evidenceIds"] *= 2
        self.assert_invalid(data, ["rules", 0, "evidenceIds"])
        data = graph()
        del data["links"]["logic"]["command"]
        self.assert_invalid(data, ["links", "logic"])

    def test_sorted_error_path_includes_referenced_schemas(self):
        data = graph()
        data["nodes"][0]["id"] = ""
        data["evidence"][0]["startLine"] = 0
        data["summary"]["title"] = ""
        self.assert_invalid(data, ["evidence", 0, "startLine"])
        self.assertEqual(data["nodes"][0]["id"], "")

    def test_unknown_graph_references_are_still_rejected(self):
        data = graph()
        data["edges"][0]["to"] = "node-missing"
        with self.assertRaisesRegex(s2s.InvalidGraph, "unknown references"):
            s2s.validate(data)

    def test_render_contract_and_claim_status_remain_enforced(self):
        data = render_graph()
        data["evidence"][0]["anchorText"] = "def check(value):"
        self.assert_invalid(data, ["evidence", 0], "render")
        data = render_graph()
        data["nodes"][0]["displayStatus"] = "uncertain"
        with self.assertRaisesRegex(s2s.InvalidGraph, "display status"):
            s2s.validate(data, "render")

    def test_layout_conditions_and_json_number_equality(self):
        contract = json.loads((ROOT / "skills/visual-primer/references/rule-layout.schema.json").read_text(encoding="utf-8"))
        for kind in ("conditions", "states", "comparison"):
            validation.validate(layout(kind), contract, "layout", formats=False)
        data = layout()
        data["version"] = 1.0
        validation.validate(data, contract, "layout")
        data["version"] = True
        self.assert_invalid(data, ["version"], "layout", contract)
        data = layout("states")
        del data["sections"][0]["transitionIds"]
        self.assert_invalid(data, ["sections", 0], "layout", contract)
        data = layout()
        data["sections"][0]["transitionIds"] = ["transition-main"]
        self.assert_invalid(data, ["sections", 0], "layout", contract)
        data = layout("comparison")
        data["sections"][0]["ruleIds"].pop()
        self.assert_invalid(data, ["sections", 0, "ruleIds"], "layout", contract)

    def test_calendar_time_offset_and_format_boundaries(self):
        valid = ["2024-02-29T23:59:59Z", "2026-09-07t12:00:00z",
                 "2026-09-07T12:00:00.123456789+09:00", "2026-09-07T12:00:00-00:00",
                 "0001-01-01T00:00:00+23:59", "9999-12-31T23:59:59-23:59"]
        invalid = ["", "yesterday", "2026-02-29T12:00:00Z", "2026-04-31T12:00:00Z",
                   "0000-01-01T00:00:00Z", "2026-09-07T24:00:00Z", "2026-09-07T12:60:00Z",
                   "2016-12-31T23:59:60Z", "2026-09-07T12:00:00+24:00", "2026-09-07T12:00:00+09:60",
                   "2026-09-07T12:00:00+0900", "2026-09-07 12:00:00Z", "2026-09-07T12:00:00",
                   "2026-09-07T12:00:00.Z", "2026-09-07T12:00:00Z\n", "２０２６-09-07T12:00:00Z"]
        for value in valid + invalid:
            with self.subTest(value=value):
                data = graph()
                data["snapshot"]["generatedAt"] = value
                if value in valid:
                    s2s.validate(data)
                else:
                    self.assert_invalid(data, ["snapshot", "generatedAt"])

    def test_schema_extensions_cannot_silently_disable_validation(self):
        for key, value in (("unevaluatedProperties", False), ("prefixItems", []), ("format", "email"),
                           ("default", 1), ("required", "name"), ("type", "invalid"), ("minItems", -1),
                           ("pattern", "["), ("items", []), ("uniqueItems", "yes")):
            with self.subTest(key=key):
                with self.assertRaises(validation.InvalidSchema):
                    validation.check_schema({key: value})
        for ref in ("https://example.org/schema", "file:///missing", "#/$defs/missing"):
            with self.assertRaises(validation.InvalidSchema):
                validation.check_schema({"$ref": ref})
        with self.assertRaises(validation.InvalidSchema):
            validation.check_schema({"$ref": "#/$defs/value", "type": "string", "$defs": {"value": {}}})

    def test_zero_evidence_claims_cannot_be_confirmed(self):
        evidence = {
            "ev-pass": {"locationStatus": "passed"},
            "ev-fail": {"locationStatus": "failed"},
        }
        base = {"confidence": "exact", "supportStatus": "supported", "evidenceIds": ["ev-pass"]}
        self.assertTrue(s2s.confirmed(base, evidence))
        for mutator in (
            lambda item: item.update(evidenceIds=[]),
            lambda item: item.pop("evidenceIds"),
            lambda item: item.update(contextOnly=True),
            lambda item: item.update(confidence="inferred"),
            lambda item: item.update(supportStatus="uncertain"),
            lambda item: item.update(evidenceIds=["ev-pass", "ev-fail"]),
        ):
            candidate = deepcopy(base)
            mutator(candidate)
            self.assertFalse(s2s.confirmed(candidate, evidence))

        for stage, builder in (("internal", graph), ("render", render_graph)):
            for path_keys, clear in (
                (["nodes", 0, "evidenceIds"], lambda d: d["nodes"][0].__setitem__("evidenceIds", [])),
                (["edges", 0, "evidenceIds"], lambda d: d["edges"][0].__setitem__("evidenceIds", [])),
                (["rules", 0, "evidenceIds"], lambda d: d["rules"][0].__setitem__("evidenceIds", [])),
                (["regions", 0, "evidenceIds"], lambda d: d["regions"][0].__setitem__("evidenceIds", [])),
                (["nodes", 0, "actions", 0, "evidenceIds"], lambda d: d["nodes"][0]["actions"][0].__setitem__("evidenceIds", [])),
            ):
                data = builder()
                clear(data)
                self.assert_invalid(data, path_keys, stage)

        for field_update in (
            {"confidence": "inferred"},
            {"supportStatus": "uncertain"},
        ):
            data = render_graph()
            data["nodes"][0].update(field_update)
            data["nodes"][0]["displayStatus"] = "confirmed"
            with self.assertRaisesRegex(s2s.InvalidGraph, "display status"):
                s2s.validate(data, "render")

        data = render_graph()
        data["evidence"][0]["locationStatus"] = "failed"
        data["nodes"][0]["displayStatus"] = "confirmed"
        with self.assertRaisesRegex(s2s.InvalidGraph, "display status"):
            s2s.validate(data, "render")

    def test_trust_counts_and_page_issue_report_stay_accurate_and_source_free(self):
        data = render_graph()
        # Start from a clean 1-node, 0-edge/rule/region graph to verify exact bucket totals.
        data["edges"] = []
        data["scenarios"] = []
        data["stateTransitions"] = []
        data["rules"] = []
        data["regions"] = []
        data["subjects"] = []
        data["nodes"][0]["actions"] = []
        inferred = deepcopy(data["nodes"][0])
        inferred.update({"id": "node-inferred", "confidence": "inferred", "displayStatus": "uncertain"})
        uncertain = deepcopy(data["nodes"][0])
        uncertain.update({"id": "node-uncertain", "supportStatus": "uncertain", "displayStatus": "uncertain"})
        failed_ev = deepcopy(data["evidence"][0])
        failed_ev.update({"id": "ev-failed", "locationStatus": "failed"})
        data["evidence"].append(failed_ev)
        unverified = deepcopy(data["nodes"][0])
        unverified.update({"id": "node-unverified", "evidenceIds": ["ev-failed"], "displayStatus": "unverified"})
        context = {
            "id": "node-context", "kind": "actor", "label": "Caller", "roleLabel": "Context",
            "summary": "External caller.", "importance": "core", "contextOnly": True,
            "displayStatus": "context", "actions": [],
        }
        data["nodes"].extend([inferred, uncertain, unverified, context])
        data["analysis"]["status"] = "partial"
        data["analysis"]["unresolved"] = ["Open question A", "Open question A", "Open question B"]
        s2s.validate(data, "render")

        counts = s2s.trust_counts(data)
        self.assertEqual(counts, {
            "total": 4, "confirmed": 1, "inferred": 1, "uncertain": 2,
            "unverified": 1, "unresolved": 2, "warnings": len(data["warnings"]),
        })
        self.assertEqual(counts["confirmed"] + counts["inferred"] + counts["uncertain"], counts["total"])

        for lang, marker in (("ko", "대상 키"), ("en", "Subject key")):
            localized = deepcopy(data)
            localized["language"] = localized["regeneration"]["language"] = lang
            report = s2s.page_issue_report(localized)
            self.assertIn(marker, report)
            self.assertIn(localized["subject"]["id"], report)
            self.assertIn(localized["subject"]["title"], report)
            self.assertIn(localized["snapshot"]["repository"], report)
            self.assertIn("partial", report)
            self.assertNotIn("anchorText", report)
            self.assertNotIn("def check", report)


class InstalledSkillTests(unittest.TestCase):
    def test_three_clis_without_site_packages(self):
        self.check_three_clis()

    def test_three_clis_with_cp949_file_defaults(self):
        with cp949_file_defaults():
            self.check_three_clis(cp949=True)

    def test_cp949_harness_preserves_explicit_encodings_and_binary_io(self):
        with tempfile.TemporaryDirectory(prefix="s2s-encoding-") as temporary:
            path = Path(temporary) / "probe.txt"
            with cp949_file_defaults():
                # Intentionally omit encodings here to prove the harness works.
                path.write_text("한글")
                self.assertEqual(path.read_bytes(), "한글".encode("cp949"))
                self.assertEqual(path.read_text(), "한글")
                with open(path) as stream:
                    self.assertEqual(stream.read(), "한글")
                with self.assertRaises(UnicodeEncodeError):
                    path.write_text("🧪")
                path.write_text("한글 🧪", encoding="utf-8")
                self.assertEqual(path.read_bytes(), "한글 🧪".encode("utf-8"))
                self.assertEqual(path.read_text(encoding="utf-8"), "한글 🧪")

    def check_three_clis(self, cp949=False):
        # Copy only the installable skills, with no repository development files.
        # -E -S prevents ambient PYTHONPATH and site-packages from supplying deps.
        with tempfile.TemporaryDirectory(prefix="s2s-runtime-") as temporary:
            root = Path(temporary)
            if os.environ.get("S2S_INSTALLED_SKILLS"):
                installed = Path(os.environ["S2S_INSTALLED_SKILLS"]).resolve(strict=True)
            else:
                installed = root / "installed with spaces" / "skills"
                shutil.copytree(ROOT / "skills", installed, ignore=shutil.ignore_patterns("__pycache__", "*.pyc"))
            source = root / "source"
            source.mkdir()
            (source / "example.py").write_text("def check(value):\n    return bool(value)\n", encoding="utf-8")
            flow = installed / "code-flow/scripts"
            atlas = installed / "codebase-atlas/scripts/atlas.py"
            rules = installed / "visual-primer/scripts/rules.py"

            def run(script, *args, success=True):
                launcher = [str(ROOT / "tests/locale_runner.py")] if cp949 else []
                result = subprocess.run([sys.executable, "-E", "-S", "-B", *launcher, str(script), *map(str, args)],
                                        cwd=source, text=True, capture_output=True, timeout=30)
                self.assertEqual(result.returncode == 0, success, result.stdout + result.stderr)
                if not success:
                    self.assertNotIn("Traceback", result.stderr)
                return result

            def write_json(path, data):
                path.write_text(json.dumps(data, ensure_ascii=False), encoding="utf-8")

            def assert_utf8_json(path, expected):
                raw = path.read_bytes()
                self.assertIn(expected.encode("utf-8"), raw)
                self.assertEqual(json.loads(raw.decode("utf-8"))["summary"]["title"], expected)

            run(flow / "author.py", "doctor")
            run(atlas, "doctor")
            run(rules, "doctor")
            atlas_draft = root / "atlas-init-draft.json"
            run(atlas, "init", "--source-root", source, "--module", "pkg", "--target", "pkg",
                "--question", "이 프로젝트가 무엇인지 설명해 줘", "--title", "테스트 지도",
                "--include", "핵심 모듈", "--profile", "library-sdk", "--model", "test-model",
                "--output", atlas_draft)
            self.assertEqual(json.loads(atlas_draft.read_text(encoding="utf-8"))["snapshot"]["model"], "test-model")
            run(atlas, "init", "--source-root", source, "--module", "pkg", "--target", "pkg",
                "--question", "invalid profile", "--title", "bad",
                "--include", "all", "--profile", "not-a-profile",
                "--output", root / "atlas-bad-draft.json", success=False)
            data = graph()
            title = "한글·日本語·中文 🧪"
            data["summary"]["title"] = title
            internal = root / "behavior.json"
            write_json(internal, data)
            behavior = root / "behavior.html"
            behavior_data = root / "behavior-render.json"
            run(flow / "author.py", "build", internal, "--source-root", source, "--output", behavior,
                "--data-output", behavior_data)
            behavior_html = behavior.read_text(encoding="utf-8")
            self.assertIn("Content-Security-Policy", behavior_html)
            self.assertIn("Open-source licenses", behavior_html)
            self.assertNotIn("__S2S_", behavior_html)
            ko_data = deepcopy(data)
            ko_data["language"] = ko_data["regeneration"]["language"] = "ko"
            ko_html = s2s.render(s2s.prepare(ko_data, source))
            self.assertIn("오픈소스 라이선스", ko_html)
            self.assertIn("그림으로 바로 이동", ko_html)
            self.assertNotIn("__S2S_", ko_html)
            embedded = s2s.read_embedded(behavior)
            self.assertEqual(embedded["nodes"][0]["displayStatus"], "confirmed")
            self.assertEqual(embedded["summary"]["title"], title)
            assert_utf8_json(behavior_data, title)
            run(flow / "s2s.py", "inspect", behavior)

            # Cover the separate s2s --data-output writer as well as author.py.
            run(flow / "s2s.py", "render", internal, "--source-root", source,
                "--output", behavior, "--data-output", behavior_data)
            assert_utf8_json(behavior_data, title)

            map_input = root / "atlas.json"
            map_data = atlas_graph()
            map_data["summary"]["title"] = title
            write_json(map_input, map_data)
            map_output = root / "atlas.html"
            run(atlas, "build", map_input, "--source-root", source, "--output", map_output)
            self.assertEqual(s2s.read_embedded(map_output)["layer"], "atlas")
            self.assertEqual(s2s.read_embedded(map_output)["summary"]["title"], title)

            logic_input = root / "logic.json"
            run(flow / "author.py", "explain", internal, "--source-root", source, "--output", logic_input)
            logic = json.loads(logic_input.read_text(encoding="utf-8"))
            # Simulate the host's required review after explain creates a draft.
            logic["rules"] = deepcopy(data["rules"])
            write_json(logic_input, logic)
            layout_input = root / "layout.json"
            write_json(layout_input, layout())
            logic_output = root / "rules.html"
            logic_data = root / "rules-render.json"
            run(rules, "build-pair", "--behavior-input", internal, "--input", logic_input,
                "--layout", layout_input, "--source-root", source,
                "--behavior-output", behavior, "--output", logic_output, "--data-output", logic_data)
            self.assertEqual(s2s.read_embedded(logic_output)["layer"], "logic")
            self.assertEqual(s2s.read_embedded(logic_output)["summary"]["title"], title)
            assert_utf8_json(logic_data, title)
            self.assertTrue(s2s.read_embedded(behavior)["links"]["logic"]["generated"])
            self.assertTrue(s2s.read_embedded(logic_output)["links"]["behavior"]["generated"])

            # Schema failures through each public CLI remain concise diagnostics.
            data["snapshot"]["generatedAt"] = "invalid"
            write_json(internal, data)
            result = run(flow / "author.py", "build", internal, "--source-root", source,
                         "--output", behavior, success=False)
            self.assertIn("/snapshot/generatedAt", result.stderr)
            map_data = atlas_graph()
            del map_data["subject"]
            write_json(map_input, map_data)
            run(atlas, "build", map_input, "--source-root", source, "--output", map_output, success=False)
            write_json(internal, graph())
            write_json(layout_input, {"version": True, "sections": []})
            result = run(rules, "build-pair", "--behavior-input", internal, "--input", logic_input,
                         "--layout", layout_input, "--source-root", source,
                         "--behavior-output", behavior, "--output", logic_output, success=False)
            self.assertIn("layout schema", result.stderr)


if __name__ == "__main__":
    unittest.main()
