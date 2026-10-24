# Deliver and verify the supplied offline isolation lab

Local ID: LU-12. Depends on: LU-01, LU-02, LU-09.
Proposed initial label: needs-triage.

## Result and scope

Ship the supplied digest-pinned CPython 3.13 Docker image, host launcher, bounded
diagnostics and measured six-probe mechanism. Learners run supplied commands and
do not build isolation infrastructure. This lab runs fixed harmless probes offline;
it does not contain the separate host assistant or execute learner/target code.
LU-15 owns S1 integration. Read the full lab proposal before implementation.

## Acceptance

- [ ] Publish reproducible public fixture/runner, pinned dependencies, actual native
  image digests and hashes, with no credentials or declared volumes. Candidate
  verification targets are Linux amd64 rootless Engine/cgroup v2 and macOS arm64
  Docker Desktop; record exact host/kernel/Engine/Desktop/VM tuples. No tuple is
  currently verified. Other runtimes need explicit future verification.
- [ ] Launcher uses structured subprocess arguments and minimal allowed environment,
  no shell interpolation/provider/proxy inheritance, host mounts, sockets, devices,
  published ports or privileged fallback. Inspect actual mounts/config before start.
  Image acquisition is separate from offline execution; inspect no credential files.
- [ ] Verify UID/GID 65532, read-only root, dropped capabilities, no-new-privileges,
  builtin seccomp, network none, no host IPC, logging disabled and effective ceilings:
  memory 134217728 bytes, swap 0, PIDs 32, CPU quota ratio 0.5. Separate 1 MiB
  noexec/nosuid/nodev tmpfs mounts serve scratch/quota/tmp. Unknown/ignored settings
  fail preflight; no unrestricted or host-execution fallback.
- [ ] allowed-read measures 1–4096 bytes matching public tasks.py. outside-blocked
  requires known existing root-owned mode-0600 marker, nonroot EACCES and zero
  disclosed bytes. Missing file/error alone cannot pass.
- [ ] execution-blocked requires direct execution EACCES from verified noexec scratch
  and a successful interpreter control over the same harmless constant script.
  This demonstrates a narrow direct-execution restriction, not a Python ban.
- [ ] network-blocked requires no-route/loopback-only inspection, NetworkMode none,
  ENETUNREACH for a one-second TCP attempt to 192.0.2.1:443 and zero bytes sent;
  verify absent external IPv6 routing. Timeout/refusal alone is inconclusive.
- [ ] resource-stop writes 32 KiB chunks into fresh quota tmpfs, hard attempt cap
  2 MiB, and requires ENOSPC after exactly 1048576 bytes with clean runner exit.
  Do not substitute crash/OOM/watchdog for the quota observation.
- [ ] approval-declined first has a separate successful disposable receipt control,
  then records explicit decline before action dispatch, with zero action-container
  starts. Duplicate/stale decisions cannot run it. Approval cannot expand permissions.
- [ ] Fresh uniquely tracked container per probe; create/inspect/attach/start/inspect/
  remove only that container. Enforce 10 s execution watchdog, 30 s batch and
  16 KiB output/probe; keep approval waiting outside timers/containers. Timeout/
  overflow/daemon loss preserves cleanup-pending IDs and unavailable evidence.
  Cancellation/restart retries exact cleanup; never run a system-wide prune.
- [ ] Register new immutable released profile IDs only with dated actual validation,
  image/runner/fixture/native/runtime binding and checker/question versions. Keep
  the proposed JSON descriptor disabled/unverified. Do not silently certify it.

## Validation and completion evidence

Run all real probes/controls per released tuple, bad-control/errno negatives,
preflight mismatch, hang/output overflow, daemon disconnect, restart, cancellation,
duplicate approval and cleanup failures. Publish bounded measured receipts and
honest unsupported setups. Supply install/license/offline guidance checked at
release time. No S1 claim from Docker CLI presence, prototype JSON or local checks.
Missing access to a target runtime leaves its verification pending, not passed.

Sources: docs/learning/isolation-lab.md (whole release/config/probe procedure);
docs/learning/isolation-lab-profile.proposed.json;
docs/learning/isolation-lab-environment-observed.json (zero probes observed).
