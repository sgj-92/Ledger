// DESIGN PREVIEW ONLY: a numbered prompt stands in for iOS's action sheet.
export function choose(title: string, options: string[]): Promise<number> {
  const a = typeof window !== 'undefined' ? window.prompt(title + '\n' + options.map((o, i) => i + 1 + '. ' + o).join('\n')) : null;
  const n = Number(a) - 1;
  return Promise.resolve(n >= 0 && n < options.length ? n : -1);
}
export function askText(title: string, message: string): Promise<string> {
  const a = typeof window !== 'undefined' ? window.prompt(title + '\n' + message) : null;
  return Promise.resolve(String(a || '').trim());
}
