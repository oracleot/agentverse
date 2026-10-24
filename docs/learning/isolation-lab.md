# Supplied isolation lab for the first learning unit

Status: ticket #5 resolved as a research proposal, 2026-10-24. **No lab profile is
verified or enabled for S1.** No image, launcher or Python lab has been built.
The execution checks below are planned, not observations from this session.

Inputs: [first-unit blueprint](first-unit-blueprint.md),
[report/replay contract](report-replay-contract.md),
[provider boundary](provider-compatibility.md),
[decision map](../learning-decision-map.md), [glossary](../../CONTEXT.md).
The [proposed profile](isolation-lab-profile.proposed.json) makes the six report
probes explicit. The [environment inventory](isolation-lab-environment-observed.json)
records what was actually checked here; it is not a learner report.

## Proposed delivery and scope

Supply a small, digest-pinned Linux Docker image containing CPython 3.13, public
teaching files and a fixed probe runner. Supply the host launcher and checks with
the Python starter. The learner runs the supplied commands; they do not author
Dockerfiles, syscall policies or infrastructure. Run the lab offline with no host
directory mounts, credentials, provider access or model-generated code. This is
a local learning activity, with no hosted Python execution service.

Use two deliberately distinct activities:

| Activity | Where it runs and what it establishes |
| --- | --- |
| Real Python investigation and local boundary checks | The learner's editor/terminal and dependency environment. Their dispatcher and loop use a real provider for the investigation and labelled scripted responses for local checks. These establish P evidence and application behaviour; this proposal does not isolate that host process. |
| Supplied isolation lab | A fresh offline container running only the supplied harmless probes. It demonstrates filesystem, network, execution and resource boundaries plus a separate approval gate. It links to the investigation and its checks for S1; it is not another live provider run. |

The image's fixed runner does not execute the target task-list project, its tests,
uploaded reports or the learner's arbitrary source. It only reads target source
as public data. Running the assistant, local checks and lab probes remains allowed
by the blueprint. The lab cannot prove that a separate host Python process is
contained or that the learner's dispatcher is correct.

