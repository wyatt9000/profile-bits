"""Offline release archive and atomic promotion tests."""

import importlib.util
import json
import multiprocessing
import os
import re
import shutil
import signal
import subprocess
import sys
import tarfile
import tempfile
import unittest
import zipfile
from contextlib import contextmanager, redirect_stderr, redirect_stdout
from datetime import UTC, datetime, timedelta
from io import BytesIO, StringIO
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch

SCRIPTS = Path(__file__).resolve().parent
RELEASE = "refs/heads/release/v1"
TAG = "refs/tags/v1"
REPOSITORY = "fixture/profile-bits"
SPEC = importlib.util.spec_from_file_location(
    "release_artifact", SCRIPTS / "release-artifact.py"
)
artifact = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(artifact)


def verify_release_fixture(repo, source, destination, data):
    args = SimpleNamespace(
        directory=destination,
        repository=REPOSITORY,
        source=source,
        run="14",
        attempt="2",
    )
    previous = Path.cwd()
    try:
        os.chdir(repo)
        with (
            patch.object(
                artifact,
                "find_artifact",
                return_value={"id": 39, "digest": f"sha256:{artifact.sha256(data)}"},
            ),
            patch.object(artifact, "require_check", return_value="14/2"),
            patch.object(artifact, "api", return_value=data),
            redirect_stdout(StringIO()) as stdout,
            redirect_stderr(StringIO()),
        ):
            artifact.verify(args)
        return stdout.getvalue()
    finally:
        os.chdir(previous)


def verify_at_checkpoint(repo, source, destination, data, checkpoint, connection):
    original_link = Path.hardlink_to
    original_rename = Path.rename

    def pause(name):
        if name == checkpoint:
            connection.send(("paused", name))
            connection.recv()

    def publish_receipt(path, target):
        if path.parent == destination and path.name == "release.tar":
            pause("staged")
        original_link(path, target)
        if path.parent == destination:
            pause(path.name)

    def publish_tree(path, target):
        published = original_rename(path, target)
        if target == destination / "tree":
            pause("tree")
        return published

    with (
        connection,
        patch.object(Path, "hardlink_to", publish_receipt),
        patch.object(Path, "rename", publish_tree),
    ):
        try:
            output = verify_release_fixture(repo, source, destination, data)
        except (OSError, ValueError) as error:
            connection.send((type(error).__name__, str(error)))
        else:
            connection.send(("verified", output))


class WorkflowPolicyTests(unittest.TestCase):
    def test_release_requires_every_unconditional_ci_job(self):
        content = (SCRIPTS.parent / artifact.CI).read_text()
        jobs = re.split(
            r"^  ([\w-]+):\n", content.split("\njobs:\n", 1)[1], flags=re.MULTILINE
        )
        required = set()
        for job_id, body in zip(jobs[1::2], jobs[2::2], strict=True):
            name = re.search(r"^    name: ([^\n]+)", body, re.MULTILINE)
            condition = re.search(r"^    if: ([^\n]+)", body, re.MULTILINE)
            if condition:
                self.assertIn("github.event_name == 'workflow_dispatch'", condition[1])
                continue
            required.add(name[1] if name else job_id)
        self.assertIn("offline consumer smoke", required)
        self.assertEqual(required, artifact.CI_JOBS)

    def test_external_workflow_actions_are_pinned_to_commits(self):
        for name in ("ci", "check-dist", "release", "secrets"):
            path = SCRIPTS.parent / ".github" / "workflows" / f"{name}.yml"
            for action in re.findall(
                r"^\s*uses:\s+([^\s#]+)", path.read_text(), re.MULTILINE
            ):
                if not action.startswith("./"):
                    self.assertRegex(action, r"@[a-f\d]{40}$")


