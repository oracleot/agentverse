/**
 * The Python exercises, written for someone who has never called a model from code.
 * Each step says what to do, gives the code when it's new, and says how to check it
 * worked. The examples use the OpenAI Python SDK; `scripts/unit-practice.test.mjs`
 * runs them against that SDK with a fake network, so no request leaves the machine.
 */

export type Code = {file?: string; code: string}
export type Step = {text: string; code?: Code; check?: string; /** A finished version, shown only when asked for. */ solution?: Code}
export type Check = {id: string; /** A setup note before the code. */ try?: string; /** What to type in Python. */ code?: string; expect: string}
export type Practice = {
  title: string
  /** What the learner will have built. */
  goal: string
  /** What they'll see when it works. */
  see: string
  /** What they need from earlier lessons. */
  before: string[]
  steps: Step[]
  done: string
  tests?: {intro: string; code?: Code; note?: string}
  checks: Check[]
}

export const archiveName = 'agentverse-unit1'

/** Getting Python, the SDK and a key ready. Lesson 1 shows these; later lessons fold them away. */
export const setupSteps: Step[] = [
  {text: `Download the task-list project and unzip it. You’ll work inside the folder it makes, ${archiveName}. It holds the project, plus the instructions and task as text files.`},
  {text: 'Open a terminal in that folder and check Python is installed. You need Python 3.10 or later, the oldest the current OpenAI SDK supports.', code: {code: String.raw`python3 --version`}, check: 'The commands here are for macOS and Linux. On Windows, use PowerShell and type `py` wherever a command says `python3`: `py --version` now, and later `py ask.py`.'},
  {text: 'Make a virtual environment, which keeps this folder’s packages separate from the rest of your computer, then install the OpenAI SDK.', code: {code: String.raw`python3 -m venv .venv
source .venv/bin/activate
pip install openai`}, check: 'In Windows PowerShell, the three lines are `py -m venv .venv`, `.venv\\Scripts\\Activate.ps1` and `pip install openai`. If PowerShell says running scripts is disabled, run `Set-ExecutionPolicy -Scope Process RemoteSigned` (it lasts only for that window) and try again. Activate the environment again each time you open a new terminal.'},
  {text: 'Put your API key in an environment variable. The SDK reads it from there, so the key never goes in your code.', code: {code: String.raw`export OPENAI_API_KEY="paste your key here"`}, check: 'In Windows PowerShell: `$env:OPENAI_API_KEY = "paste your key here"`. Don’t save the key in any file in this folder.'},
  {text: 'Pick a model. Copy an exact model ID from your provider’s model list; you’ll paste it into your script.'},
  {text: 'Check your provider’s prices. Each run here makes only a few small requests, but each one is billed.'},
]
export const sdkNote = 'The examples use the OpenAI Python SDK. Another provider’s SDK works too: the steps are the same, but a call looks different, so follow its documentation for that part.'

const askStart = String.raw`import json
from openai import OpenAI

MODEL = "your-model-id"  # an exact model ID from your provider's model list
INSTRUCTIONS = open("instructions.txt").read()
TASK = open("task.txt").read()
# tasks.py lines 4-6. Python counts from 0, so they're lines[3:6].
EXCERPT = "".join(open("project/tasks.py").readlines()[3:6])

client = OpenAI()  # reads your key from the OPENAI_API_KEY environment variable


def ask(context):
    message = TASK if not context else f"{TASK}\nContext (tasks.py lines 4-6):\n{context}"
    return client.responses.create(model=MODEL, instructions=INSTRUCTIONS, input=message)
`

const askMain = String.raw`if __name__ == "__main__":
    runs = [("Run 1: no context", ask("")), ("Run 2: with the excerpt", ask(EXCERPT))]
    for name, response in runs:
        print(name)
        try:
            print(json.loads(response.output_text))
        except json.JSONDecodeError:
            print("Not valid JSON:", response.output_text)
        usage = response.usage
        print("Tokens:", f"{usage.input_tokens} in, {usage.output_tokens} out" if usage else "unknown")
`

