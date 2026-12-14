#!/usr/bin/env python3
"""Validate evidence-backed graphs and render a self-contained, offline viewer."""
from __future__ import annotations

import argparse
import base64
import copy
import hashlib
import html
import json
from pathlib import Path, PurePosixPath
import re
import sys
from urllib.parse import unquote, urlsplit

import schema_validation

SKILL = Path(__file__).resolve().parents[1]
SCHEMA_DIR = SKILL / "references"
TEMPLATE = SKILL / "templates/flow-viewer-template.html"


class InvalidGraph(ValueError):
    pass


def schema(stage):
    return json.loads((SCHEMA_DIR / f"ir-{stage}-v0.1.0.schema.json").read_text(encoding="utf-8"))


def claims(data):
    for key in ("nodes", "edges", "stateTransitions", "rules", "regions"):
        for item in data[key]:
            yield item
            if key == "nodes":
                yield from item["actions"]
    for scenario in data["scenarios"]:
        yield from scenario["steps"]
    yield from (s for s in data["subjects"] if "scope" in s)
    yield from data.get("structureEntries", [])


def all_objects(data):
    yield from claims(data)
    for key in ("scenarios", "evidence", "warnings", "sources"):
        yield from data[key]
    yield from (s for s in data["subjects"] if "scope" not in s)


def strings(value):
    if isinstance(value, str):
        yield value
    elif isinstance(value, dict):
        for child in value.values():
            yield from strings(child)
    elif isinstance(value, list):
        for child in value:
            yield from strings(child)


def relative_path(value):
    decoded = unquote(value)
    return (bool(decoded) and not urlsplit(decoded).scheme
            and not decoded.startswith(("/", "\\"))
            and "\\" not in decoded
            and not any(ord(c) < 32 for c in decoded))


ISSUE_TEMPLATE_URL = "https://github.com/silbaram/source-to-sight/issues/new?template=explanation-issue.md"


def confirmed(item, evidence):
    ids = item.get("evidenceIds") or []
    return (not item.get("contextOnly")
            and bool(ids)
            and item["confidence"] in ("exact", "resolved")
            and item["supportStatus"] == "supported"
            and all(evidence[x]["locationStatus"] == "passed" for x in ids))


def trust_counts(data):
    """Count recorded non-context claims by trust tier, plus unresolved items and warnings."""
    confirmed_count = inferred_count = uncertain_count = unverified_count = 0
    for item in claims(data):
        if item.get("contextOnly") or item.get("displayStatus") == "context":
            continue
        status = item.get("displayStatus")
        if status == "confirmed":
            confirmed_count += 1
        elif status == "uncertain" and item.get("confidence") == "inferred":
            inferred_count += 1
        else:
            uncertain_count += 1
            if status == "unverified":
                unverified_count += 1
    unresolved = list(dict.fromkeys(data["analysis"].get("unresolved") or []))
    return {
        "total": confirmed_count + inferred_count + uncertain_count,
        "confirmed": confirmed_count,
        "inferred": inferred_count,
        "uncertain": uncertain_count,
        "unverified": unverified_count,
        "unresolved": len(unresolved),
        "warnings": len(data.get("warnings") or []),
    }


def page_issue_report(data):
    """Build a safe, source-free Markdown issue report template from render metadata."""
    ko = data["language"].lower().startswith("ko")
    t = lambda kr, en: kr if ko else en
    counts = trust_counts(data)
    snap = data["snapshot"]
    commit = (snap.get("commit") or "")[:12] or t("알 수 없음", "unknown")
    branch = f" · {snap['branch']}" if snap.get("branch") else ""
    dirty = t(" (미커밋 변경 있음)", " (uncommitted changes)") if snap.get("workingTreeClean") is False else ""
    return "\n".join([
        t("### Source to Sight 설명 오류 신고", "### Source to Sight explanation issue report"),
        t("- **대상 키**: ", "- **Subject key**: ") + f"{data['subject']['id']} ({data['subject']['title']} · {data['layer']})",
        t("- **스냅샷**: ", "- **Snapshot**: ") + f"{snap['repository']} · {commit}{branch}{dirty} · {snap['generatedAt']}",
        t("- **분석 상태**: ", "- **Analysis status**: ") + data["analysis"]["status"] + (
            f" ({t('확정 ', 'confirmed ')}{counts['confirmed']}, {t('추정 ', 'inferred ')}{counts['inferred']}, "
            f"{t('불확실 ', 'uncertain ')}{counts['uncertain']}, {t('미해소 ', 'unresolved ')}{counts['unresolved']}, "
            f"{t('경고 ', 'warnings ')}{counts['warnings']})"
        ),
        t("- **한 줄 메모**: (발견한 오류나 수정 제안을 한 줄로 적어 주세요)",
          "- **One-line note**: (Add a one-line note describing what looks inaccurate)"),
    ])


