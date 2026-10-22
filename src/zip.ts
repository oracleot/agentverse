/**
 * A minimal ZIP writer for downloading approved changes with their folder paths.
 * Files are stored uncompressed (they are small text files), with UTF-8 names.
 */
const table = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0 })
export function crc32(data: Uint8Array) {
  let crc = 0xffffffff
  for (const byte of data) crc = table[(crc ^ byte) & 0xff] ^ (crc >>> 8)
  return (crc ^ 0xffffffff) >>> 0
}

export function zip(files: { path: string; content: string }[], date = new Date()) {
  const encoder = new TextEncoder()
  const time = (date.getHours() << 11) | (date.getMinutes() << 5) | (date.getSeconds() >> 1)
  const day = ((Math.max(1980, date.getFullYear()) - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate()
  const parts: Uint8Array[] = []
  const central: Uint8Array[] = []
  let offset = 0
  const header = (size: number, fill: (view: DataView) => void) => { const bytes = new Uint8Array(size); fill(new DataView(bytes.buffer)); return bytes }
  for (const file of files) {
    const name = encoder.encode(file.path)
    const data = encoder.encode(file.content)
    const crc = crc32(data)
    // Shared fields: version needed, UTF-8 flag, stored, time, date, CRC, sizes, name length.
    const common = (view: DataView, at: number) => {
      view.setUint16(at, 20, true); view.setUint16(at + 2, 0x0800, true); view.setUint16(at + 4, 0, true)
      view.setUint16(at + 6, time, true); view.setUint16(at + 8, day, true); view.setUint32(at + 10, crc, true)
      view.setUint32(at + 14, data.length, true); view.setUint32(at + 18, data.length, true); view.setUint16(at + 22, name.length, true)
    }
    parts.push(header(30, view => { view.setUint32(0, 0x04034b50, true); common(view, 4) }), name, data)
    central.push(header(46, view => { view.setUint32(0, 0x02014b50, true); view.setUint16(4, 20, true); common(view, 6); view.setUint32(42, offset, true) }), name)
    offset += 30 + name.length + data.length
  }
  const size = central.reduce((total, part) => total + part.length, 0)
  const end = header(22, view => { view.setUint32(0, 0x06054b50, true); view.setUint16(8, files.length, true); view.setUint16(10, files.length, true); view.setUint32(12, size, true); view.setUint32(16, offset, true) })
  return new Blob([...parts, ...central, end] as BlobPart[], { type: 'application/zip' })
}
