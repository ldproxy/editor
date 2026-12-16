// xtracfg check reports locations as "$.a.b" inside the message text, e.g.
// "$.labell is unknown for type ..." or "$.a.b: is deprecated ...".
export function yamlPathOfCheckMessage(message: string): string | null {
  const match = message.match(/\$\.(\S+)/);
  if (!match) {
    return null;
  }

  const path = match[1].endsWith(":") ? match[1].slice(0, -1) : match[1];

  return path.length > 0 ? path : null;
}
