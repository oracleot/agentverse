import type { WorkspaceFile } from '../shared/workspace.ts'

/**
 * The workspace tools of `server/tools.ts`, re-created over in-memory files so Simulate
 * shows exactly what Live's tools would return for the same project. Output formats,
 * limits and error messages match the server's; `server/simulate.test.ts` checks this
 * by running both on the sample projects.
 *
 * `run_tests` is the exception: it executes code, which the browser does not do here.
 * A mission records its output instead, and the sync test checks that recording against
 * a real run of the server's sandbox.
 */
export const toolNames = ['list_files', 'read_file', 'search', 'run_tests', 'write_file', 'create_files'] as const
/** Tools whose output a mission records, rather than Simulate computing it. */
export const isRecordedTool = (name: string) => name === 'run_tests'
const writeTools = new Set(['write_file', 'create_files'])
export const isWriteTool = (name: string) => writeTools.has(name)
const limits = { output: 20_000, listing: 400, matches: 100 }

/** The tools an agent can actually use, as the runtime's `toolsFor` decides: write_file includes create_files; unknown names are illustrative. */
export const usableTools = (names: string[]) => [...new Set(names.flatMap(name => name === 'write_file' ? [name, 'create_files'] : [name]))].filter(name => (toolNames as readonly string[]).includes(name))

/** A short trace title for a call, as the runtime's `describeCall` writes it. */
export function describeCall(name: string, args: Record<string, unknown>) {
  const path = typeof args.path === 'string' && args.path.trim() && args.path.trim() !== '.' ? args.path.trim().slice(0, 120) : ''
  if (Array.isArray(args.files)) return name === 'create_files' ? `create ${args.files.length} file${args.files.length === 1 ? '' : 's'}` : name
  const query = typeof args.query === 'string' ? `“${args.query.slice(0, 80)}”` : ''
  const target = query ? `${query}${path ? ` in ${path}` : ''}` : path
  return `${name}${target ? ` ${target}` : ''}`
}

class ToolError extends Error {}
const lineCount = (text: string) => text.split('\n').length
const clip = (text: string, limit = limits.output) => text.length > limit ? `${text.slice(0, limit)}\n… (truncated, ${text.length - limit} more characters)` : text

/** A workspace path normalised like the server's, or an error for one outside it. */
function inside(value: unknown) {
  const path = typeof value === 'string' && value.trim() ? value.trim() : '.'
  if (path.includes('\0') || path.startsWith('/')) throw new ToolError('Use a path relative to the workspace root.')
  const parts: string[] = []
  for (const part of path.split('/')) {
    if (!part || part === '.') continue
    if (part === '..') { if (!parts.length) throw new ToolError('That path is outside the workspace.'); parts.pop() } else parts.push(part)
  }
  return parts.join('/') || '.'
}

/** A mission's copy of a project: files by path. Writes change only this copy. */
export class SimulatedWorkspace {
  files: Map<string, string>
  constructor(files: WorkspaceFile[]) { this.files = new Map(files.map(file => [file.path, file.content])) }
  private isFolder(rel: string) { return rel === '.' || [...this.files.keys()].some(path => path.startsWith(`${rel}/`)) }
  /** Every file and folder under `folder`, depth first, sorted by name at each level like the server's walk. */
  private *under(folder: string): Generator<string> {
    const prefix = folder === '.' ? '' : `${folder}/`
    const names = new Set<string>()
    for (const path of this.files.keys()) if (path.startsWith(prefix)) names.add(path.slice(prefix.length).split('/')[0])
    for (const name of [...names].sort((a, b) => a.localeCompare(b))) {
      const path = `${prefix}${name}`
      if (this.files.has(path)) yield path
      else { yield `${path}/`; yield* this.under(path) }
    }
  }
  private read(rel: string) {
    const text = this.files.get(rel)
    if (text === undefined) throw new ToolError(this.isFolder(rel) ? 'That path is a folder; use list_files.' : 'File or folder not found.')
    return text
  }

  /** Runs a tool call and returns its output, or an error the model can read, as `runTool` does. */
  run(name: string, args: Record<string, unknown>): string {
    try { return this.call(name, args) } catch (error) { return `Error: ${error instanceof Error ? error.message : 'The tool failed.'}` }
  }
  /** The files a write call would write, for the approval prompt. */
  preview(name: string, args: Record<string, unknown>): WorkspaceFile[] {
    const files = name === 'create_files' && Array.isArray(args.files) ? args.files : [args]
    return files.map(file => ({ path: inside(file?.path), content: String(file?.content ?? '') }))
  }
  private call(name: string, args: Record<string, unknown>): string {
    if (name === 'list_files') {
      const rel = inside(args.path)
      if (this.files.has(rel)) throw new ToolError(`${rel} is not a folder.`)
      if (!this.isFolder(rel)) throw new ToolError('File or folder not found.')
      const listing: string[] = []
      for (const path of this.under(rel)) { if (listing.length >= limits.listing) { listing.push('… more entries not shown; list a subfolder.'); break } listing.push(path) }
      return listing.length ? listing.join('\n') : '(empty folder)'
    }
    if (name === 'read_file') {
      const all = this.read(inside(args.path)).split('\n')
      const start = Number.isInteger(args.start_line) ? Math.max(1, args.start_line as number) : 1
      const end = Number.isInteger(args.end_line) ? Math.min(all.length, args.end_line as number) : all.length
      return clip(all.slice(start - 1, end).map((line, index) => `${start + index}: ${line}`).join('\n'))
    }
    if (name === 'search') {
      if (typeof args.query !== 'string' || !args.query.trim()) throw new ToolError('Give some text to search for.')
      const needle = args.query.toLowerCase()
      const rel = inside(args.path)
      if (!this.isFolder(rel)) throw new ToolError(this.files.has(rel) ? 'That path is not a folder.' : 'File or folder not found.')
      const matches: string[] = []
      for (const path of this.under(rel)) {
        if (path.endsWith('/')) continue
        this.read(path).split('\n').forEach((line, index) => { if (matches.length <= limits.matches && line.toLowerCase().includes(needle)) matches.push(`${path}:${index + 1}: ${line.trim().slice(0, 200)}`) })
        if (matches.length > limits.matches) { matches.length = limits.matches; matches.push('… more matches not shown; narrow the search.'); break }
      }
      return matches.length ? clip(matches.join('\n')) : 'No matches.'
    }
    if (name === 'write_file' || name === 'create_files') {
      const files = this.preview(name, args)
      for (const file of files) this.files.set(file.path, file.content)
      return name === 'write_file'
        ? `Wrote ${files[0].path} (${lineCount(files[0].content)} lines) in the workspace copy.`
        : `Created ${files.length} file${files.length === 1 ? '' : 's'} in the workspace copy: ${files.map(file => `${file.path} (${lineCount(file.content)} lines)`).join(', ')}.`
    }
    if (isRecordedTool(name)) throw new ToolError(`${name} output is recorded in the mission script.`)
    throw new ToolError(`${name} is not a workspace tool.`)
  }
}
