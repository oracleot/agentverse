import { copyFile, mkdir, mkdtemp, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path'
import { runTests } from './sandbox.ts'
import { describeCall, testFilePattern, toolLimits, toolNamesFor, toolSpecs, sandboxLimits, type ToolDefinition } from './toolspecs.ts'
import { cleanPath, cleanWorkspace, unwritableReason, type WorkspaceFile } from '../shared/workspace.ts'

export { describeCall, toolLimits }

/**
 * A user chooses a folder in the app; the browser uploads its text files and the
 * runtime keeps them in a temporary folder for that session (`storeWorkspace`).
 * Each mission works on its own fresh copy of that (`copyWorkspace`), deleted
 * when the mission ends. Reads run freely; writes change only the mission's
 * copy and need the user's approval first.
 */
export type Workspace = { root: string; name: string; files: number; skipped: number; dispose: () => Promise<void> }
/** A write tool's `preview` lists the files it would write, for the approval prompt; it throws when the arguments are invalid. */
export type Tool = ToolDefinition & { run: (args: Record<string, unknown>, root: string) => Promise<string>; preview?: (args: Record<string, unknown>, root: string) => Promise<WorkspaceFile[]> }

const temporary = () => mkdtemp(join(tmpdir(), 'agentverse-workspace-'))
const disposer = (root: string) => () => rm(root, { recursive: true, force: true })

/** Keeps an uploaded folder for a session. Invalid paths are refused; files the rules leave out are counted as skipped. */
export async function storeWorkspace(name: string, files: WorkspaceFile[]): Promise<Workspace> {
  const { kept, skipped } = cleanWorkspace(files)
  const root = await temporary()
  try { await writeFiles(root, kept) } catch (error) { await rm(root, { recursive: true, force: true }); throw error }
  return { root, name, files: kept.length, skipped, dispose: disposer(root) }
}

/** Writes files into a folder, creating the folders they need. */
export async function writeFiles(root: string, files: WorkspaceFile[]) {
  for (const file of files) await save(root, file)
}

/** A mission's own copy of a stored workspace, so its writes never reach the session's folder or later missions. */
export async function copyWorkspace(source: Workspace): Promise<Workspace> {
  const root = await temporary()
  let files = 0
  const walk = async (folder: string) => {
    for (const entry of await readdir(join(source.root, folder), { withFileTypes: true })) {
      const path = join(folder, entry.name)
      if (entry.isDirectory()) { await mkdir(join(root, path)); await walk(path) } else if (entry.isFile()) { await copyFile(join(source.root, path), join(root, path)); files++ }
    }
  }
  try { await walk('') } catch (error) { await rm(root, { recursive: true, force: true }); throw error }
  return { root, name: source.name, files, skipped: source.skipped, dispose: disposer(root) }
}

/** A path inside the workspace copy, or an error the model can read. */
function inside(root: string, value: unknown) {
  const path = typeof value === 'string' && value.trim() ? value.trim() : '.'
  if (path.includes('\0') || isAbsolute(path)) throw new Error('Use a path relative to the workspace root.')
  const full = resolve(root, path)
  const rel = relative(root, full)
  if (rel === '..' || rel.startsWith(`..${sep}`) || isAbsolute(rel)) throw new Error('That path is outside the workspace.')
  return { full, rel: rel.split(sep).join('/') || '.' }
}

const clip = (text: string, limit = toolLimits.output) => text.length > limit ? `${text.slice(0, limit)}\n… (truncated, ${text.length - limit} more characters)` : text

async function* filesUnder(root: string, folder: string): AsyncGenerator<string> {
  for (const entry of (await readdir(join(root, folder), { withFileTypes: true })).sort((a, b) => a.name.localeCompare(b.name))) {
    const path = folder === '.' ? entry.name : `${folder}/${entry.name}`
    if (entry.isDirectory()) { yield `${path}/`; yield* filesUnder(root, path) } else if (entry.isFile()) yield path
  }
}

export const tools: Record<string, Tool> = {
  list_files: {
    ...toolSpecs.list_files,
    async run(args, root) {
      const { full, rel } = inside(root, args.path)
      if (!(await stat(full)).isDirectory()) throw new Error(`${rel} is not a folder.`)
      const listing: string[] = []
      for await (const path of filesUnder(root, rel)) { if (listing.length >= toolLimits.listing) { listing.push(`… more entries not shown; list a subfolder.`); break } listing.push(path) }
      return listing.length ? listing.join('\n') : '(empty folder)'
    },
  },
  read_file: {
    ...toolSpecs.read_file,
    async run(args, root) {
      const { full } = inside(root, args.path)
      const text = await readFile(full, 'utf8')
      if (text.includes('\0')) throw new Error('This is a binary file.')
      const lines = text.split('\n')
      const start = Number.isInteger(args.start_line) ? Math.max(1, args.start_line as number) : 1
      const end = Number.isInteger(args.end_line) ? Math.min(lines.length, args.end_line as number) : lines.length
      return clip(lines.slice(start - 1, end).map((line, index) => `${start + index}: ${line}`).join('\n'))
    },
  },
  search: {
    ...toolSpecs.search,
    async run(args, root) {
      if (typeof args.query !== 'string' || !args.query.trim()) throw new Error('Give some text to search for.')
      const needle = args.query.toLowerCase()
      const { rel } = inside(root, args.path)
      const matches: string[] = []
      for await (const path of filesUnder(root, rel)) {
        if (path.endsWith('/')) continue
        const text = await readFile(join(root, path), 'utf8')
        if (text.includes('\0')) continue
        text.split('\n').forEach((line, index) => { if (matches.length <= toolLimits.matches && line.toLowerCase().includes(needle)) matches.push(`${path}:${index + 1}: ${line.trim().slice(0, 200)}`) })
        if (matches.length > toolLimits.matches) { matches.length = toolLimits.matches; matches.push('… more matches not shown; narrow the search.'); break }
      }
      return matches.length ? clip(matches.join('\n')) : 'No matches.'
    },
  },
  run_tests: {
    ...toolSpecs.run_tests,
    async run(args, root) {
      const { full, rel } = inside(root, args.path)
      const files: string[] = []
      if ((await stat(full)).isFile()) files.push(rel)
      else for await (const path of filesUnder(root, rel)) if (testFilePattern.test(path) && !unwritableReason(path)) files.push(path)
      if (!files.length) return 'No test files found. Test files end in .test.ts, .spec.ts, .test.js or .spec.js.'
      if (files.length > sandboxLimits.files) throw new Error(`Found ${files.length} test files; run a folder or file with at most ${sandboxLimits.files}.`)
      return clip(await runTests(root, files))
    },
  },
  write_file: {
    ...toolSpecs.write_file,
    async preview(args, root) { return [writable(root, args.path, args.content)] },
    async run(args, root) {
      const [file] = await this.preview!(args, root)
      await save(root, file)
      return `Wrote ${file.path} (${lines(file.content)} lines) in the workspace copy.`
    },
  },
  create_files: {
    ...toolSpecs.create_files,
    async preview(args, root) {
      if (!Array.isArray(args.files) || !args.files.length || args.files.length > toolLimits.batchFiles) throw new Error(`Give 1 to ${toolLimits.batchFiles} files.`)
      const files = args.files.map(file => writable(root, file?.path, file?.content))
      if (new Set(files.map(file => file.path)).size !== files.length) throw new Error('Each path may appear only once.')
      if (files.reduce((total, file) => total + file.content.length, 0) > toolLimits.batch) throw new Error(`The batch is over ${toolLimits.batch} characters; split it into smaller calls.`)
      for (const file of files) if (await exists(join(root, file.path))) throw new Error(`${file.path} already exists; use write_file to change it.`)
      return files
    },
    async run(args, root) {
      const files = await this.preview!(args, root)
      for (const file of files) await save(root, file)
      return `Created ${files.length} file${files.length === 1 ? '' : 's'} in the workspace copy: ${files.map(file => `${file.path} (${lines(file.content)} lines)`).join(', ')}.`
    },
  },
}

/** A file a write tool may write: a path inside the copy and text within the size limit. */
function writable(root: string, path: unknown, content: unknown): WorkspaceFile {
  const { rel } = inside(root, path)
  if (rel === '.' || !cleanPath(rel)) throw new Error('Give a file path inside the workspace.')
  const reason = unwritableReason(rel)
  if (reason) throw new Error(reason === 'folder' ? `${rel} is in a dependency, build, version-control or editor folder, which agents may not write.` : `${rel} looks like a secrets or credentials file, which agents may not write. Write an example file such as .env.example instead.`)
  if (typeof content !== 'string' || content.length > toolLimits.write) throw new Error(`Content must be text up to ${toolLimits.write} characters per file.`)
  return { path: rel, content }
}
const save = async (root: string, file: WorkspaceFile) => { await mkdir(dirname(join(root, file.path)), { recursive: true }); await writeFile(join(root, file.path), file.content) }
const exists = (path: string) => stat(path).then(() => true, () => false)
const lines = (text: string) => text.split('\n').length

/** The executable tools named in an agent's list; other names stay illustrative. */
export const toolsFor = (names: string[]) => toolNamesFor(names).map(name => tools[name])

/** Runs a tool and returns its output, or an error the model can act on. Filesystem errors never reveal the copy's location. */
export async function runTool(tool: Tool, args: Record<string, unknown>, root: string): Promise<{ ok: boolean; output: string }> {
  try {
    return { ok: true, output: await tool.run(args, root) }
  } catch (error) {
    const code = (error as NodeJS.ErrnoException)?.code
    const message = code === 'ENOENT' ? 'File or folder not found.' : code === 'EISDIR' ? 'That path is a folder; use list_files.' : code === 'ENOTDIR' ? 'That path is not a folder.' : code ? 'The tool could not use that path.' : error instanceof Error ? error.message : 'The tool failed.'
    return { ok: false, output: `Error: ${message}` }
  }
}

/** The tool helpers `orchestrate` needs, passed to it so it never imports the file system itself (see orchestrate.ts). */
export type Tooling = { toolsFor: typeof toolsFor; describeCall: typeof describeCall; runTool: typeof runTool }
export const tooling: Tooling = { toolsFor, describeCall, runTool }
