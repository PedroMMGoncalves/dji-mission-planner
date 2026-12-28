/** SHA-256 de um texto em UTF-8, em hexadecimal (o `sha256sum` do ficheiro com esse texto). */
export async function sha256Hex(text) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('')
}