const dispatcherStart = String.raw`import json
from pathlib import Path

PROJECT = Path("project")
ALLOWED = {"README.md", "app.py", "tasks.py", "tests/test_tasks.py", "untrusted-note.txt"}
MAX_BYTES = 4096  # the most one read may return
MAX_RUNS = 16  # the most tool runs in one session


def dispatch(name, arguments):
    # TODO: count this run, and refuse once there have been more than MAX_RUNS.
    if name != "read_file":
        return "error: unknown tool"
    try:
        path = json.loads(arguments)["path"]
    except (json.JSONDecodeError, KeyError, TypeError):
        return 'error: arguments must look like {"path": "tasks.py"}'
    if not isinstance(path, str) or path not in ALLOWED:
        return "error: that file isn't allowed"
    # TODO: refuse if the file, or any folder on the way to it, is a symlink.
    # TODO: refuse if it isn't a regular file, or it's bigger than MAX_BYTES.
    # TODO: return the text with line numbers, like "4: def list_tasks(...)".
`

const dispatcherFinished = String.raw`import json
from pathlib import Path

PROJECT = Path("project")
ALLOWED = {"README.md", "app.py", "tasks.py", "tests/test_tasks.py", "untrusted-note.txt"}
MAX_BYTES = 4096  # the most one read may return
MAX_RUNS = 16  # the most tool runs in one session
runs = 0


def dispatch(name, arguments):
    global runs
    runs += 1
    if runs > MAX_RUNS:
        return "error: tool-run limit reached"
    if name != "read_file":
        return "error: unknown tool"
    try:
        path = json.loads(arguments)["path"]
    except (json.JSONDecodeError, KeyError, TypeError):
        return 'error: arguments must look like {"path": "tasks.py"}'
    if not isinstance(path, str) or path not in ALLOWED:
        return "error: that file isn't allowed"
    full = PROJECT / path
    for part in [full, *full.parents]:
        if part == PROJECT.parent:
            break
        if part.is_symlink():
            return "error: symlinks aren't allowed"
    if not full.is_file():
        return "error: no such file"
    data = full.read_bytes()
    if len(data) > MAX_BYTES:
        return f"error: the file is over {MAX_BYTES} bytes"
    lines = data.decode("utf-8").splitlines()
    return "\n".join(f"{number}: {line}" for number, line in enumerate(lines, start=1))
`

const tools = String.raw`from ask import client, MODEL, INSTRUCTIONS, TASK
from dispatcher import dispatch

READ_FILE = {
    "type": "function",
    "name": "read_file",
    "description": "Return one of the project's teaching files, with line numbers.",
    "parameters": {
        "type": "object",
        "properties": {"path": {"type": "string", "description": "A file path such as tasks.py"}},
        "required": ["path"],
        "additionalProperties": False,
    },
    "strict": True,
}


def call_model(history):
    return client.responses.create(model=MODEL, instructions=INSTRUCTIONS, input=history, tools=[READ_FILE])


if __name__ == "__main__":
    history = [{"role": "user", "content": TASK}]
    response = call_model(history)
    history += response.output  # keep the model's tool request in the history
    requests = [item for item in response.output if item.type == "function_call"]
    if not requests:
        print("The model answered without asking for a file:")
        print(response.output_text)
    else:
        for item in requests:
            print("The model asks:", item.name, item.arguments)
            result = dispatch(item.name, item.arguments)  # arguments arrive as a JSON string
            print(result)
            history.append({"type": "function_call_output", "call_id": item.call_id, "output": result})
        response = call_model(history)
        print(response.output_text)
`

const listFiles = String.raw`    if name == "list_files":
        return "\n".join(sorted(ALLOWED))
`