def numerical_rule(rule):
    text = " ".join(strings({key: rule.get(key, "") for key in
                            ("plainText", "condition", "outcome", "rationale", "exceptions")}))
    return rule["numeric"] or bool(re.search(r"\d", text))


def validate(data, stage="internal"):
    contract = schema(stage)
    validate_schema(data, contract, stage)
    objects = list(all_objects(data))
    ids = [item["id"] for item in objects]
    if len(ids) != len(set(ids)):
        raise InvalidGraph("IDs must be globally unique.")
    known = set(ids)
    nodes = {n["id"]: n for n in data["nodes"]}
    edges = {e["id"]: e for e in data["edges"]}
    evidence = {e["id"]: e for e in data["evidence"]}
    sources = {s["id"] for s in data["sources"]}

    def check(values, targets, label):
        missing = set(values) - set(targets)
        if missing:
            raise InvalidGraph(f"{label}: unknown references {sorted(missing)}")

    for item in claims(data):
        check(item.get("evidenceIds", []), evidence, item["id"])
        check(item.get("sourceIds", []), sources, item["id"])
        check(item.get("nodeIds", []), nodes, item["id"])
        if stage == "render":
            status = ("context" if item.get("contextOnly") else
                      "confirmed" if confirmed(item, evidence) else
                      "unverified" if any(evidence[x]["locationStatus"] != "passed"
                                           for x in item["evidenceIds"]) else "uncertain")
            if item["displayStatus"] != status:
                raise InvalidGraph(f"{item['id']}: display status disagrees with evidence.")
    for edge in data["edges"]:
        check([edge["from"], edge["to"]], nodes, edge["id"])
    for scenario in data["scenarios"]:
        for step in scenario["steps"]:
            if "nodeId" in step:
                check([step["nodeId"]], nodes, step["id"])
            else:
                check([step["edgeId"]], edges, step["id"])
    for item in data["stateTransitions"]:
        check([item["subjectNodeId"]], nodes, item["id"])
    for item in data["subjects"]:
        check([item["nodeId"]], nodes, item["id"])
    entries = data.get("structureEntries", [])
    if entries and data["layer"] != "atlas":
        raise InvalidGraph("Structure entries belong only to a project atlas.")
    paths = set()
    for item in entries:
        path = item["path"]
        # Canonical, literal repository paths, not URLs. Containment only:
        # package membership must never create graph edges.
        if (not relative_path(path) or unquote(path) != path
                or ".." in PurePosixPath(path).parts or str(PurePosixPath(path)) != path):
            raise InvalidGraph(f"{item['id']}: structure path must be canonical and inside the source root.")
        if path in paths:
            raise InvalidGraph("Structure paths must be unique.")
        paths.add(path)
        local = [evidence[eid] for eid in item["evidenceIds"]
                 if evidence[eid]["kind"] in ("code", "config")]
        if not any(e["file"] == path if item["kind"] == "file" else
                   (path == "." or e["file"].startswith(path + "/")) for e in local):
            raise InvalidGraph(f"{item['id']}: structure needs code/config evidence at or inside its path.")
    for item in entries:
        if item["kind"] == "file" and any(p.startswith(item["path"] + "/") for p in paths):
            raise InvalidGraph(f"{item['id']}: a file cannot contain structure entries.")
    regions = {r["id"]: r for r in data["regions"]}
    if data["layer"] != "atlas":
        grouped = set()
        for region in regions.values():
            if region.get("role") != "primary":
                continue
            if grouped.intersection(region["nodeIds"]):
                raise InvalidGraph("Capability summary groups must have disjoint processing nodes.")
            grouped.update(region["nodeIds"])
    if "composition" in data:
        if data["layer"] != "atlas":
            raise InvalidGraph("Project composition belongs only to an atlas.")
        composition = data["composition"]
        check(composition["regionIds"], regions, "composition")
        check(composition["edgeIds"], edges, "composition")
        members = {n for rid in composition["regionIds"] for n in regions[rid]["nodeIds"]}
        for eid in composition["edgeIds"]:
            if not {edges[eid]["from"], edges[eid]["to"]} <= members:
                raise InvalidGraph("Composition edges must connect displayed components.")
    if "featureDetails" in data:
        if data["layer"] != "atlas" or stage != "render":
            raise InvalidGraph("Feature previews are rendered atlas data only.")
        seen = set()
        catalog = {s["id"]: s for s in data["subjects"]}
        for child in data["featureDetails"]:
            validate(child, "render")
            identifier = child["subject"]["id"]
            subject = catalog.get(identifier)
            if (identifier in seen or not subject or not subject["link"]["generated"]
                    or not subject_matches(subject, child["subject"])
                    or child["language"] != data["language"]
                    or not source_matches(data, child, embedded_preview=True)):
                raise InvalidGraph("Feature preview must match one available capability and source snapshot.")
            seen.add(identifier)
    if data["layer"] != "atlas" and any("parentId" in r for r in regions.values()):
        raise InvalidGraph("Region hierarchy belongs only to a project atlas.")
    if data["layer"] == "atlas":
        ancestors = {}
        for region in regions.values():
            chain, current = set(), region
            while "parentId" in current:
                parent = current["parentId"]
                check([parent], regions, current["id"])
                if parent == region["id"] or parent in chain:
                    raise InvalidGraph("Atlas region parents must not form a cycle.")
                chain.add(parent)
                if not set(current["nodeIds"]) <= set(regions[parent]["nodeIds"]):
                    raise InvalidGraph("A child region's members must be contained in its parent.")
                current = regions[parent]
            ancestors[region["id"]] = chain
        owners = {}
        for region in regions.values():
            for node in region["nodeIds"]:
                for other in owners.get(node, []):
                    if other not in ancestors[region["id"]] and region["id"] not in ancestors[other]:
                        raise InvalidGraph("Sibling atlas regions must have disjoint node membership; use edges for shared dependencies.")
                owners.setdefault(node, []).append(region["id"])
    for warning in data["warnings"]:
        check(warning["relatedIds"], known, warning["id"])
    for item in data["evidence"]:
        if item["endLine"] < item["startLine"]:
            raise InvalidGraph(f"{item['id']}: reversed line range.")
        if not relative_path(item["file"]) or ".." in PurePosixPath(item["file"]).parts:
            raise InvalidGraph(f"{item['id']}: evidence path must stay inside the source root.")
        if stage == "render" and item["locationStatus"] == "passed":
            if item["contentHash"] is None or item.get("observedContentHash", item["contentHash"]) != item["contentHash"]:
                raise InvalidGraph(f"{item['id']}: passed evidence requires matching captured and observed hashes.")
    for source in data["sources"]:
        url = urlsplit(source["url"])
        if url.scheme not in ("https", "http") or not url.netloc:
            raise InvalidGraph(f"{source['id']}: external source must be an HTTP(S) URL.")
    for link in [*data["links"].values(), *(s["link"] for s in data["subjects"])]:
        if not relative_path(link["url"]):
            raise InvalidGraph("Generated-page links must be relative paths.")
    if data["subject"]["id"] != data["regeneration"]["subjectId"]:
        raise InvalidGraph("Regeneration subject differs from the graph subject.")
    if data["language"] != data["regeneration"]["language"]:
        raise InvalidGraph("Regeneration language differs from the graph language.")
    if data["analysis"]["status"] == "complete" and data["analysis"]["unresolved"]:
        raise InvalidGraph("Complete analysis cannot contain unresolved questions.")
    if stage == "render":
        for rule in data["rules"]:
            if numerical_rule(rule) and not confirmed(rule, evidence):
                raise InvalidGraph(f"{rule['id']}: unverified numerical rule reached the output.")
    return data


