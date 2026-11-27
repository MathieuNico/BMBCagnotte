const euro = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' });
const wholeEuro = new Intl.NumberFormat('fr-FR', {
  style: 'currency',
  currency: 'EUR',
  maximumFractionDigits: 0,
});

/** « 12 € » ou « 12,50 € » */
export function formatEuros(cents: number): string {
  return (cents % 100 === 0 ? wholeEuro : euro).format(cents / 100);
}

/** « 2 », « 2,5 », « 12.50 € » → centimes. null si la saisie est invalide. */
export function parseEuros(input: string): number | null {
  const s = input.replace(/[\s€]/g, '').replace(',', '.');
  if (!/^\d{1,6}(\.\d{0,2})?$/.test(s)) return null;
  return Math.round(Number(s) * 100);
}

export function centsToInput(cents: number): string {
  return cents % 100 === 0 ? String(cents / 100) : (cents / 100).toFixed(2).replace('.', ',');
}

export function isoDate(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function today(): string {
  return isoDate(new Date());
}

export function parseDate(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function formatDate(iso: string): string {
  return parseDate(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
}

/** « 2026-11 » → « Novembre 2026 », ou « Nov. » en version courte */
export function formatMonth(month: string, short = false): string {
  const text = parseDate(`${month}-01`).toLocaleDateString(
    'fr-FR',
    short ? { month: 'short' } : { month: 'long', year: 'numeric' },
  );
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function plural(n: number, word: string): string {
  return `${n} ${word}${n > 1 ? 's' : ''}`;
}

export function uid(): string {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  // Repli pour les contextes non sécurisés (test sur téléphone en http)
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

export function normalizeCode(code: string): string {
  return code.toUpperCase().replace(/[^A-Z0-9]/g, '');
}

export function formatCode(code: string): string {
  return code.length === 10 ? `${code.slice(0, 5)}-${code.slice(5)}` : code;
}
