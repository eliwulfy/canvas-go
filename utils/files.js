// Unique file name within one download/ZIP ("x.pdf", "x (2).pdf", ...). `used` is a Set shared per ZIP.
// Compared case-insensitively: Windows and macOS would overwrite "A.pdf" with "a.pdf" when extracting.
export function uniqueName(name, used) {
  const dot = name.lastIndexOf('.');
  const base = dot > 0 ? name.slice(0, dot) : name;
  const ext = dot > 0 ? name.slice(dot) : '';
  let out = name;
  for (let i = 2; used.has(out.toLowerCase()); i++) out = `${base} (${i})${ext}`;
  used.add(out.toLowerCase());
  return out;
}