def validate_schema(data, contract, stage="internal", *, formats=True):
    try:
        return schema_validation.validate(data, contract, stage, formats=formats)
    except schema_validation.InvalidSchemaData as error:
        raise InvalidGraph(str(error)) from None


def check_schema(contract):
    schema_validation.check_schema(contract)


def verify_locations(data, source_root):
    root = Path(source_root).resolve()
    for item in data["evidence"]:
        item["observedContentHash"] = None
        try:
            path = (root / item["file"]).resolve()
            if not path.is_relative_to(root):
                raise ValueError("Evidence symlink leaves the source root.")
            raw = path.read_bytes()
            digest = hashlib.sha256(raw).hexdigest()
            item["observedContentHash"] = digest
            lines = raw.decode("utf-8").splitlines()
            if item["endLine"] > len(lines):
                raise ValueError("The evidence range exceeds the file.")
            if item["anchorText"] not in lines[item["startLine"] - 1:item["endLine"]]:
                raise ValueError("The exact evidence anchor is absent from the selected range.")
            if item["contentHash"] is not None and item["contentHash"] != digest:
                raise ValueError("Source content changed since evidence capture.")
            item["contentHash"] = digest
            item["locationStatus"] = "passed"
            item["locationNote"] = ""
        except (OSError, ValueError, UnicodeError) as error:
            item["locationStatus"] = "failed"
            item["locationNote"] = str(error)
    return data