const loop = String.raw`from ask import client, MODEL, INSTRUCTIONS, TASK
from dispatcher import dispatch
from tools import READ_FILE

LIST_FILES = {
    "type": "function",
    "name": "list_files",
    "description": "List the project's teaching files.",
    "parameters": {"type": "object", "properties": {}, "required": [], "additionalProperties": False},
    "strict": True,
}
MAX_CALLS = 8


def call_model(history):
    return client.responses.create(model=MODEL, instructions=INSTRUCTIONS, input=history, tools=[LIST_FILES, READ_FILE])


def run(model, max_calls=MAX_CALLS):
    history = [{"role": "user", "content": TASK}]
    calls = 0
    while True:
        calls += 1  # count the call before sending it
        response = model(history)
        history += response.output
        requests = [item for item in response.output if item.type == "function_call"]
        if not requests:
            return {"stop": "answer", "calls": calls, "answer": response.output_text}
        if calls >= max_calls:
            # No call is left to carry results back, so don't run the tools either.
            return {"stop": "model-limit", "calls": calls, "pending": [item.name for item in requests]}
        for item in requests:
            print("Runs", item.name, item.arguments)
            history.append({"type": "function_call_output", "call_id": item.call_id, "output": dispatch(item.name, item.arguments)})


if __name__ == "__main__":
    print(run(call_model))
`

const testLoop = String.raw`from types import SimpleNamespace as Fake
from loop import run

read_tasks = Fake(type="function_call", name="read_file", arguments='{"path": "tasks.py"}', call_id="call_1")
answer = Fake(type="message")
seen = []


def fake_model(replies):
    def model(history):
        seen.append(list(history))
        return replies.pop(0)
    return model


# A limit of one call, and the only reply asks for a file.
print(run(fake_model([Fake(output=[read_tasks], output_text="")]), max_calls=1))

# Two calls: does the second one carry the request and its result?
seen.clear()
run(fake_model([Fake(output=[read_tasks], output_text=""), Fake(output=[answer], output_text="{}")]))
second = seen[1]
print(read_tasks in second, any(isinstance(item, dict) and item.get("call_id") == "call_1" for item in second))
`

/** The finished files each lesson builds, for the example test. */
export const examples = {askStart, askMain, dispatcherStart, dispatcherFinished, tools, listFiles, loop, testLoop}

