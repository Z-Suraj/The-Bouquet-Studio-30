export const OFFICIAL_WHATSAPP_DISPLAY = '+91 98740 41803';
export const OFFICIAL_WHATSAPP_NUMBER = '919874041803';

export function normalizeWhatsAppNumber(input?: string): string {
  const digits = (input || '').replace(/\D/g, '');
  if (!digits) return OFFICIAL_WHATSAPP_NUMBER;
  if (digits.length === 10) return `91${digits}`;
  return digits;
}

export function buildWhatsAppClickToChatUrl(message: string, phone?: string): string {
  const target = normalizeWhatsAppNumber(phone);
  return `https://wa.me/${target}?text=${encodeURIComponent(message.trim())}`;
}