def read_embedded(path):
    content = Path(path).read_text(encoding="utf-8")
    match = re.search(r'<script id="s2s-data" type="application/json">([\s\S]*?)</script>', content)
    if not match:
        raise InvalidGraph("The page contains no Source to Sight metadata.")
    return json.loads(match.group(1))


def source_matches(left, right, source_root=None, *, embedded_preview=False):
    a, b = left["snapshot"], right["snapshot"]
    if a["repository"] != b["repository"] or a["commit"] != b["commit"]:
        return False
    # A failed reread retains the reviewed hash for diagnosis, not as proof that
    # the current source still matches a previously generated page.
    for evidence in [*left["evidence"], *right["evidence"]]:
        if (evidence["locationStatus"] != "passed" or evidence["contentHash"] is None
                or evidence.get("observedContentHash", evidence["contentHash"]) != evidence["contentHash"]):
            return False
    def captured_hashes(data):
        result = {}
        for evidence in data["evidence"]:
            result.setdefault(evidence["file"], set()).add(evidence["contentHash"])
        return result
    hashes_a, hashes_b = captured_hashes(left), captured_hashes(right)
    common = set(hashes_a) & set(hashes_b)
    if any(len(values) != 1 or None in values for values in [*hashes_a.values(), *hashes_b.values()]):
        return False
    if any(hashes_a[k] != hashes_b[k] for k in common):
        return False
    if source_root is not None:
        # Git cleanliness says nothing about ignored files (generated settings,
        # installed dependencies, etc.). Reread both pages' complete evidence
        # scope, including files that only the linked page examined.
        root = Path(source_root).resolve()
        for file, hashes in (hashes_a | hashes_b).items():
            try:
                path = (root / file).resolve()
                if not path.is_relative_to(root):
                    return False
                if {hashlib.sha256(path.read_bytes()).hexdigest()} != hashes:
                    return False
            except (OSError, ValueError, RuntimeError):
                return False
    # The atlas builder rereads both scopes before embedding a preview. Offline
    # validation checks that captured snapshot's consistency; it cannot require
    # a capability to have examined every file in its parent project map.
    # External-page reuse still requires the live reread above.
    if ((source_root is not None or embedded_preview) and a["commit"]
            and a["workingTreeClean"] is True and b["workingTreeClean"] is True):
        return True
    # Without a reread and shared clean commit, compare the entire recorded
    # evidence-file set. A shared subset cannot establish the rest of the scope.
    return bool(hashes_a) and hashes_a == hashes_b