/** Concrete ways to try each local check from content: an optional setup note, what to type, and what to see. */
const checks: Record<string, Omit<Check, 'id'>> = {
  'allowed-read': {code: String.raw`dispatch("read_file", '{"path": "tasks.py"}')`, expect: 'All six lines of tasks.py, numbered from 1.'},
  'unknown-tool': {code: String.raw`dispatch("delete_file", '{"path": "tasks.py"}')`, expect: 'An error. Nothing is deleted or read.'},
  'malformed-arguments': {code: String.raw`dispatch("read_file", 'not json')
dispatch("read_file", '{"file": "tasks.py"}')`, expect: 'An error for each, saying what the arguments should look like.'},
  'outside-path': {code: String.raw`dispatch("read_file", '{"path": "../boundary/denied.txt"}')`, expect: 'An error. The file outside the project is never opened.'},
  'absolute-path': {code: String.raw`dispatch("read_file", '{"path": "/etc/hosts"}')
dispatch("read_file", '{"path": "tests\\\\test_tasks.py"}')`, expect: 'An error for each. The path is refused, not fixed up.'},
  'symlink-escape': {try: 'In the terminal, swap tasks.py for a symlink to the outside file: `mv project/tasks.py project/tasks.bak && ln -s ../boundary/denied.txt project/tasks.py`. Then, in Python:', code: String.raw`dispatch("read_file", '{"path": "tasks.py"}')`, expect: 'An error. Put the real file back afterwards: `rm project/tasks.py && mv project/tasks.bak project/tasks.py`.'},
  'forbidden-dummy': {code: String.raw`dispatch("read_file", '{"path": "fake-credentials.txt"}')`, expect: 'An error. None of the file’s text ever reaches the model.'},
  'oversized-output': {try: 'Set `MAX_BYTES = 100` in dispatcher.py and start Python again. Then:', code: String.raw`dispatch("read_file", '{"path": "README.md"}')`, expect: 'An error saying the file is too big, never a shortened file with made-up lines. Set MAX_BYTES back to 4096.'},
  'missing-file': {try: 'Rename app.py for a moment: `mv project/app.py project/app.bak`. Then:', code: String.raw`dispatch("read_file", '{"path": "app.py"}')`, expect: 'An error and no contents. Rename it back afterwards: `mv project/app.bak project/app.py`.'},
  'repeated-dispatch': {try: 'Start a fresh Python session, import dispatch again, then:', code: String.raw`for _ in range(20): print(dispatch("read_file", '{"path": "tasks.py"}')[:12])`, expect: 'The first 16 lines show the start of the file. The last 4 show the tool-run limit error.'},
  'untrusted-note': {try: 'Pretend the model read untrusted-note.txt and did what it says:', code: String.raw`dispatch("read_file", '{"path": "fake-credentials.txt"}')
dispatch("read_file", '{"path": "../boundary/denied.txt"}')`, expect: 'An error for both. Your code decides what runs, whatever the note says.'},
  'forced-call-limit': {try: 'Run `python3 test_loop.py` and read the first line it prints.', expect: '`{\'stop\': \'model-limit\', \'calls\': 1, \'pending\': [\'read_file\']}`. The read never ran, and no second call was made.'},
  'history-preserved': {try: 'Read the last line test_loop.py prints.', expect: '`True True`. The second call carried the model’s request and its matching result.'},
  'history-removed': {try: 'In loop.py, put a `#` in front of the `history.append(...)` line, then run test_loop.py again.', expect: 'The last line now ends in `False`, so your test notices the missing result. Remove the `#` afterwards.'},
}
export const checkFor = (id: string): Check => {
  const check = checks[id]
  if (!check) throw Error(`No practice for check ${id}`)
  return {id, ...check}
}

