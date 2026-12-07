import { MessageCircle } from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import { buildWhatsAppClickToChatUrl, OFFICIAL_WHATSAPP_DISPLAY } from '../../utils/whatsapp';

export function WhatsAppFloatingButton() {
  const { settings } = useStore();
  const href = buildWhatsAppClickToChatUrl(
    'Hello The Bouquet Studio 30! I would like assistance with a bouquet or gift order.',
    settings.whatsappNumber
  );

  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      aria-label={`Chat on WhatsApp (${settings.supportPhone || OFFICIAL_WHATSAPP_DISPLAY})`}
      className="fixed bottom-5 right-5 z-40 inline-flex items-center gap-2 rounded-full border border-[#D88CA0]/45 bg-[#512D3B] px-4 py-3 text-xs font-medium text-[#FFF9FB] shadow-[0_14px_34px_rgba(81,45,59,0.28)] transition-all hover:-translate-y-0.5 hover:bg-[#C2185B]"
    >
      <MessageCircle className="h-4 w-4 text-[#F8C8DC]" />
      <span className="hidden sm:inline">WhatsApp Studio</span>
    </a>
  );
}
