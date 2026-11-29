#!/usr/bin/env python3
"""Finite intake of the already accepted original diagnostic ZIP; never extract a tree."""
import hashlib
import io
import json
import os
from pathlib import Path
import stat
import sys
import zipfile

ZIP_BYTES = 251351
ZIP_SHA = "5aa3334cc2c440dd19f0c6fd4ff9266dda1de6cba94e60ff8cc43f9063061108"
MEMBERS = {
    "target-lock.yaml": (151996, "121a0dff6707c5e78f4776b95bc94c4c79fb0fa0173c3581e01346469f9b5d15"),
    "restoration-proof.json": (1431, "17959fc2668528fb3c56cb6099bb75bccd827b6a406bc728f2610f1eee4c8ff7"),
    "composed/composition.json": (1394, "502052708e12e564eae633dc051e801d95314ec8887447671a46fc4ee2a4486d"),
    "restoration-proof.json.prepared": (445672, "fbc08ca521f5127b5fa2a751d12c3d00997c4b4a3bd07c1aa20ca75359ed8891"),
    "observation.txt": (255, "14ffc4a8e66f2be9fcaf1c05c78414aa1914c9a00bb6b8f3fdc1e826537f7cae"),
    "controller/package-lock.json": (7612, "8fb0c035063ccce77a4af1182a958d0eb16a0676d6f5afdd966c286b7e2e68de"),
    "consumer.patch": (226791, "561cdbb8" "faf6a7a0" "17db1860" "bc003a5a" "d8b67933" "4f03a5d0" "63e86d9b" "9e306d39"),
    "consumer-changed-files.txt": (196, "35f828b6e10c4021a51c5bfe03819abecd2601513f756f73bb1c59d9c5263951"),
}

def require(condition, message):
    if not condition:
        raise RuntimeError(message)

require(len(sys.argv) == 2, "One fresh operation intake directory is required")
root = Path(sys.argv[1])
require(root.is_absolute() and root.resolve(strict=True) == root, "Canonical existing intake root")
require(root.stat().st_uid == os.geteuid(), "Owned intake root")
run = json.loads((root / "original-run.json").read_text())
artifact = json.loads((root / "original-artifact.json").read_text())
for key, wanted in {
    "id": 46282357548, "run_attempt": 1, "status": "completed", "conclusion": "success",
    "event": "push", "head_branch": "test/ef70-managed-prepare-20261129",
    "head_sha": "41609e03d7a156870e68440824ed606c0195d82b",
    "path": ".github/workflows/ef70-managed-prepare-probe.yml",
}.items():
    require(run.get(key) == wanted, "Original diagnostic run binding: " + key)
for key in ("repository", "head_repository"):
    require(run[key]["id"] == 1333298097, "Original repository identity")
for key, wanted in {
    "id": 15318389095, "name": "ef70-preparation-evidence", "expired": False,
    "size_in_bytes": ZIP_BYTES, "digest": "sha256:" + ZIP_SHA,
}.items():
    require(artifact.get(key) == wanted, "Original artifact binding: " + key)
for key, wanted in {
    "id": 46282357548, "repository_id": 1333298097, "head_repository_id": 1333298097,
    "head_branch": "test/ef70-managed-prepare-20261129",
    "head_sha": "41609e03d7a156870e68440824ed606c0195d82b",
}.items():
    require(artifact["workflow_run"].get(key) == wanted, "Artifact/run binding: " + key)
raw = sys.stdin.buffer.read(ZIP_BYTES + 1)
require(len(raw) == ZIP_BYTES and hashlib.sha256(raw).hexdigest() == ZIP_SHA, "Exact original ZIP")
with (root / "original.zip").open("xb") as output:
    output.write(raw)
with zipfile.ZipFile(io.BytesIO(raw)) as archive:
    infos = archive.infolist()
    require(len(infos) == len(MEMBERS), "Exact original member census")
    require(set(entry.filename for entry in infos) == set(MEMBERS), "Exact original member names")
    for entry in infos:
        length, digest = MEMBERS[entry.filename]
        require(not entry.flag_bits & 1 and not entry.is_dir(), "Unencrypted regular member")
        require(stat.S_ISREG(entry.external_attr >> 16), "Regular original member")
        require(entry.file_size == length, "Bounded original member")
        value = archive.read(entry)
        require(len(value) == length and hashlib.sha256(value).hexdigest() == digest,
                "Original member digest: " + entry.filename)
        if entry.filename in ("restoration-proof.json.prepared", "restoration-proof.json"):
            with (root / entry.filename).open("xb") as output:
                output.write(value)
with (root / "intake.json").open("x") as output:
    json.dump({"schemaVersion": 1, "runId": 46282357548, "attempt": 1,
               "artifactId": 15318389095, "zipSha256": "sha256:" + ZIP_SHA,
               "members": MEMBERS, "scope": "Original diagnostic P and completion; not formal H2/H3 evidence."},
              output, indent=2)
    output.write("\n")