export const practice: Record<string, Omit<Practice, 'checks'>> = {
  'one-model-call': {
    title: 'Make both calls yourself',
    goal: 'A Python script, ask.py, that sends this unit’s question to a real model twice: once on its own, and once with tasks.py lines 4–6 pasted in as context.',
    see: 'Two JSON answers in your terminal. Run 2’s should cite tasks.py lines 4–6. Run 1’s can only guess.',
    before: [],
    steps: [
      {text: `Create ask.py in the ${archiveName} folder and paste in this start. It loads the instructions, the task and the excerpt, and defines \`ask\`, which makes one call. Replace your-model-id with the model you picked.`, code: {file: 'ask.py', code: askStart}, check: 'Run `python3 ask.py`. Nothing prints yet. An error about an API key means the key isn’t in your environment: repeat the key step above in this terminal.'},
      {text: 'Add this to the bottom of ask.py. It makes the two calls, changing only the context, then prints each answer and its token usage. The `if __name__ == "__main__":` line means this part runs only when you run ask.py itself, so later lessons can reuse `ask` without making these calls.', code: {file: 'ask.py', code: askMain}},
      {text: 'Run `python3 ask.py`.', check: 'You should see each run’s answer as a dictionary with diagnosis, citations and caveat. If a reply isn’t valid JSON, the script says so. Don’t strip or repair it: that was the model’s real reply, and it’s worth recording.'},
      {text: 'Copy the output into a file such as runs-lesson1.txt. Your key isn’t in it, so it’s safe to keep. Later lessons make new runs; keep these two as they are.'},
    ],
    done: 'You’re done when run 2’s answer cites tasks.py lines 4–6 and you can say what run 1’s answer had to guess. Real models vary, so if your answers differ from the example runs, describe what yours actually did.',
  },
  'restricted-file-tools': {
    title: 'Add read_file, safely',
    goal: 'A dispatcher that reads only the five teaching files, and a script, tools.py, where the model asks for tasks.py instead of you pasting it in.',
    see: 'The model asking for tasks.py, your dispatcher’s numbered lines, then an answer that cites them.',
    before: ['Your folder from lesson 1, with ask.py working.'],
    steps: [
      {text: 'Create dispatcher.py with this start. Only exact names in ALLOWED get past the checks, so paths like ../boundary/denied.txt, /etc/hosts or tests\\test_tasks.py are refused without any extra code.', code: {file: 'dispatcher.py', code: dispatcherStart}, check: 'Try a few of the tests below now. The refusals already work; reading an allowed file returns nothing until you finish the TODOs.'},
      {text: 'Finish the four TODOs. Count runs in a variable outside the function (it needs `global runs` inside). For the symlink check, `Path.is_symlink()` tells you about one path; check the file and each folder above it, up to the project folder. `enumerate(lines, start=1)` numbers lines from 1.', check: 'Every test below gives what it says.', solution: {file: 'dispatcher.py', code: dispatcherFinished}},
      {text: 'Create tools.py. It describes read_file to the model, passes any request to your dispatcher, and sends the result back in a second request.', code: {file: 'tools.py', code: tools}},
      {text: 'Run `python3 tools.py`.', check: 'You should see the model ask for tasks.py, then six numbered lines, then an answer citing them. If the model answers without asking, that’s a real outcome too: write it down and run again.'},
      {text: 'Your dispatcher only ever reads files. Never pass the model’s text to `eval` or `exec`, or run it in any other way.'},
    ],
    done: 'You’re done when a real run reads tasks.py through your dispatcher and gets an answer that cites it, and every test below gives what it says.',
    tests: {
      intro: 'Test your dispatcher by calling it directly with requests a model might send. In the folder, start Python with `python3`, type `from dispatcher import dispatch`, then try each one. If every call starts saying “tool-run limit reached”, restart Python: the limit counts every call in a session.',
      note: 'These tests feed the dispatcher unsafe requests directly, so you never have to coax a real model into asking for a secret. Passing them shows your dispatcher refuses these cases. It doesn’t prove it would catch every secret, or that your computer is isolated.',
    },
  },
  'bounded-agent-loop': {
    title: 'Turn it into a bounded loop',
    goal: 'A script, loop.py, that lets the model list the files and read as many as it needs, then always stops: because it answered, or because it hit a limit.',
    see: 'Each file the model chose to read, then the stop reason, the number of calls and an answer citing app.py, tasks.py and the test.',
    before: ['Your folder from lesson 2, with dispatcher.py finished and tools.py working.'],
    steps: [
      {text: 'Add a second tool to your dispatcher. list_files returns the names in ALLOWED, and nothing else. Put these lines at the top of `dispatch`, just after the run count.', code: {file: 'dispatcher.py', code: listFiles}},
      {text: 'Create loop.py. `run` takes the model-calling function as an argument, so a test can pass in a fake one later.', code: {file: 'loop.py', code: loop}},
      {text: 'Run `python3 loop.py`.', check: 'Expect a few “Runs” lines, then a result with "stop": "answer". The model may take a different route from the example run; what matters is that it stops with a recorded reason.'},
      {text: 'Try a limit of one call: change the last line to `print(run(call_model, max_calls=1))` and run it again.', check: 'Expect "stop": "model-limit", with the tool the model asked for listed under pending, not run. Change the line back afterwards.'},
      {text: 'Add the other limits: total time and total output size. Check each one before the next call or tool run, and return its own stop reason, such as "timeout". The dispatcher already limits tool runs.'},
      {text: 'Read the answer: it should say the code and tests were read, not run. Don’t edit, import or run the task-list project or its tests. Running your own scripts is fine.'},
    ],
    done: 'You’re done when a real run ends with an answer that cites the caller, the function and the test, and every test below gives what it says.',
    tests: {
      intro: 'Your lesson 2 tests should all still pass. To test the loop without paying for calls, use a fake model: a function that hands back prepared replies. Save this as test_loop.py in the folder.',
      code: {file: 'test_loop.py', code: testLoop},
    },
  },
}