def prepare(original, source_root, output_path=None, linked_pages=None):
    """Location checks are deterministic; supplied semantic reviews stay explicit."""
    validate(original)
    data = verify_locations(copy.deepcopy(original), source_root)
    evidence = {e["id"]: e for e in data["evidence"]}
    occupied = {obj["id"] for obj in all_objects(data)}
    ko = data["language"].lower().startswith("ko")

    def warn(kind, message, related=(), candidates=(), severity="medium"):
        index = 1
        while f"auto-{kind}-{index}" in occupied:
            index += 1
        identifier = f"auto-{kind}-{index}"
        occupied.add(identifier)
        data["warnings"].append({"id": identifier, "kind": kind, "severity": severity,
                                 "message": message, "relatedIds": list(related),
                                 "candidates": list(candidates)})

    for item in data["evidence"]:
        if item["locationStatus"] == "failed":
            message = (f"근거 위치를 다시 확인하지 못했습니다: {item['file']}" if ko
                       else f"Evidence could not be reverified: {item['file']}")
            warn("evidence-unverified", message, [item["id"]])

    def supported(item):
        if item.get("contextOnly") or item["supportStatus"] != "unsupported":
            return True
        label = item.get("label", item.get("plainText", item.get("caption", item["id"])))
        warn("claim-unsupported", ("근거가 설명을 뒷받침하지 않아 제외했습니다: " if ko
                                  else "Unsupported claim omitted: ") + label)
        return False

    data["nodes"] = [n for n in data["nodes"] if supported(n)]
    for node in data["nodes"]:
        node["actions"] = [a for a in node["actions"] if supported(a)]
    node_ids = {n["id"] for n in data["nodes"]}
    data["edges"] = [e for e in data["edges"]
                     if supported(e) and e["from"] in node_ids and e["to"] in node_ids]
    edge_ids = {e["id"] for e in data["edges"]}
    scenarios = []
    for scenario in data["scenarios"]:
        valid = all(supported(step) and
                    (step.get("nodeId") in node_ids if "nodeId" in step else
                     step.get("edgeId") in edge_ids) for step in scenario["steps"])
        if valid:
            scenarios.append(scenario)
        else:
            warn("coverage-limited", ("근거가 끊긴 시나리오를 제외했습니다: " if ko
                                      else "A scenario with a missing claim was omitted: ") + scenario["title"])
    data["scenarios"] = scenarios
    data["stateTransitions"] = [s for s in data["stateTransitions"]
                               if supported(s) and s["subjectNodeId"] in node_ids]
    data["regions"] = [r for r in data["regions"]
                       if supported(r) and set(r["nodeIds"]) <= node_ids]
    while True:
        region_ids = {r["id"] for r in data["regions"]}
        retained = [r for r in data["regions"] if "parentId" not in r or r["parentId"] in region_ids]
        if len(retained) == len(data["regions"]):
            break
        data["regions"] = retained
        warn("coverage-limited", "상위 영역의 근거가 없어 하위 영역을 제외했습니다." if ko else
             "Child regions omitted because their parent is unavailable.")
    data["subjects"] = [s for s in data["subjects"] if s["nodeId"] in node_ids
                        and ("scope" not in s or supported(s))]
    if "composition" in data:
        composition = data["composition"]
        regions = {r["id"]: r for r in data["regions"]}
        composition["regionIds"] = [rid for rid in composition["regionIds"] if rid in regions]
        members = {n for rid in composition["regionIds"] for n in regions[rid]["nodeIds"]}
        remaining_edges = {edge["id"]: edge for edge in data["edges"]}
        composition["edgeIds"] = [eid for eid in composition["edgeIds"] if eid in remaining_edges
                                  and {remaining_edges[eid]["from"], remaining_edges[eid]["to"]} <= members]
    if "structureEntries" in data:
        data["structureEntries"] = [s for s in data["structureEntries"] if supported(s)]
        for item in data["structureEntries"]:
            # A directory may remain documented after an unrelated owner was
            # omitted. Drop only the invalid navigation references.
            item["nodeIds"] = [n for n in item["nodeIds"] if n in node_ids]
    rules = []
    for rule in data["rules"]:
        if not supported(rule) or not set(rule["nodeIds"]) <= node_ids:
            continue
        if numerical_rule(rule) and not confirmed(rule, evidence):
            warn("claim-unsupported", (
                 "수치 규칙의 근거가 부족해 본문에서 제외했습니다." if ko else
                 "A numerical rule lacked verified support and was omitted."))
        else:
            rules.append(rule)
    data["rules"] = rules
    for item in claims(data):
        item["displayStatus"] = ("context" if item.get("contextOnly") else
            "confirmed" if confirmed(item, evidence) else
            "unverified" if any(evidence[x]["locationStatus"] != "passed" for x in item["evidenceIds"])
            else "uncertain")
    if sum(n["importance"] == "core" for n in data["nodes"]) > 7:
        warn("node-budget-exceeded", "핵심 부분이 많아 모두 표시합니다." if ko else
             "This explanation has more than seven core nodes; all are retained.")

    if output_path:
        directory = Path(output_path).resolve().parent
        entries = [(kind, link, data["subject"])
                   for kind, link in data["links"].items()]
        entries += [("behavior", s["link"], s) for s in data["subjects"]]
        for kind, link, expected in entries:
            path = directory / unquote(urlsplit(link["url"]).path)
            link["generated"] = False
            try:
                other = ((linked_pages or {}).get(path.resolve())
                         if path.resolve() in (linked_pages or {}) else read_embedded(path))
                validate(other, "render")
                if other["layer"] != kind:
                    raise InvalidGraph("Wrong target layer.")
                if kind != "atlas":
                    if not subject_matches(expected, other["subject"]):
                        raise InvalidGraph("Wrong target subject or scope.")
                elif not any(subject_matches(s, data["subject"]) for s in other["subjects"]):
                    raise InvalidGraph("The atlas does not contain this explanation's subject and scope.")
                if other["language"] != data["language"]:
                    raise InvalidGraph("Wrong target language.")
                if data["layer"] == "atlas" and kind == "behavior":
                    parent = other["links"].get("atlas")
                    if not parent or (path.parent / unquote(urlsplit(parent["url"]).path)).resolve() != Path(output_path).resolve():
                        raise InvalidGraph("The detail needs a return link to this project map.")
                    # Pages in this build resolve both directions in a second
                    # pass. Existing HTML must already expose an active return.
                    if path.resolve() not in (linked_pages or {}) and not parent["generated"]:
                        raise InvalidGraph("The detail's project map return link is inactive.")
                link["generated"] = True
                if not source_matches(data, other, source_root):
                    warn("snapshot-mismatch", (
                         "연결된 설명의 소스 시점이 다르거나 확인되지 않았습니다: " if ko
                         else "The linked explanation has a different or unconfirmed source snapshot: ") + link["url"])
                    if data["layer"] == "atlas" or kind == "atlas":
                        raise InvalidGraph("Atlas navigation requires a matching source snapshot.")
            except (OSError, ValueError, KeyError):
                link["generated"] = False
                if "command" not in link:
                    skill = "codebase-atlas" if kind == "atlas" else "code-flow"
                    suffix = " --explain" if kind == "logic" else ""
                    link["command"] = f"$" + skill + " " + expected.get("question", expected.get("label", data["subject"]["question"])) + suffix

    # Pruning a rejected claim must not leave dangling warning references.
    remaining = {item["id"] for item in all_objects(data)}
    for warning in data["warnings"]:
        warning["relatedIds"] = [i for i in warning["relatedIds"] if i in remaining]
    if not any(not n.get("contextOnly") for n in data["nodes"]):
        data["analysis"]["status"] = "insufficient"
        if not data["analysis"]["unresolved"]:
            data["analysis"]["unresolved"] = ["설명에 필요한 구현 근거가 부족합니다." if ko
                                                 else "There is not enough implementation evidence."]
    elif data["analysis"]["status"] == "complete" and (
        any(i["displayStatus"] in ("uncertain", "unverified") for i in claims(data))
        or any(w["kind"] in ("claim-unsupported", "coverage-limited") for w in data["warnings"])
    ):
        data["analysis"]["status"] = "partial"
        data["analysis"]["unresolved"].append("일부 관계나 설명을 확정하지 못했습니다." if ko
                                               else "Some relationships or claims remain unconfirmed.")
    anchors = [e["anchorText"] for e in data["evidence"]]
    for item in data["evidence"]:
        del item["anchorText"]
    validate(data, "render")
    ensure_no_source_bodies(data, anchors)
    return data


