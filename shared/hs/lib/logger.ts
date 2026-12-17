export function logger(name: string) {
  const p = `[${name}]`;
  return {
    info: (...a: unknown[]) => console.info(p, ...a),
    warn: (...a: unknown[]) => console.warn(p, ...a),
    error: (...a: unknown[]) => console.error(p, ...a),
  };
}
