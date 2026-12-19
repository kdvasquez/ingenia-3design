/**
 * Phone numbers. Peruvian mobiles (9 digits starting with 9) work as-is; anyone else writes their country code.
 * The server applies the same rules (normalize_phone in api/main.py) and always has the final say.
 */
export const PHONE_HINT = 'Perú: 9 dígitos. Otro país: con código, por ejemplo +1 831 555 1234.';
export const PHONE_ERROR =
  'Escribe tu celular de Perú (9 dígitos) o con código de país, por ejemplo +1 831 555 1234.';

/** "941 411 955" -> "+51941411955", "+1 (831) 555-1234" -> "+18315551234", anything invalid -> null. */
export function normalizePhone(raw: string): string | null {
  let s = raw.trim();
  let digits = s.replace(/\D/g, '');
  if (s.startsWith('00')) {
    // 0051 941 411 955 -> +51 941 411 955
    s = '+';
    digits = digits.slice(2);
  }
  if (s.startsWith('+')) {
    const ok = digits.startsWith('51')
      ? digits.length === 11 && digits[2] === '9'
      : digits.length >= 8 && digits.length <= 15 && !digits.startsWith('0');
    return ok ? '+' + digits : null;
  }
  if (digits.length === 9 && digits[0] === '9') return '+51' + digits;
  if (digits.length === 11 && digits.startsWith('51') && digits[2] === '9') return '+' + digits;
  return null;
}

/** Digits for a wa.me link. Numbers saved before country codes existed (no "+") are treated as Peruvian. */
export function waDigits(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (phone.trim().startsWith('+')) return digits;
  return digits.length === 11 && digits.startsWith('51') ? digits : '51' + digits;
}
