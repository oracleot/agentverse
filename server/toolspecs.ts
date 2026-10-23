import type { ToolSpec } from './responses.ts'

/**
 * What the workspace tools are, without how they run: names, descriptions, parameters and limits.
 * This module imports no Node modules, so the hosted mission workflow can use it; tools.ts adds
 * the file-system implementation, which the workflow only reaches through steps.
 */
export type ToolDefinition = ToolSpec & { risk: 'read' | 'write' }

/** Tool output limits. Writes stay small enough to show in full in the approval prompt and trace. */
export const toolLimits = { output: 20_000, listing: 400, matches: 100, write: 30_000, batchFiles: 20, batch: 100_000 }
/** What one `run_tests` call may run, and for how long; sandbox.ts enforces them. */
export const sandboxLimits = { files: 20, msPerFile: 2000, memory: 64 * 1024 * 1024, stack: 1024 * 1024, moduleBytes: 200_000 }
export const testFilePattern = /\.(test|spec)\.(ts|mts|js|mjs)$/

export const toolSpecs: Record<string, ToolDefinition> = {
  list_files: {
    name: 'list_files', risk: 'read',
    description: 'List files and folders in the workspace, recursively. Folders end with a slash.',
    parameters: { type: 'object', properties: { path: { type: 'string', description: 'Folder relative to the workspace root. Defaults to the root.' } } },
  },
  read_file: {
    name: 'read_file', risk: 'read',
    description: 'Read a text file from the workspace, optionally only some lines.',
    parameters: { type: 'object', required: ['path'], properties: { path: { type: 'string' }, start_line: { type: 'integer', minimum: 1 }, end_line: { type: 'integer', minimum: 1 } } },
  },
  search: {
    name: 'search', risk: 'read',
    description: 'Find lines containing some text (case-insensitive) across workspace files.',
    parameters: { type: 'object', required: ['query'], properties: { query: { type: 'string' }, path: { type: 'string', description: 'Folder to search. Defaults to the root.' } } },
  },
  run_tests: {
    name: 'run_tests', risk: 'read',
    description: `Run the workspace's test files (*.test.ts, *.spec.ts and .js) and get each test's pass or failure. Tests run in a sandbox with the JavaScript language only: no packages, network, timers or files beyond the workspace modules they import. Use test, it, describe and expect as globals, or import them from vitest or node:test; node:assert works too. JSX is not supported. Up to ${sandboxLimits.files} files per call.`,
    parameters: { type: 'object', properties: { path: { type: 'string', description: 'A test file, or a folder to search for test files. Defaults to the root.' } } },
  },
  write_file: {
    name: 'write_file', risk: 'write',
    description: 'Create or replace one text file in the workspace copy. Use it to change an existing file; the user approves each call. Their own files are never changed.',
    parameters: { type: 'object', required: ['path', 'content'], properties: { path: { type: 'string' }, content: { type: 'string', description: 'The complete new file content.' } } },
  },
  create_files: {
    name: 'create_files', risk: 'write',
    description: `Create several new text files at once, such as the files of a new app or feature. The user approves the whole batch in one step. Every path must be new; use write_file to change an existing file. Up to ${toolLimits.batchFiles} files and ${toolLimits.batch} characters per call; call it again for more.`,
    parameters: { type: 'object', required: ['files'], properties: { files: { type: 'array', items: { type: 'object', required: ['path', 'content'], properties: { path: { type: 'string' }, content: { type: 'string', description: 'The complete file content.' } } } } } },
  },
}

/** The executable tool names in an agent's list; other names stay illustrative. Permission to write files includes creating several at once. */
export const toolNamesFor = (names: string[]) => [...new Set(names.flatMap(name => name === 'write_file' ? [name, 'create_files'] : [name]))].filter(name => Object.hasOwn(toolSpecs, name))

/** A short trace title for a call, such as "read_file src/App.tsx" or "search “TODO” in server". */
export function describeCall(name: string, args: Record<string, unknown>) {
  const path = typeof args.path === 'string' && args.path.trim() && args.path.trim() !== '.' ? args.path.trim().slice(0, 120) : ''
  if (Array.isArray(args.files)) return name === 'create_files' ? `create ${args.files.length} file${args.files.length === 1 ? '' : 's'}` : name
  const query = typeof args.query === 'string' ? `“${args.query.slice(0, 80)}”` : ''
  const target = query ? `${query}${path ? ` in ${path}` : ''}` : path
  return `${name}${target ? ` ${target}` : ''}`
}