def subject_matches(expected, actual):
    """Legacy catalogs check IDs; scoped catalogs also bind the resolved target."""
    return expected["id"] == actual["id"] and all(
        expected[key] == actual.get(key) for key in ("scope", "kind", "module", "targets") if key in expected)


def ensure_no_source_bodies(data, anchors=()):
    # This is an authoring guard, not a parser for every source language. Check
    # short expressions as well as blocks: conditions, tooltips and search data
    # must use the same plain-language contract as the main explanation.
    identifier = r"[A-Za-z_$][\w$]*(?:\.[A-Za-z_$][\w$]*)*"
    argument = (identifier + r"|[-+]?\d+(?:\.\d+)?|\"[^\"\n]*\"|'[^'\n]*'")
    arguments = r"\s*(?:" + argument + r")(?:\s*,\s*(?:" + argument + r"))*\s*"
    not_filename = r"(?!\.(?:py|js|jsx|ts|tsx|json|md|html|css|ya?ml|toml)\b)"
    code = re.compile(
        r"\b(?:async\s+)?(?:def|function)\s+\w+\s*\("
        r"|\bclass\s+\w+\s*(?:\([^\n]*\))?\s*[:{]"
        r"|\b(?:const|let|var)\s+\w+\s*="
        r"|(?:^|[\n`])\s*(?:from\s+[\w.]+\s+import\s|import\s+[\w.{*])"
        r"|\b(?:if|while|for|switch|catch)\s*\([^\n]*\)"
        r"|\b(?:if|elif|while|for)\s+[^\n:]+:\s*(?:$|\n|return\b|yield\b|raise\b|pass\b|break\b|continue\b)"
        r"|\b(?:return|yield|raise|throw)\s+(?:True\b|False\b|None\b|null\b|true\b|false\b|[\d\"'\[{])"
        r"|\b" + identifier + r"\s*(?:===?|!==?|<=|>=|&&|\|\||=>)\s*\S"
        r"|\b" + identifier + r"\s*(?:=(?!=)|\+=|-=|\*=|/=)\s*\S"
        r"|\b" + identifier + r"\[[\w\"'][^\]\n]*\]" + not_filename
    )
    call = re.compile(r"\b(?P<name>" + identifier + r")\((?P<arguments>" + arguments + r")\)" + not_filename)

    def prose_parenthesis(match):
        name, argument = match.group("name"), match.group("arguments").strip()
        # Conventional prose annotations are not implementation calls: optional
        # plurals, complexity notation and acronym glosses such as HTTP(S).
        return (bool(re.fullmatch(r"[A-Za-z]+", name)) and argument in ("s", "es")
                or name == "O" and argument in ("n", "m", "1")
                or bool(re.fullmatch(r"[A-Z]{2,}", name))
                and bool(re.fullmatch(r"[A-Za-z]+", argument)))

    request_prefixes = ("$code-flow ", "$codebase-atlas ", "$visual-primer ")
    request_metadata = re.compile(r" \| (subject|language|targets|scope|locations|atlas)=")
    decoder = json.JSONDecoder()

    def fields(value, key=None):
        if isinstance(value, str):
            yield key, value
            # Copied generation requests serialize the same metadata checked
            # above. Restore its field names (and JSON escapes) so a symbol
            # cannot acquire the exceptions reserved for prose annotations.
            decoded = html.unescape(value)
            if decoded.startswith(request_prefixes):
                consumed = 0
                for marker in request_metadata.finditer(decoded):
                    if marker.start() < consumed or marker[1] not in ("targets", "scope", "locations"):
                        continue
                    start = marker.end()
                    while start < len(decoded) and decoded[start].isspace():
                        start += 1
                    field_key = "symbol" if marker[1] in ("targets", "locations") else "scope"
                    try:
                        payload, consumed = decoder.raw_decode(decoded, start)
                    except ValueError:
                        following = request_metadata.search(decoded, start)
                        consumed = following.start() if following else len(decoded)
                        payload = decoded[start:consumed]
                    yield from fields(payload, field_key)
        elif isinstance(value, dict):
            for name, child in value.items():
                yield from fields(child, name)
        elif isinstance(value, list):
            for child in value:
                yield from fields(child, key)

    for key, value in fields(data):
        decoded = html.unescape(value)
        # Generated requests carry routing metadata, and URLs carry query
        # parameters. Neither is an implementation assignment or a code sample.
        prose = re.sub(r"https?://[^\s<>]+", "", decoded)
        # Repository locations may include route brackets or parentheses. Keep
        # checking their captured anchors without treating a filename as code.
        if key in ("file", "path", "url"):
            prose = ""
        if prose.startswith(request_prefixes):
            prose = request_metadata.sub("\n", prose)
        metadata = key in ("codeName", "symbolOrKey", "symbol")
        calls = any(metadata or not prose_parenthesis(match) for match in call.finditer(prose))
        if "```" in decoded or code.search(prose) or calls:
            raise InvalidGraph("Source-like code blocks or expressions must be rewritten as plain explanations.")
        if any(len(anchor.strip()) >= 12 and anchor in decoded for anchor in anchors):
            raise InvalidGraph("An evidence anchor was copied into an output text field.")


