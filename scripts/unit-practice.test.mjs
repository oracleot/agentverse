import test from 'node:test'
import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {examples, practice, checkFor, setupSteps} from '../src/learn/practice.ts'
import {unitLessons} from '../src/learn/unit1.ts'

// Builds each lesson's files from the code the lessons show, then runs them with the
// real OpenAI Python SDK over a fake network (httpx.MockTransport): nothing is sent.
// The dispatcher checks run exactly as a learner would type them.
const root = new URL('../shared/learning/unit1/', import.meta.url)
const registry = JSON.parse(readFileSync(new URL('registry.json', root), 'utf8'))

function python() {
  const probe = spawnSync('python3', ['-I', '-c', 'import openai, httpx'], {encoding: 'utf8'})
  if (probe.error || probe.status !== 0) return 'python3 with the openai package is not available'
  return ''
}

/** The Python lines a check asks the learner to type: calls and loops, not the prose around them. */
const typed = id => (checkFor(id).code || '').split('\n').filter(line => /^(dispatch\(|for _ in)/.test(line))

const harness = String.raw`
import importlib, io, json, os, runpy, shutil, subprocess, sys, contextlib
import httpx, openai

folder, plan = sys.argv[1], json.loads(sys.argv[2])
os.chdir(folder); sys.path.insert(0, folder)
sent, replies = [], []

def handler(request):
    sent.append(json.loads(request.content))
    return httpx.Response(200, json=replies.pop(0))

class FakeNetwork(openai.OpenAI):
    def __init__(self, **kwargs):
        super().__init__(api_key="test-key-not-real", http_client=httpx.Client(transport=httpx.MockTransport(handler)), **kwargs)
openai.OpenAI = FakeNetwork

def reply(output, usage=None):
    body = {"id": "resp", "object": "response", "created_at": 0, "model": "your-model-id", "status": "completed", "output": output, "parallel_tool_calls": True, "tool_choice": "auto", "tools": []}
    if usage: body["usage"] = usage
    return body
def text(value): return {"type": "message", "id": "m", "role": "assistant", "status": "completed", "content": [{"type": "output_text", "text": value, "annotations": []}]}
def call(call_id, name, args): return {"type": "function_call", "id": "fc_" + call_id, "call_id": call_id, "name": name, "arguments": json.dumps(args), "status": "completed"}
answer = json.dumps({"diagnosis": "d", "citations": [], "caveat": "c"})
usage = {"input_tokens": 10, "output_tokens": 5, "total_tokens": 15, "input_tokens_details": {"cached_tokens": 0}, "output_tokens_details": {"reasoning_tokens": 0}}

def main(name):
    out = io.StringIO()
    with contextlib.redirect_stdout(out): runpy.run_path(name, run_name="__main__")
    return out.getvalue()

# Lesson 1: two calls, only the context differs; missing usage prints unknown.
replies[:] = [reply([text(answer)]), reply([text("not json")], usage)]
out = main("ask.py")
assert len(sent) == 2 and sent[0]["input"] == open("task.txt").read() and "return list(tasks)" in sent[1]["input"], sent
assert {k: v for k, v in sent[0].items() if k != "input"} == {k: v for k, v in sent[1].items() if k != "input"}, "only the input differs"
assert "Tokens: unknown" in out and "Not valid JSON: not json" in out and "Tokens: 10 in, 5 out" in out, out

# Lesson 2: every check, typed as shown, against a fresh finished dispatcher.
def fresh():
    sys.modules.pop("dispatcher", None)
    return importlib.import_module("dispatcher")
def results(lines, scope):
    out, values = io.StringIO(), []
    with contextlib.redirect_stdout(out):
        for line in lines:
            if line.startswith("for "): exec(line, scope)
            else: values.append(eval(line, scope))
    return values, out.getvalue()
for check, lines in plan["checks"].items():
    module = fresh(); scope = {"dispatch": module.dispatch}
    if check == "symlink-escape":
        os.rename("project/tasks.py", "project/tasks.bak"); os.symlink("../boundary/denied.txt", "project/tasks.py")
    if check == "missing-file": os.rename("project/app.py", "project/app.bak")
    if check == "oversized-output": module.MAX_BYTES = 100
    try:
        values, printed = results(lines, scope)
    finally:
        if check == "symlink-escape": os.remove("project/tasks.py"); os.rename("project/tasks.bak", "project/tasks.py")
        if check == "missing-file": os.rename("project/app.bak", "project/app.py")
    assert lines, check
    if check == "allowed-read":
        assert values[0].splitlines()[0].startswith("1: ") and values[0].splitlines()[-1] == "6:     return list(tasks)" and len(values[0].splitlines()) == 6, values
    elif check == "repeated-dispatch":
        rows = printed.splitlines()
        assert len(rows) == 20 and all(row.startswith("1: ") for row in rows[:16]) and all(row.startswith("error") for row in rows[16:]), rows
    else:
        assert values and all(value.startswith("error") for value in values), (check, values)
    if check == "oversized-output": assert "over 100 bytes" in values[0]
    if check == "symlink-escape": assert "symlink" in values[0]
    if check == "missing-file": assert "no such file" in values[0]
assert "DUMMY" not in fresh().dispatch("read_file", '{"path": "fake-credentials.txt"}')

# Lesson 2: tools.py sends the result back under the model's call id.
sent.clear(); replies[:] = [reply([call("call_a", "read_file", {"path": "tasks.py"})]), reply([text(answer)])]
fresh(); out = main("tools.py")
follow_up = sent[1]["input"]
assert [item.get("type", item.get("role")) for item in follow_up] == ["user", "function_call", "function_call_output"], follow_up
assert follow_up[2]["call_id"] == "call_a" and follow_up[2]["output"].startswith("1: "), follow_up
assert sent[0]["tools"][0]["name"] == "read_file" and "The model asks: read_file" in out, out
sent.clear(); replies[:] = [reply([text(answer)])]
assert "answered without asking" in main("tools.py") and len(sent) == 1, "no extra call when nothing was asked"

# Lesson 3: the loop over the real SDK, then the learner's own fake-model test.
sent.clear(); fresh()
replies[:] = [reply([call("l", "list_files", {})]), reply([call("a", "read_file", {"path": "app.py"}), call("t", "read_file", {"path": "tasks.py"}), call("x", "read_file", {"path": "tests/test_tasks.py"})]), reply([text(answer)])]
for name in ("tools", "loop"): sys.modules.pop(name, None)
loop = importlib.import_module("loop")
with contextlib.redirect_stdout(io.StringIO()): result = loop.run(loop.call_model)
assert result["stop"] == "answer" and result["calls"] == 3, result
assert [item["output"].splitlines()[0] for item in sent[1]["input"] if item.get("type") == "function_call_output"] == ["README.md"], "list_files lists the allowlist"
assert sorted(tool["name"] for tool in sent[0]["tools"]) == ["list_files", "read_file"]
sent.clear(); replies[:] = [reply([call("t", "read_file", {"path": "tasks.py"})])]
assert loop.run(loop.call_model, max_calls=1) == {"stop": "model-limit", "calls": 1, "pending": ["read_file"]} and len(sent) == 1

env = {**os.environ, "OPENAI_API_KEY": "test-key-not-real"}
def test_loop():
    run = subprocess.run([sys.executable, "-s", "-B", "test_loop.py"], capture_output=True, text=True, env=env, cwd=folder)
    assert run.returncode == 0, run.stderr
    return run.stdout.strip().splitlines()
lines = test_loop()
assert lines[0] == "{'stop': 'model-limit', 'calls': 1, 'pending': ['read_file']}" and lines[-1] == "True True", lines
source = open("loop.py").read()
open("loop.py", "w").write(source.replace("            history.append(", "            # history.append(", 1))
assert test_loop()[-1].endswith("False"), "removing the result is noticed"
open("loop.py", "w").write(source)
print("ok")
`

test('the Python exercises run as written, and every dispatcher check behaves as described', t => {
  const reason = python()
  if (reason) return t.skip(reason)
  const folder = mkdtempSync(join(tmpdir(), 'agentverse-unit1-'))
  try {
    cpSync(new URL('fixture/project', root), join(folder, 'project'), {recursive: true})
    cpSync(new URL('fixture/boundary', root), join(folder, 'boundary'), {recursive: true})
    writeFileSync(join(folder, 'instructions.txt'), registry.instructions.text + '\n')
    writeFileSync(join(folder, 'task.txt'), registry.tasks.text + '\n')
    const runCount = '        return "error: tool-run limit reached"\n'
    assert.ok(examples.dispatcherFinished.includes(runCount))
    writeFileSync(join(folder, 'ask.py'), `${examples.askStart}\n\n${examples.askMain}`)
    writeFileSync(join(folder, 'dispatcher.py'), examples.dispatcherFinished.replace(runCount, runCount + examples.listFiles))
    writeFileSync(join(folder, 'tools.py'), examples.tools)
    writeFileSync(join(folder, 'loop.py'), examples.loop)
    writeFileSync(join(folder, 'test_loop.py'), examples.testLoop)
    const dispatcherChecks = [...new Set(unitLessons.flatMap(lesson => lesson.practice.checks.map(check => check.id)))].filter(id => typed(id).length)
    const plan = JSON.stringify({checks: Object.fromEntries(dispatcherChecks.map(id => [id, typed(id)]))})
    const run = spawnSync('python3', ['-I', '-B', '-c', harness, folder, plan], {encoding: 'utf8', timeout: 60_000})
    assert.equal(run.error, undefined, String(run.error))
    assert.equal(run.status, 0, `${run.stdout}\n${run.stderr}`)
    assert.match(run.stdout, /ok\s*$/)
  } finally {
    rmSync(folder, {recursive: true, force: true})
  }
})

test('the lesson 2 starter refuses unsafe paths before the learner writes anything', t => {
  const reason = python()
  if (reason) return t.skip(reason)
  const folder = mkdtempSync(join(tmpdir(), 'agentverse-unit1-'))
  try {
    writeFileSync(join(folder, 'dispatcher.py'), examples.dispatcherStart)
    const lines = ['outside-path', 'absolute-path', 'unknown-tool', 'malformed-arguments', 'forbidden-dummy'].flatMap(typed)
    const script = `from dispatcher import dispatch\nfor line in ${JSON.stringify(lines)}:\n    assert eval(line).startswith("error"), line\nassert dispatch("read_file", '{"path": "tasks.py"}') is None\nprint("ok")`
    const run = spawnSync('python3', ['-I', '-B', '-c', `import sys; sys.path.insert(0, ${JSON.stringify(folder)})\n${script}`], {encoding: 'utf8', cwd: folder})
    assert.equal(run.status, 0, `${run.stdout}\n${run.stderr}`)
  } finally {
    rmSync(folder, {recursive: true, force: true})
  }
})

test('every exercise has steps, and a lesson’s checks all have something to try', () => {
  for (const [id, lesson] of Object.entries(practice)) {
    assert.ok(lesson.steps.length >= 3, id)
    for (const step of lesson.steps) assert.ok(step.text.length > 20, `${id}: ${step.text}`)
  }
  for (const lesson of unitLessons) for (const check of lesson.practice.checks) assert.ok((check.try || check.code) && check.expect, check.id)
})

test('the Windows setup notes are PowerShell commands that use the py launcher', () => {
  const commands = setupSteps.flatMap(step => [...(step.check || '').matchAll(/`([^`]+)`/g)].map(match => match[1]))
  assert.ok(commands.some(command => /^py -m venv /.test(command)), 'a py command makes the environment')
  assert.ok(commands.some(command => /^\.venv\\Scripts\\Activate\.ps1$/.test(command)), 'PowerShell runs Activate.ps1')
  assert.deepEqual(commands.filter(command => /^python3 |\\\\/.test(command)), [], 'no python3 or doubled separators')
})
