// Escapes text for HTML (all slide and list markup is built from strings).
export const esc = (x: unknown): string =>
  String(x ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#39;')

// Two-digit song numbers: 1 → "01".
export const num = (x: unknown): string => String(x).padStart(2, '0')
