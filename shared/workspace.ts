/**
 * What a workspace may contain. The browser applies these rules before uploading a
 * chosen folder, and the runtime applies them again to whatever it receives.
 */
export const workspaceLimits = { files: 2000, bytes: 20_000_000, fileBytes: 1_000_000, path: 300, name: 64 }
/** A file sent from the browser: a relative path with forward slashes, and its text. */
export type WorkspaceFile = { path: string; content: string }
/** What the runtime reports about a session's workspace. */
export type WorkspaceInfo = { name: string; files: number }

const skippedFolders = new Set(['node_modules', '.git', '.hg', '.svn', 'dist', 'build', 'out', '.next', '.nuxt', '.cache', 'coverage', '.venv', 'venv', '__pycache__', '.turbo', '.idea', '.vscode'])
const secretFile = /^\.env(?!\.example$)|\.env$|^\.(npmrc|netrc|pypirc)$|\.(pem|key|p12|pfx|keystore|jks)$|^id_(rsa|dsa|ecdsa|ed25519)|^credentials(\.json)?$/i
const binaryFile = /\.(png|jpe?g|gif|webp|avif|ico|bmp|tiff?|pdf|zip|gz|tgz|bz2|xz|7z|rar|jar|war|exe|dll|so|dylib|bin|o|a|class|pyc|wasm|woff2?|ttf|otf|eot|mp[34]|mov|avi|webm|wav|ogg|flac|psd|sketch|fig|db|sqlite3?|lockb|DS_Store)$/i

/** Why a file is left out of a workspace, or null to keep it. */
export function skipReason(path: string, size = 0): 'folder' | 'secret' | 'binary' | 'size' | null {
  const parts = path.split('/')
  // Case-insensitive, since macOS and Windows treat `.GIT` as `.git`.
  if (parts.slice(0, -1).some(part => skippedFolders.has(part.toLowerCase()))) return 'folder'
  const name = parts.at(-1) || ''
  if (secretFile.test(name)) return 'secret'
  if (binaryFile.test(name)) return 'binary'
  if (size > workspaceLimits.fileBytes) return 'size'
  return null
}

/** A safe relative path (forward slashes, no `..`, no absolute or empty parts), or null. */
export function cleanPath(path: unknown) {
  if (typeof path !== 'string' || !path || path.length > workspaceLimits.path || /[\0\\:]/.test(path) || path.startsWith('/')) return null
  const parts = path.split('/')
  return parts.every(part => part && part !== '.' && part !== '..') ? parts.join('/') : null
}

/**
 * The files of an uploaded folder a workspace keeps. Invalid or repeated paths are refused; files the rules
 * leave out, and any past the count or size limits, are counted as skipped.
 */
export function cleanWorkspace(files: unknown[]): { kept: WorkspaceFile[]; skipped: number } {
  const kept: WorkspaceFile[] = []
  const seen = new Set<string>()
  const encoder = new TextEncoder()
  let bytes = 0, skipped = 0
  for (const file of files as Partial<WorkspaceFile>[]) {
    const path = cleanPath(file?.path)
    if (!path || typeof file.content !== 'string' || seen.has(path)) throw new Error('The folder contains an invalid or repeated file path.')
    seen.add(path)
    const size = encoder.encode(file.content).length
    if (skipReason(path, size) || file.content.includes('\0') || kept.length >= workspaceLimits.files || bytes + size > workspaceLimits.bytes) { skipped++; continue }
    kept.push({ path, content: file.content })
    bytes += size
  }
  return { kept, skipped }
}

/**
 * Why an agent may not write a path, or null to allow it. Writes stay out of the folders
 * and secret files uploads leave out: approved files are downloaded into the user's project,
 * where a `.git` hook, editor task or `.npmrc` could run code or redirect installs.
 */
export function unwritableReason(path: string): 'folder' | 'secret' | null {
  const parts = path.split('/')
  if (parts.some(part => skippedFolders.has(part.toLowerCase()))) return 'folder'
  return secretFile.test(parts.at(-1) || '') ? 'secret' : null
}