def render(data):
    validate(data, "render")
    ensure_no_source_bodies(data)
    encoded = json.dumps(data, ensure_ascii=False, separators=(",", ":"))
    for character, escaped in [("<", "\\u003c"), (">", "\\u003e"), ("&", "\\u0026"),
                               ("\u2028", "\\u2028"), ("\u2029", "\\u2029")]:
        encoded = encoded.replace(character, escaped)
    vendor = (SKILL / "templates/vendor/dagre.min.js").read_text(encoding="utf-8")
    notices = (SKILL / "templates/vendor/dagre.NOTICES").read_text(encoding="utf-8")
    notices += "\n\n" + (SKILL / "templates/vendor/dagre.LICENSE").read_text(encoding="utf-8")
    notices += "\n\n" + (SKILL / "templates/vendor/NotoSansKR.LICENSE").read_text(encoding="utf-8")
    font = base64.b64encode((SKILL / "templates/vendor/NotoSansKR.woff2").read_bytes()).decode("ascii")
    font_css = '@font-face{font-family:S2S;src:url(data:font/woff2;base64,' + font + ') format("woff2");font-style:normal;font-weight:400 700;font-display:swap}'
    content = TEMPLATE.read_text(encoding="utf-8")
    ko = data["language"].lower().startswith("ko")
    replacements = {
        "__S2S_DATA__": encoded, "__S2S_LAYOUT__": vendor,
        "__S2S_NOTICES__": html.escape(notices),
        "__S2S_TITLE__": html.escape(data["summary"]["title"]),
        "__S2S_LANGUAGE__": html.escape(data["language"], quote=True),
        "__S2S_SKIP__": "그림으로 바로 이동" if ko else "Skip to diagram",
        "__S2S_LICENSES_TITLE__": "오픈소스 라이선스" if ko else "Open-source licenses",
        "__S2S_NOSCRIPT__": ("이 설명서를 보려면 브라우저에서 JavaScript를 켜야 합니다. 별도 서버나 인터넷 연결은 필요하지 않습니다." if ko else
                             "This explanation needs JavaScript enabled. No server or network connection is required."),
        "__S2S_STYLE__": font_css + "\n" + (SKILL / "templates/viewer.css").read_text(encoding="utf-8"),
        "__S2S_VIEWER__": (SKILL / "templates/viewer.js").read_text(encoding="utf-8"),
    }
    # One pass: data containing a marker must never be interpreted as a template.
    return re.sub("|".join(map(re.escape, replacements)), lambda m: replacements[m.group()], content)


