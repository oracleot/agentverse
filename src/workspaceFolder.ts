import { cleanPath, skipReason, workspaceLimits, type WorkspaceFile } from '../shared/workspace.ts'

/** A browser `File` from a folder picker: its path inside the chosen folder starts with the folder's name. */
type PickedFile = { name: string; size: number; webkitRelativePath: string; text: () => Promise<string> }
export type FolderReading = { name: string; files: WorkspaceFile[]; skipped: number; bytes: number }

/**
 * Reads a folder the user picked, keeping only text files the agents may read.
 * Dependencies, build output, secrets, binaries and large files are left out here,
 * before anything leaves the browser; the runtime checks the same rules again.
 */
export async function readFolder(picked: ArrayLike<PickedFile>): Promise<FolderReading> {
  const all = Array.from(picked)
  const name = all[0]?.webkitRelativePath.split('/')[0] || 'workspace'
  const files: WorkspaceFile[] = []
  let skipped = 0, bytes = 0
  for (const file of all.sort((a, b) => a.webkitRelativePath.localeCompare(b.webkitRelativePath))) {
    const path = cleanPath(file.webkitRelativePath.split('/').slice(1).join('/'))
    if (!path || skipReason(path, file.size) || files.length >= workspaceLimits.files || bytes + file.size > workspaceLimits.bytes) { skipped++; continue }
    const content = await file.text()
    if (content.includes('\0')) { skipped++; continue }
    files.push({ path, content })
    bytes += file.size
  }
  return { name: name.slice(0, workspaceLimits.name), files, skipped, bytes }
}