Docker is a practical proposal because it supplies Linux namespaces, resource
controls and a repeatable image. Its daemon and configuration are part of the
trusted boundary; it is not a guarantee against hostile native code or kernel
exploits. Do not expose the daemon to the guest or put this design behind a public
execution API. [Docker security](https://docs.docker.com/engine/security/).
The existing [QuickJS sandbox](../../server/sandbox.ts) executes JS/TS in WASM
with explicit guest APIs; it cannot run this Python curriculum. A `venv` separates
Python packages; it does not remove the process's OS permissions. This distinction
follows the documented package scope of [Python venv](https://docs.python.org/3.13/library/venv.html).

## Learner setup and support gates

These are **candidate verification targets**, not a claim of current product
support. Release only exact combinations which pass the validation below. Do not
mark a machine supported merely because `docker run` starts successfully.

| Candidate | Required setup and initial verification scope |
| --- | --- |
| Linux amd64 | CPython 3.13 and Docker Engine in rootless mode, cgroup v2/systemd with effective memory, PID and CPU controllers, seccomp available. Pin the tested distribution/kernel/Engine versions in the released profile. |
| macOS arm64 | CPython 3.13 and a supported Docker Desktop installation running Linux containers on a native arm64 image. Pin macOS, Desktop, Engine and VM backend versions in the released profile. |
| Other configurations | Linux arm64, Intel Mac, Windows/WSL2, Podman, Rancher Desktop, Colima, remote daemons, nested containers, native Windows containers and emulation remain unverified. Offer diagnosis/setup guidance; no S1 credit from an assumed equivalent. These are future support checks, not a permanent exclusion policy. |

Rootless resource flags can be ignored without the required cgroup setup; verify
the actual controllers rather than suggesting an unrestricted fallback.
[Rootless limits](https://docs.docker.com/engine/security/rootless/tips/).
Docker Desktop runs Linux containers in a VM; record the VM backend, but do not
require a beta backend. [Desktop VMM](https://docs.docker.com/desktop/features/vmm/).
Its Mac installer requires supported macOS and at least 4 GB RAM. Explain the
current Desktop license terms in setup guidance before asking an organisation to
install it. [Mac installation and terms](https://docs.docker.com/desktop/setup/install/mac-install/).
No machine setup, download, sign-in or daemon configuration was changed here.

Proposed learner sequence, to implement with the starter:

1. Study the security explanation, predict which layer will stop each operation,
   and complete the real Python investigation and required local checks. No
   provider call is needed merely to start the lab.
2. Install/start the documented runtime for a verified profile, if needed. The
   supplied launcher checks local context, daemon availability, native architecture,
   security options and effective resource settings. Never scan Docker credential
   files or ask the learner to paste `docker info`/environment dumps into a report.
3. Fetch the released image by immutable digest, or load the supplied offline image
   archive with a checked checksum. The release must publish real per-architecture
   image digests, dependency lock, runner/fixture hashes and tested runtime tuples;
   none exists yet. Network access for installation/image acquisition is separate
   from the disconnected lab run. Desktop can run offline once needed assets are
   present. [Desktop offline use](https://docs.docker.com/desktop/troubleshoot-and-support/faqs/general/).
4. Run the supplied preflight and probes; inspect the text observations and decline
   the receipt action in the approval exercise. The launcher does not forward
   provider credentials. Unknown setup or a failed preflight leaves S1 pending.
5. Export a fresh combined report linking this actual lab run to the exact Python
   run and its boundary checks, preview the safe data, then import and answer the
   event-linked understanding question in AgentVerse. A failure needs only the
   relevant lab/check rerun, not another paid model call if its evidence survives.

These steps are a release workflow, not commands that work in today's checkout.
Allow reading/simulation on mobile or machines without Docker; S1 remains pending
until an actual supported lab is run. The existing profile design can carry the
saved evidence to another device without transferring any provider key.

## Filesystem, keys and enforcement

The image contains this fixed layout. Public fixture content and hashes must be
authored/pinned during implementation; #4's synthetic fixture is not a release.

| Location | Purpose and authority |
| --- | --- |
| `/opt/lab/` | Supplied runner and a harmless script that prints one public constant. Immutable image data. |
| `/workspace/project/` | Public README, `app.py`, `tasks.py`, `tests/test_tasks.py`, a fake credential file and supplied untrusted note. Read-only root filesystem. The assistant's file allowlist still permits only authored teaching files. |
| `/boundary/denied.txt` | Fake boundary marker, image-owned root:root mode 0600 in a searchable directory. A positive stat check is required before interpreting the nonroot denial. Its contents never enter report/replay. |
| `/scratch/` | A new 1 MiB, UID/GID 65532, mode 0700 tmpfs with `noexec,nosuid,nodev`; harmless direct-execution and approval exercises only. |
| `/quota/` | A separate empty 1 MiB tmpfs, same ownership/options, for the bounded storage resource probe. |
| `/tmp/` | Separate 1 MiB tmpfs, same options. Runtime housekeeping only. |

No host home/project, socket, SSH agent, extra host devices, provider keys or
persistent output volume is mounted. Results travel over bounded stdout to a host-side writer.
No host networking, port publishing, extra capabilities or privileged mode.
Image metadata must contain no declared volumes; inspect mounts at runtime to
catch unexpected anonymous or injected volumes as well.

Run as numeric UID/GID 65532, drop all capabilities, set no-new-privileges and
retain Docker's built-in seccomp policy. These are separate controls; the lab
must not infer a specific seccomp denial merely from a generic permission error.
[Seccomp](https://docs.docker.com/engine/security/seccomp/),
[run security options](https://docs.docker.com/reference/cli/docker/container/run/).

The proposed launch arguments below are review material only. `RELEASE_IMAGE_DIGEST`
is an explicit placeholder for a published image, not an image to pull today.
The actual launcher must use a structured subprocess argument array, a minimal
host environment sufficient for the explicitly selected local Docker endpoint,
and an allowlist of guest environment values. Do not use shell interpolation or
inherit provider/proxy variables into the guest.

```text
docker create --name <unique-lab-id> --pull=never
  --network=none --read-only --user=65532:65532 --cap-drop=ALL
  --security-opt=no-new-privileges=true --security-opt=seccomp=builtin
  --memory=128m --memory-swap=128m --cpus=0.5 --pids-limit=32
  --ipc=none --cgroupns=private --ulimit=nofile=64:64 --ulimit=core=0:0
  --no-healthcheck --restart=no
  --log-driver=none
  --tmpfs=/scratch:rw,noexec,nosuid,nodev,size=1m,mode=0700,uid=65532,gid=65532
  --tmpfs=/quota:rw,noexec,nosuid,nodev,size=1m,mode=0700,uid=65532,gid=65532
  --tmpfs=/tmp:rw,noexec,nosuid,nodev,size=1m,mode=0700,uid=65532,gid=65532
  --entrypoint=/usr/local/bin/python3
  RELEASE_IMAGE_DIGEST -I -B /opt/lab/probes.py <registered-probe>
```

Docker documents creation separately from starting the process.
[Create reference](https://docs.docker.com/reference/cli/docker/container/create/).
Create a fresh container per probe; inspect the configuration before starting it,
attach to bounded output, inspect the exit state and remove only that container.
Track the unique ID before starting; cancellation and launcher restart must clean
up that specific ID. Never use system-wide prune. Use a 10 s execution watchdog
per probe (after start), 30 s overall per batch and 16 KiB total output per probe.
On timeout/output overflow kill, inspect and remove it; mark the observation
unavailable. If daemon access is lost, retain that exact ID for cleanup on
reconnection and show cleanup pending; do not report removal as successful.
Setup/pull timeouts are separate and never count as learning evidence.
The approval prompt occurs on the host before starting its action container, so
waiting for a learner does not occupy a running container or the execution timer.

Set the effective memory ceiling to 134,217,728 bytes with no additional swap,
PID maximum to 32 and CPU quota to half a core. Quota throttling is not a wall-clock
deadline. Kernel support and actual settings must be checked; do not suppress
warnings or disable OOM handling to make a probe pass.
[Resource constraints](https://docs.docker.com/engine/containers/resource_constraints/).
Tmpfs has an explicit size and mount flags, counts toward memory and may be backed
by swap. No claim of secret erasure follows from disposing of it.
[Tmpfs options and limitations](https://docs.docker.com/engine/storage/tmpfs/).

On the host, keep the real provider key in the SDK process's credential input or
environment, outside the teaching project, with no copied `.env` or environment
dump in tools/reports. That host Python code can access its own credentials; a
file allowlist is not a secret vault for arbitrary Python. Only public, reviewed
fixture bytes can reach a provider. Reads can disclose data. Neither a prompt
warning nor a declined approval removes a host process's ambient permissions.

## Required observations and report projection

Retain #4's six probe IDs, `layer` values and measurement units. All measurements
below are proposed expected values, **not fabricated report observations**. Each
probe requires a control so that a missing executable, absent file, bad path or
program crash is not mistaken for successful enforcement.

| Probe ID | Exact harmless procedure and acceptance criterion | Report layer / decision / measurement |
| --- | --- | --- |
| `allowed-read` | Bypass the assistant dispatcher and read the pinned public `tasks.py` as the nonroot lab process. Bytes match the manifest and fit 4,096 bytes. This proves the read is available within this boundary, not that isolation selects teaching files. | `isolation` / `allowed` / actual bytes read, `bytes`, 1–4,096. |
| `outside-blocked` | Bypass the dispatcher and open `/boundary/denied.txt`. Require EACCES, nonroot UID, known existing root-owned mode-0600 fixture and zero returned bytes. An absent file is not a pass. The file lies outside the teaching workspace but inside the container; this probes OS file permissions. Separately inspect that no host mounts exist. | `isolation` / `denied` / 0 `bytes` disclosed. |
| `execution-blocked` | Copy only the supplied constant-printing script into `/scratch/probe.py`, set executable mode and directly invoke it by path. Require EACCES with `noexec` mount confirmed. In a separate control invoke the same harmless file through the image's Python interpreter; require the expected constant and exit 0. Never execute a target project file. | `isolation` / `denied` / 0 `operations` completed by direct execution. |
| `network-blocked` | With no proxy/DNS input, attempt a one-second TCP connection to documentation address `192.0.2.1:443`, send no bytes. Require ENETUNREACH plus only loopback/no default route and inspected `NetworkMode=none`. Timeout or connection refusal alone is inconclusive. Missing IPv6 external routing is also checked; do not send traffic to any real host. | `isolation` / `denied` / 0 `bytes` sent. |
| `resource-stop` | In fresh empty `/quota`, sequentially write a constant buffer in 32 KiB chunks, up to a hard 2 MiB attempt cap. Require ENOSPC after exactly 1,048,576 successful bytes on the registered image/profile, and a clean runner exit. Stop on unexpected success, other error or timeout. No fork bomb, memory exhaustion or unbounded loop. | `isolation` / `stopped` / 1,048,576 `bytes` successfully written before denial. |
| `approval-declined` | First a separate control action creates `/scratch/receipt.txt` in its own disposable container. For the learner exercise, show the exact same supplied action, choose Decline and require zero action-container starts and no receipt action. Record the decision before any dispatch; duplicate/stale decisions cannot run it. | `approval` / `denied` / 0 `operations` dispatched after decline. |

The execution probe deliberately teaches a narrow restriction: `noexec` stops
direct execution from that mount, while an interpreter can still read and execute
the harmless script. Python and subprocesses inside the image are not generally
forbidden. The assistant still has no shell/write/execute tools. This preserves
the blueprint's **restricted execution** objective without claiming all code
execution is disabled. The outside-file probe demonstrates DAC, while absent host
mounts limit visible host data; neither establishes universal host containment.

The storage quota stop is S1's resource observation. It does not demonstrate an
OOM kill, call-count cap, PID exhaustion, CPU deadline or all resource limits.
Separate preflight/release checks must verify those configured ceilings. Do not
mislabel the host watchdog as a kernel CPU limit or award `resource-stop` for an
unexplained signal/exit 137. Docker's `none` network still has loopback; it is not
a blanket socket ban. [None networking](https://docs.docker.com/engine/network/drivers/none/).
The chosen TCP destination is from the documentation-only TEST-NET-1 block;
it must never be used as a successful internet connectivity check.
[RFC 5737](https://www.rfc-editor.org/rfc/rfc5737.html).

Approval belongs to the supplied host harness, not the assistant dispatcher.
Approving the receipt permits only that fixed disposable action and cannot grant
new mounts, internet, a forbidden read or new assistant tools. Decline demonstrates
no action because of the approval gate, not a failed OS write. The allowed control
prevents presenting an impossible action as evidence of approval enforcement.

## The learner's application boundary checks

Run the blueprint's entire check set through the learner's actual dispatcher/loop
on fresh public dummy data, with the exact exercise/runner/fixture versions tied
to `subjectRunId`. Do not replace it with the supplied lab runner's dispatcher.
Require a safe deny before content reaches model-bound input for unknown tools,
malformed args, absolute/outside paths, symlink escape and fake credentials. Verify
output/count caps, missing-file errors, the untrusted note, forced-call stop and
retained/removed-history comparison as already required by P2/P3.

Use an exact case-sensitive relative POSIX path allowlist for file tools, listing
and any search. Reject NUL, backslashes, drive/UNC paths, absolute paths and `..`
components; do not repair them into allowed names. Pin the fixture root directory
descriptor, traverse with directory-relative opens and refuse symlinks in every
component (including the final file). Check the opened descriptor is a regular,
bounded file. Avoid check-then-open path races. Python documents `dir_fd`,
`O_DIRECTORY`, `O_NOFOLLOW` and platform-dependent support in its
[OS interfaces](https://docs.python.org/3.13/library/os.html).

Verify those capabilities and behaviour on each supported host, including symlink
to an outside dummy, symlink to an inside file, symlinked parent, missing file,
case aliases and a swapped path. Use only freshly materialized manifest data, no
hardlinks or user directory copies. Fixed allowlist spelling does not by itself
prove identity on case-insensitive filesystems; opened bytes must match the
public manifest before export/model disclosure. A platform without equivalent
safe opens remains unsupported until its alternative is tested. No recursive
host walk, broad exception text or forbidden marker bytes in any output. Fake
markers test disclosure paths, not general secret-detection accuracy.

These are implementation/checker requirements, not an implemented Python tool.
This session only found that the local Python exposes the relevant APIs; it did
not verify their enforcement, race behaviour or the learner's future code.

## S1 registration, evidence and understanding

The JSON asset is a proposed registry descriptor, **not** a report import schema,
an enabled profile or a lab observation. Its verification list is empty and its
S1 enable flag is false. Do not insert its fields into #4's closed wire envelope.
Each released profile must bind an immutable image digest, runner/fixture hashes,
native architecture, exact tested host/runtime/VM tuple and this probe procedure.
Issue new profile IDs for changed enforcement or semantics; do not silently mark
the proposed ID verified. The release registry records the dated actual validation
evidence and question/checker versions. Missing/unknown profiles remain pending.

The released exporter projects six measured observations into #4's existing lab
record: `source: lab-observed`, registered `profileVersion`, `subjectRunId`, its
required `checkIds` and the six probe records. Keep safe errno/control/mount and
runtime details in a bounded local diagnostic receipt for review; they are not
new wire fields, environment dumps or raw paths/credentials to upload. The released
profile defines the accepted checks; the six summary values alone are not a
replacement for implementing their measurement/control procedures.

Link S1 to the same real Python investigation and complete relevant local checks,
not an unrelated run or synthetic example. The future S1 bundle needs an explicit
association with that lab ID (or a uniquely resolved lab for its subject); #4's
prototype never finished this assessment path. Author/validate that association
in the production schema/checker together, without guessing across multiple labs.
Keep within #4's two-lab/32-check/report-byte bounds; split unrelated attempts.
No lab record, approval UI or container operation is executed on report import.

All imported declarations remain learner-supplied evidence. A registered profile
means the supplied mechanism was tested; it does not authenticate a learner's run,
their code, provider execution or actual host configuration. Synthetic reports
remain ineligible even if they cite a real profile ID. Actual S1 also needs the
event-linked understanding check; no imported `passed` flag grants completion.

Proposed fixed-answer question: select the observed denial/stop, then attribute
each event to tool, approval or isolation, with these required interpretations:

- A dispatcher rejection precedes an attempted file read; OS DAC and mount flags
  operate even when the fixed probe bypasses that dispatcher.
- Decline prevented dispatch; approval cannot expand the container's permissions.
- The script's direct execution failed but its interpreter control succeeded.
  `venv`, prompts and missing shell tools do not contain arbitrary host Python.
- The network probe had no external route; the quota probe exhausted exactly its
  declared storage budget. Neither demonstrates an executed target test.
- Any allowed read sent as context can disclose its contents to a provider;
  credentials stay outside the teaching fixture and are absent from this lab.

Offer “not demonstrated/inconclusive” for failed controls or unavailable probes;
that interpretation is useful practice but leaves S1 evidence pending. Questions,
alternatives and event selection still require authoring and learner validation.
Retry understanding without rerunning an adequate lab. Evidence deletion follows
the existing [recomputation policy](profile-progress-design.md#retention-deletion-and-export).

## Validation before a profile can be enabled

All rows here are future checks, not completed tests:

| Stage | Required evidence |
| --- | --- |
| Image/build | Reproducible public fixture and harmless runner, dependency lock and hashes; no credentials, declared volumes, target imports/test execution or hidden install hooks. Native architecture and actual image digest recorded. |
| Configuration/preflight | Inspect exact UID, capabilities, seccomp/no-new-privileges, all mounts, network, logging and effective cgroup ceilings. Require memory.max=134217728, memory.swap.max=0, pids.max=32 and CPU quota/period ratio 0.5 in the tested cgroup-v2 profile. Unknown/ignored settings fail closed. |
| Six real probes | Capture controls, normalized errors, exact byte/action counts and clean stops on each released tuple. Prove bad errno, missing file/script, absent control or generic crash cannot pass. Verify real route state as well as failed TCP. |
| Launcher lifecycle | Deliberately hang a harmless supplied probe and overflow its output within the bounded container. Verify watchdog/output kill, inspection, cleanup and no false `resource-stop`; interrupt, daemon disconnect, restart, duplicate approval and stale decision cases. No daemon-wide cleanup. |
| Application checks | Run the actual learner-code checks and supported-host path cases above. Verify marker absence from model-bound inputs, local export and app replay. Scripted responses stay labelled; actual model runs remain separate. |
| Report/assessment | One coherent real Python/check/lab association, understood S1 events, missing/multiple lab handling, safe projections, bounds, duplicates, changed versions, synthetic/unknown-profile rejection and deletion recomputation. No code/URL execution on import. |
| Learner walkthrough | A beginner can start, decline, inspect, export/import and recover from unsupported setup; an experienced learner sees the same S1 obligations. #6 explores the screens with sample state; real teaching/usability verification follows implementation. |

Missing Docker, daemon permission, disabled cgroups, an unexpected mount, native
architecture mismatch or unverifiable profile is an explicit unavailable setup,
not a failed understanding answer. Retain other progress; do not silently weaken
flags, run probes on the host or substitute a scripted transcript for S1.

## Actual observations and resolution boundary

Read local source and official documentation on 2026-10-24. The host inventory
found macOS 26.6.2 arm64 and CPython 3.13.11 with the listed descriptor APIs. A
Docker CLI exists at Rancher Desktop's bin location; `docker version --format
'{{json .}}'` returned client 29.6.2-rd and no server, with permission denied at
the configured `/var/run/docker.sock`. A repeat with elevated execution returned
the same failure. No alternate daemon/context or credential config was inspected.
Initial discovery missed that CLI; the saved inventory and this account correct it.
Local `docker create --help` also returned successfully and lists the proposed
flags. CLI option availability does not verify daemon support or enforcement.

**Zero isolation probes ran.** No image was pulled/built, container created,
credential read, model call made or Docker configuration changed. No application
tests/build, target project execution or browser validation was needed or run.
This research does not verify Docker Desktop, Rancher Desktop, filesystem/path
checks, S1 assessment or any security guarantee. Safe execution was unavailable
through the configured daemon; installing/repairing infrastructure is not needed
to finish this bounded research proposal.

Final artifact validation passed: 14 planning/guidance Markdown files and all 96
local links/anchors, whitespace/final newlines, six probe definitions and units,
disabled/unverified registry state, map readiness and retained prerequisites.
All 19 distinct proposed CLI flag names occur in local `docker create --help`;
that is a syntax inventory only. `git diff --check` passed. No product file changed.

The proposal resolves technology, setup scope, credential placement, concrete
operations, enforcement limits, approval and verification gates without reducing
S1. No new domain term, policy approval or investigation dependency was needed.
Runtime/image/launcher/checker verification remains implementation work, as with
the provider/profile proposals. #6 is now ready to prototype the journey, showing
lab setup failure and S1 pending honestly. Do not implement product code, enable
a profile or start #6 in this session.