def check_output_paths(output, data_output=None, inputs=()):
    outputs = [Path(p).resolve() for p in (output, data_output) if p is not None]

    def same_file(left, right):
        return left == right or (left.exists() and right.exists() and left.samefile(right))

    if len(outputs) == 2 and same_file(*outputs):
        raise ValueError("HTML and render JSON must use different paths.")
    if any(same_file(Path(source).resolve(), target) for source in inputs for target in outputs):
        raise ValueError("Keep the internal evidence file separate from generated outputs.")


def check_output_identity(data, output):
    destination = Path(output).resolve()
    if destination.exists():
        previous = validate(read_embedded(destination), "render")
        identity = lambda graph: (graph["snapshot"]["repository"], graph["layer"],
                                  graph["subject"]["id"], graph["subject"]["scope"], graph["language"])
        if identity(previous) != identity(data):
            raise ValueError("The output belongs to another subject, scope, language, or repository. Choose another path.")


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    sub = parser.add_subparsers(dest="action", required=True)
    check = sub.add_parser("validate")
    check.add_argument("input", type=Path)
    check.add_argument("--stage", choices=["internal", "render"], default="internal")
    build = sub.add_parser("render")
    build.add_argument("input", type=Path)
    build.add_argument("--source-root", type=Path, required=True)
    build.add_argument("--output", type=Path, required=True)
    build.add_argument("--data-output", type=Path)
    inspect = sub.add_parser("inspect")
    inspect.add_argument("input", type=Path)
    args = parser.parse_args(argv)
    try:
        if args.action == "inspect":
            data = validate(read_embedded(args.input), "render")
            print(json.dumps(data["regeneration"], ensure_ascii=False, indent=2))
        else:
            original = json.loads(args.input.read_text(encoding="utf-8"))
            if args.action == "validate":
                validate(original, args.stage)
                print(f"Valid {args.stage} graph: {args.input}")
            else:
                check_output_paths(args.output, args.data_output, inputs=[args.input])
                data = prepare(original, args.source_root, args.output)
                check_output_identity(data, args.output)
                output = render(data)
                args.output.parent.mkdir(parents=True, exist_ok=True)
                args.output.write_text(output, encoding="utf-8")
                if args.data_output:
                    args.data_output.parent.mkdir(parents=True, exist_ok=True)
                    args.data_output.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
                print(f"{args.output} ({data['analysis']['status']}; {len(data['warnings'])} warnings)")
    except (OSError, ValueError) as error:
        parser.exit(1, f"s2s: {error}\n")


if __name__ == "__main__":
    main()