class ResponseBudgetTests(unittest.TestCase):
    def test_reads_exact_budget_and_rejects_any_additional_byte(self):
        command = [sys.executable, "-c", "import sys; sys.stdout.write('ok')"]
        self.assertEqual(artifact.bounded_command_output(command, 2, 5), b"ok")
        with self.assertRaisesRegex(ValueError, "byte limit"):
            artifact.bounded_command_output(command, 1, 5)

    def test_terminates_a_request_that_does_not_complete(self):
        command = [sys.executable, "-c", "import time; time.sleep(20)"]
        with self.assertRaisesRegex(TimeoutError, "deadline"):
            artifact.bounded_command_output(command, 16, 0.1)


class ReleaseTests(unittest.TestCase):
    def setUp(self):
        workspace = tempfile.TemporaryDirectory(prefix="profile-bits-release-test-")
        self.addCleanup(workspace.cleanup)
        self.work = Path(workspace.name)
        self.repo = self.work / "source"
        self.repo.mkdir()
        self.env = {
            **os.environ,
            "GIT_CONFIG_NOSYSTEM": "1",
            "GIT_CONFIG_GLOBAL": "/dev/null",
        }
        self.git("init", "-b", "main")
        self.git("config", "user.name", "Release Fixture")
        self.git("config", "user.email", "release@example.invalid")
        (self.repo / "action").mkdir()
        for path in artifact.ROOT_FILES.values():
            (self.repo / path).write_bytes(f"{path}\n".encode())
        self.git("add", "action.yml", "LICENSE", "action/README.md")
        self.git("commit", "-m", "Fixture main")
        self.source = self.git("rev-parse", "HEAD").stdout.strip()
        self.origin = self.work / "origin.git"
        self.git("init", "--bare", str(self.origin))
        self.git("remote", "add", "origin", str(self.origin))
        self.git("push", "origin", "HEAD:refs/heads/main")

    def command(self, *args, check=True):
        return subprocess.run(
            args,
            cwd=self.repo,
            env=self.env,
            check=check,
            capture_output=True,
            text=True,
        )

    def git(self, *args, **options):
        return self.command("git", *args, **options)

    def publisher(self, *args, **options):
        return self.command(
            "bash", str(self.repo / "scripts/publish-action-tree.sh"), *args, **options
        )

    def promote(self, command, *args, **options):
        return self.command(
            "bash",
            str(SCRIPTS / "promote-action-tree.sh"),
            command,
            self.source,
            *args,
            **options,
        )

    def orphan(self, label):
        tree = self.git("rev-parse", "HEAD^{tree}").stdout.strip()
        return self.git("commit-tree", tree, "-m", label).stdout.strip()

    def ref(self, ref):
        return self.git(
            f"--git-dir={self.origin}", "rev-parse", "--verify", ref, check=False
        ).stdout.strip()

    def ref_pair(self):
        return self.ref(RELEASE), self.ref(TAG)

    def test_stages_then_assembles_parentless_tree_with_raw_bytes_and_mode(self):
        (self.repo / "scripts").mkdir()
        shutil.copyfile(
            SCRIPTS / "publish-action-tree.sh",
            self.repo / "scripts/publish-action-tree.sh",
        )
        dist = self.repo / "dist"
        dist.mkdir()
        executable = dist / "index.js"
        executable.write_bytes(b"raw bytes\r\n")
        executable.chmod(0o755)
        self.git("config", "core.filemode", "false")
        self.git("config", "core.autocrlf", "true")
        staged = self.work / "staged"

        self.publisher("--stage-tree", str(staged))
        orphan = self.publisher("--commit-tree", str(staged)).stdout.strip()

        self.assertEqual(
            self.git("rev-list", "--parents", "-1", orphan).stdout.strip(), orphan
        )
        self.assertEqual(
            self.git("ls-tree", "--name-only", orphan).stdout.split(),
            ["LICENSE", "README.md", "action.yml", "dist"],
        )
        self.assertTrue(
            self.git("ls-tree", orphan, "dist/index.js").stdout.startswith(
                "100755 blob "
            )
        )
        blob = subprocess.check_output(
            ["git", "cat-file", "blob", f"{orphan}:dist/index.js"],
            cwd=self.repo,
            env=self.env,
        )
        self.assertEqual(blob, b"raw bytes\r\n")
        self.assertEqual(self.git("rev-parse", "HEAD").stdout.strip(), self.source)
        self.assertNotEqual(
            self.git("show-ref", "--verify", RELEASE, check=False).returncode, 0
        )

    def test_atomically_creates_and_replaces_both_refs(self):
        first, second = self.orphan("first"), self.orphan("second")
        self.assertEqual(
            self.promote("snapshot").stdout, "release_branch=\nrelease_tag=\n"
        )
        self.promote("promote", first, "", "")
        self.assertEqual(self.ref_pair(), (first, first))
        self.promote("promote", second, first, first)
        self.assertEqual(self.ref_pair(), (second, second))
        self.assertEqual(self.ref("refs/heads/main"), self.source)

    def test_stale_pair_is_rejected(self):
        first, second = self.orphan("first"), self.orphan("second")
        self.promote("promote", first, "", "")
        result = self.promote("promote", second, "", "", check=False)
        self.assertIn("changed after verification", result.stderr)
        self.assertEqual(self.ref_pair(), (first, first))

    def test_split_pair_is_rejected(self):
        first, second = self.orphan("first"), self.orphan("second")
        self.git("push", "origin", f"{first}:{RELEASE}", f"{second}:{TAG}")
        result = self.promote("promote", second, first, second, check=False)
        self.assertIn("are split", result.stderr)
        self.assertEqual(self.ref_pair(), (first, second))

    def test_rejected_tag_leaves_both_refs_unmodified(self):
        first, second = self.orphan("first"), self.orphan("second")
        self.promote("promote", first, "", "")
        hook = self.origin / "hooks/update"
        hook.write_text('#!/bin/sh\n[ "$1" != refs/tags/v1 ]\n')
        hook.chmod(0o755)
        result = self.promote("promote", second, first, first, check=False)
        self.assertNotEqual(result.returncode, 0)
        self.assertIn("hook declined", result.stderr)
        self.assertEqual(self.ref_pair(), (first, first))

    def test_remote_without_atomic_support_leaves_both_refs_unmodified(self):
        self.git(
            f"--git-dir={self.origin}", "config", "receive.advertiseAtomic", "false"
        )
        result = self.promote("promote", self.orphan("new orphan"), "", "", check=False)
        self.assertNotEqual(result.returncode, 0)
        self.assertIn("does not support --atomic", result.stderr)
        self.assertEqual(self.ref_pair(), ("", ""))

    def test_main_drift_and_main_candidate_are_rejected(self):
        orphan = self.orphan("first")
        result = self.promote("promote", self.source, "", "", check=False)
        self.assertIn("at main SHA", result.stderr)
        self.git("commit", "--allow-empty", "-m", "Advance fixture main")
        child = self.git("rev-parse", "HEAD").stdout.strip()
        result = self.promote("promote", child, "", "", check=False)
        self.assertIn("must have no parent", result.stderr)
        self.git("push", "origin", "HEAD:refs/heads/main")
        result = self.promote("promote", orphan, "", "", check=False)
        self.assertIn("main differs", result.stderr)
        self.assertEqual(self.ref_pair(), ("", ""))

    def release_tar(self, extra=None):
        output = BytesIO()
        with tarfile.open(
            fileobj=output, mode="w", format=tarfile.USTAR_FORMAT
        ) as archive:
            for path, source_name in artifact.ROOT_FILES.items():
                archive.add(self.repo / source_name, arcname=path)
            directory = tarfile.TarInfo("dist")
            directory.type = tarfile.DIRTYPE
            archive.addfile(directory)
            index = tarfile.TarInfo("dist/index.js")
            index.mode = 0o755
            index.size = 3
            archive.addfile(index, BytesIO(b"js\n"))
            if extra:
                archive.addfile(extra, BytesIO(b"x") if extra.size else None)
        return output.getvalue()

    def unpack(self, data, **expected):
        previous = Path.cwd()
        try:
            os.chdir(self.repo)
            return artifact.unpack_tree(
                data, self.source, self.work / "unpacked", **expected
            )
        finally:
            os.chdir(previous)

    def test_unpacks_exact_source_with_stable_content_manifest(self):
        manifest, dist_bytes = self.unpack(self.release_tar())
        self.assertEqual(dist_bytes, 3)
        self.assertEqual(
            [entry["path"] for entry in manifest],
            ["LICENSE", "README.md", "action.yml", "dist/index.js"],
        )
        self.assertEqual(
            manifest[-1],
            {
                "path": "dist/index.js",
                "mode": "100755",
                "bytes": 3,
                "sha256": artifact.sha256(b"js\n"),
            },
        )
        self.assertEqual(
            (self.work / "unpacked/dist/index.js").stat().st_mode & 0o777, 0o755
        )

    def test_failed_tree_verification_leaves_no_destination_and_can_retry(self):
        data = self.release_tar()
        with self.assertRaisesRegex(ValueError, "manifest digest mismatch"):
            self.unpack(data, manifest_digest="0" * 64)
        self.assertFalse((self.work / "unpacked").exists())
        with self.assertRaisesRegex(ValueError, "tree sizes do not match"):
            self.unpack(data, expected_sizes=(3, 4))
        self.assertFalse((self.work / "unpacked").exists())

        action_readme = self.repo / "action/README.md"
        action_readme.write_bytes(b"Different README\n")
        with self.assertRaisesRegex(
            ValueError, "README.md does not match exact source"
        ):
            self.unpack(self.release_tar())
        self.assertFalse((self.work / "unpacked").exists())
        self.assertFalse(list(self.work.glob(".release-tree-*")))
        self.assertEqual(self.unpack(data)[1], 3)

    def test_rejects_unsafe_and_duplicate_tar_entries(self):
        path_or_link = [
            tarfile.TarInfo("../unexpected"),
            tarfile.TarInfo("dist/index.js"),
            tarfile.TarInfo("/unexpected"),
            tarfile.TarInfo("dist/health"),
        ]
        path_or_link[-1].type = tarfile.SYMTYPE
        path_or_link[-1].linkname = "../action.yml"
        for info in path_or_link:
            with self.subTest(info=info.name):
                with self.assertRaises(ValueError):
                    self.unpack(self.release_tar(info))
                self.assertFalse((self.work / "unpacked").exists())
        with self.assertRaisesRegex(ValueError, "end marker"):
            self.unpack(self.release_tar() + self.release_tar())
        self.assertFalse((self.work / "unpacked").exists())

    def release_zip(self, provenance_changes=None, extra_entry=False):
        archive = self.release_tar()
        provenance = {
            "version": 1,
            "repository": REPOSITORY,
            "workflow": artifact.CHECK_DIST,
            "job": "check-dist",
            "source_sha": self.source,
            "run_id": "14",
            "run_attempt": "2",
            "archive_sha256": artifact.sha256(archive),
            "dist_bytes": 3,
            "tree_bytes": 3
            + sum(
                (self.repo / path).stat().st_size
                for path in artifact.ROOT_FILES.values()
            ),
        }
        provenance.update(provenance_changes or {})
        output = BytesIO()
        with zipfile.ZipFile(output, "w") as zipped:
            zipped.writestr("release.tar", archive)
            zipped.writestr("provenance.json", json.dumps(provenance))
            if extra_entry:
                zipped.writestr("unexpected", "bytes")
        return output.getvalue()

    def verify_release(self, destination):
        return verify_release_fixture(
            self.repo, self.source, destination, self.release_zip()
        )

    @contextmanager
    def paused_verifier(self, destination, checkpoint):
        context = multiprocessing.get_context("spawn")
        parent, child = context.Pipe()
        with parent, child:
            process = context.Process(
                target=verify_at_checkpoint,
                args=(
                    self.repo,
                    self.source,
                    destination,
                    self.release_zip(),
                    checkpoint,
                    child,
                ),
            )
            process.start()
            child.close()
            try:
                self.assertTrue(parent.poll(15), f"verifier did not reach {checkpoint}")
                self.assertEqual(parent.recv(), ("paused", checkpoint))
                yield process, parent
            finally:
                if process.is_alive():
                    process.kill()
                process.join(10)
                process.close()

    def resume_verifier(self, process, connection):
        connection.send(None)
        self.assertTrue(connection.poll(15), "verifier did not finish after resuming")
        result = connection.recv()
        process.join(10)
        self.assertEqual(process.exitcode, 0)
        return result

    def test_verify_process_kill_preserves_ready_tree_and_supports_safe_retry(self):
        reference = self.work / "expected-verification"
        reference.mkdir()
        outputs = dict(
            line.split("=", 1) for line in self.verify_release(reference).splitlines()
        )
        checkpoints = {
            "staged": (),
            "release.tar": ("release.tar",),
            "manifest.json": ("release.tar", "manifest.json"),
            "tree": ("release.tar", "manifest.json", "tree"),
        }
        for checkpoint, expected in checkpoints.items():
            with self.subTest(checkpoint=checkpoint):
                destination = self.work / f"killed-{checkpoint}"
                destination.mkdir()
                with self.paused_verifier(destination, checkpoint) as (process, _):
                    process.kill()
                    process.join(10)
                    self.assertEqual(process.exitcode, -signal.SIGKILL)

                scratch = list(destination.glob(".release-verify-*"))
                self.assertEqual(len(scratch), 1)
                self.assertEqual(
                    {path.name for path in destination.iterdir()} - {scratch[0].name},
                    set(expected),
                )
                for receipt, digest in (
                    ("release.tar", "archive_sha256"),
                    ("manifest.json", "manifest_sha256"),
                ):
                    if receipt in expected:
                        self.assertEqual(
                            artifact.sha256((destination / receipt).read_bytes()),
                            outputs[digest],
                        )
                if "tree" in expected:
                    manifest = json.loads((destination / "manifest.json").read_bytes())
                    for entry in manifest:
                        output = destination / "tree" / entry["path"]
                        self.assertEqual(
                            artifact.sha256(output.read_bytes()), entry["sha256"]
                        )

                if expected:
                    with self.assertRaisesRegex(
                        ValueError, "receipt destination already exists"
                    ):
                        self.verify_release(destination)
                    retry = self.work / f"retry-{checkpoint}"
                    retry.mkdir()
                else:
                    retry = destination
                self.assertIn(
                    f"manifest_sha256={outputs['manifest_sha256']}\n",
                    self.verify_release(retry),
                )
                self.assertEqual((retry / "tree/dist/index.js").read_bytes(), b"js\n")
                self.assertTrue(
                    scratch[0].is_dir(), "retry removed another attempt's scratch"
                )

    def test_overlapping_verifier_attempts_preserve_completed_outputs(self):
        destination = self.work / "overlap"
        destination.mkdir()
        with self.paused_verifier(destination, "staged") as (process, connection):
            self.verify_release(destination)
            published = {
                path: (destination / path).read_bytes()
                for path in ("release.tar", "manifest.json", "tree/dist/index.js")
            }
            outcome, _ = self.resume_verifier(process, connection)
        self.assertEqual(outcome, "FileExistsError")
        self.assertFalse(list(destination.glob(".release-verify-*")))
        for path, data in published.items():
            self.assertEqual((destination / path).read_bytes(), data)

    def test_verify_preserves_late_file_empty_directory_and_symlink_at_tree(self):
        for kind in ("file", "directory", "symlink"):
            with self.subTest(kind=kind):
                destination = self.work / kind
                destination.mkdir()
                tree = destination / "tree"
                with self.paused_verifier(destination, "manifest.json") as (
                    process,
                    connection,
                ):
                    if kind == "file":
                        tree.write_bytes(b"foreign file")
                    elif kind == "directory":
                        tree.mkdir()
                    else:
                        tree.symlink_to("foreign-target")
                    before = tree.lstat()
                    outcome, error = self.resume_verifier(process, connection)
                self.assertEqual(outcome, "ValueError")
                self.assertIn("release tree destination already exists", error)
                self.assertEqual(list(destination.iterdir()), [tree])
                self.assertTrue(os.path.samestat(before, tree.lstat()))

    def test_verify_receipt_write_failure_preserves_destination_and_allows_retry(self):
        destination = self.work / "verified"
        destination.mkdir()
        retained = destination / "keep.txt"
        retained.write_bytes(b"existing bytes")
        original_open = Path.open

        def fail_manifest_write(path, mode="r", *args, **kwargs):
            if path.name == "manifest.json" and mode in {"wb", "xb"}:
                with original_open(path, mode, *args, **kwargs) as output:
                    output.write(b"incomplete receipt")
                raise OSError("fixture receipt write failed")
            return original_open(path, mode, *args, **kwargs)

        with (
            patch.object(Path, "open", fail_manifest_write),
            self.assertRaisesRegex(OSError, "receipt write failed"),
        ):
            self.verify_release(destination)

        self.assertEqual(list(destination.iterdir()), [retained])
        outputs = dict(
            line.split("=", 1) for line in self.verify_release(destination).splitlines()
        )
        self.assertEqual(outputs["producer_artifact"], "39")
        for filename, output in (
            ("release.tar", "archive_sha256"),
            ("manifest.json", "manifest_sha256"),
        ):
            self.assertEqual(
                artifact.sha256((destination / filename).read_bytes()), outputs[output]
            )
        self.assertEqual((destination / "tree/dist/index.js").read_bytes(), b"js\n")
        self.assertEqual(retained.read_bytes(), b"existing bytes")

    def test_verify_rolls_back_installed_receipts_if_tree_promotion_fails(self):
        destination = self.work / "verified"
        destination.mkdir()
        concurrent_tree = destination / "tree"
        existing = concurrent_tree / "keep.txt"
        original_rename = Path.rename

        def fail_publication(path, target):
            if target == concurrent_tree:
                self.assertTrue((destination / "release.tar").is_file())
                self.assertTrue((destination / "manifest.json").is_file())
                self.assertFalse(target.exists())
                target.mkdir()
                existing.write_bytes(b"other publisher tree bytes")
            return original_rename(path, target)

        with (
            patch.object(Path, "rename", fail_publication),
            self.assertRaises(OSError),
        ):
            self.verify_release(destination)
        self.assertEqual(list(destination.iterdir()), [concurrent_tree])
        self.assertEqual(existing.read_bytes(), b"other publisher tree bytes")

    def test_verify_preserves_a_receipt_created_during_publication(self):
        destination = self.work / "verified"
        destination.mkdir()
        concurrent = destination / "manifest.json"
        original_link = Path.hardlink_to

        def create_receipt(path, target):
            if path == concurrent:
                path.write_bytes(b"other publisher bytes")
            return original_link(path, target)

        with (
            patch.object(Path, "hardlink_to", create_receipt),
            self.assertRaises(FileExistsError),
        ):
            self.verify_release(destination)

        self.assertEqual(list(destination.iterdir()), [concurrent])
        self.assertEqual(concurrent.read_bytes(), b"other publisher bytes")

    def test_verify_rollback_preserves_a_receipt_replaced_by_another_writer(self):
        original_link = Path.hardlink_to
        for kind in ("file", "symlink"):
            with self.subTest(kind=kind):
                destination = self.work / kind
                destination.mkdir()
                receipt = destination / "release.tar"
                replacement = destination / "replacement"

                def replace_receipt(
                    path, target, *, kind=kind, replacement=replacement, receipt=receipt
                ):
                    if path.name == "manifest.json":
                        if kind == "file":
                            replacement.write_bytes(b"other publisher bytes")
                        else:
                            replacement.symlink_to(target.with_name(receipt.name))
                        replacement.replace(receipt)
                        raise OSError("fixture second receipt publication failed")
                    return original_link(path, target)

                with (
                    patch.object(Path, "hardlink_to", replace_receipt),
                    self.assertRaisesRegex(
                        OSError, "second receipt publication failed"
                    ),
                ):
                    self.verify_release(destination)

                self.assertEqual(list(destination.iterdir()), [receipt])
                if kind == "file":
                    self.assertEqual(receipt.read_bytes(), b"other publisher bytes")
                else:
                    self.assertTrue(receipt.is_symlink())

    def test_binds_zip_tar_and_provenance_identity(self):
        def read(data, digest=None):
            return artifact.read_artifact(
                data,
                digest or f"sha256:{artifact.sha256(data)}",
                REPOSITORY,
                self.source,
                "14",
                "2",
            )

        archive, provenance = read(self.release_zip())
        self.assertEqual(artifact.sha256(archive), provenance["archive_sha256"])
        with self.assertRaisesRegex(ValueError, "artifact digest mismatch"):
            read(self.release_zip(), f"sha256:{'0' * 64}")
        with self.assertRaisesRegex(ValueError, "tar digest mismatch"):
            read(self.release_zip({"archive_sha256": "0" * 64}))
        with self.assertRaisesRegex(ValueError, "provenance mismatch"):
            read(self.release_zip({"run_attempt": "1"}))
        with self.assertRaisesRegex(ValueError, "unexpected artifact ZIP entries"):
            read(self.release_zip(extra_entry=True))

    def test_binds_github_selected_artifact_to_trusted_push_and_attempt(self):
        repo = {"id": 35, "full_name": REPOSITORY}
        run = {
            "id": 14,
            "run_attempt": 2,
            "repository": repo,
            "head_repository": repo,
            "event": "push",
            "head_branch": "main",
            "path": f"{artifact.CHECK_DIST}@main",
            "head_sha": self.source,
            "workflow_id": 73,
            "status": "completed",
            "conclusion": "success",
        }
        job = {
            "name": "check-dist",
            "run_id": 14,
            "head_sha": self.source,
            "status": "completed",
            "conclusion": "success",
        }
        selected = {
            "id": 39,
            "size_in_bytes": 1024,
            "expired": False,
            "expires_at": (datetime.now(UTC) + timedelta(days=1)).isoformat(),
            "name": f"profile-bits-action-{self.source}-14-2",
            "workflow_run": {
                "id": 14,
                "repository_id": 35,
                "head_repository_id": 35,
                "head_branch": "main",
                "head_sha": self.source,
            },
        }
        responses = {
            "runs/14": run,
            "workflows/check-dist.yml": {"path": artifact.CHECK_DIST, "id": 73},
            "runs/14/attempts/2/jobs": {"total_count": 1, "jobs": [job]},
            "runs/14/artifacts": {"total_count": 1, "artifacts": [selected]},
        }
        with patch.object(
            artifact, "metadata", side_effect=lambda _, path, **kw: responses[path]
        ):
            self.assertEqual(
                artifact.find_artifact(REPOSITORY, self.source, "14", "2"), selected
            )
            with self.assertRaisesRegex(ValueError, "exact main push"):
                artifact.find_artifact("unexpected/profile-bits", self.source, "14", "2")
            stale = f"unexpected-action-{self.source}-14-2"
            with patch.dict(selected, {"name": stale}):
                with self.assertRaisesRegex(ValueError, "artifact identity"):
                    artifact.find_artifact(REPOSITORY, self.source, "14", "2")
            selected["size_in_bytes"] = artifact.ARCHIVE_LIMIT + 1
            with self.assertRaisesRegex(ValueError, "download budget"):
                artifact.find_artifact(REPOSITORY, self.source, "14", "2")
            selected["size_in_bytes"] = 1024
            selected["expired"] = True
            with self.assertRaisesRegex(ValueError, "expiration"):
                artifact.find_artifact(REPOSITORY, self.source, "14", "2")
            run["event"] = "pull_request"
            with self.assertRaisesRegex(ValueError, "exact main push"):
                artifact.find_artifact(REPOSITORY, self.source, "14", "2")


if __name__ == "__main__":
    unittest.main()
