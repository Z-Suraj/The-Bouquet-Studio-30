const UPI_ID_REGEX = /^[a-zA-Z0-9._-]{2,64}@[a-zA-Z0-9.-]{2,64}$/;

export function isValidUpiId(upiId?: string | null): boolean {
  if (!upiId || typeof upiId !== 'string') return false;
  const trimmed = upiId.trim();
  if (!UPI_ID_REGEX.test(trimmed)) return false;
  // Ensure it's not just a phone number without a valid PSP handle
  const [, handle] = trimmed.split('@');
  return Boolean(handle && /[a-zA-Z]/.test(handle));
}

/**
 * Builds an NPCI-compliant UPI deep-link URI:
 * - Keeps '@' literal in `pa` (some Indian UPI PSP apps reject '%40')
 * - Strips parentheses/punctuation from `pn` and encodes spaces as '%20' (not '+')
 * - Uses exact 2-decimal INR amount and order reference in `tn`
 */
export function buildUpiPaymentUri(params: {
  upiId: string;
  receiverName: string;
  amountInr: number;
  orderNumber: string;
}): string {
  const pa = params.upiId.trim();
  const cleanName =
    params.receiverName
      .replace(/[^a-zA-Z0-9\s.-]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim() || 'The Bouquet Studio 30';
  const am = Math.max(1, Number(params.amountInr)).toFixed(2);
  const tr = params.orderNumber.replace(/[^a-zA-Z0-9_-]/g, '').trim();
  const tn = `Order ${tr}`;

  return `upi://pay?pa=${pa}&pn=${encodeURIComponent(cleanName)}&am=${am}&cu=INR&tn=${encodeURIComponent(
    tn
  )}`;
}

export function isValidUtrReference(utr?: string | null): boolean {
  if (!utr || typeof utr !== 'string') return false;
  return /^[a-zA-Z0-9_-]{6,32}$/.test(utr.trim());
}
