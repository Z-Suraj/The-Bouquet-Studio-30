import React, { useState } from 'react';
import { Check, Instagram, Mail, MapPin, MessageCircle } from 'lucide-react';
import { BRAND } from '../data/catalog';
import { useStore } from '../context/StoreContext';
import { buildWhatsAppClickToChatUrl } from '../utils/whatsapp';
import { ChapterRibbonHeader } from '../components/storefront/SatinRibbonDivider';

export function ContactPage() {
  const { submitContactMessage, showToast } = useStore();
  const [form, setForm] = useState({
    name: '',
    email: '',
    phone: '',
    subject: 'Custom Bouquet / Event Inquiry',
    message: '',
  });
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [sent, setSent] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (form.name.trim().length < 2) {
      setError('Please enter your name.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) {
      setError('Please enter a valid email address.');
      return;
    }
    if (form.message.trim().length < 6) {
      setError('Please share a brief message so we can assist you.');
      return;
    }

    setSubmitting(true);
    try {
      await submitContactMessage(form);
      setSent(true);
      showToast('Your message has been sent to The Bouquet Studio 30.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send message right now.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="paper-grain min-h-screen py-12 lg:py-16">
      <div className="mx-auto max-w-[1160px] px-5 sm:px-8">
        <ChapterRibbonHeader
          chapter="Studio Concierge"
          title="Get in touch with our studio"
          subtitle="Have questions about bulk gifting, Polaroid photo submissions, or delivery timelines across India? Write to us directly."
        />

        <div className="mt-12 grid grid-cols-1 gap-8 lg:grid-cols-12">
          <div className="space-y-6 lg:col-span-5">
            <div className="rounded-[2rem] border border-[#D88CA0]/25 bg-white p-7 space-y-5">
              <div className="flex items-start gap-3.5">
                <MessageCircle className="mt-0.5 h-5 w-5 text-[#C2185B]" />
                <div>
                  <h2 className="text-sm font-semibold text-[#512D3B]">WhatsApp Studio Concierge</h2>
                  <a
                    href={buildWhatsAppClickToChatUrl(
                      'Hello The Bouquet Studio 30! I would like to inquire about an order or bulk gifting.',
                      BRAND.whatsappNumber
                    )}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-0.5 block text-sm font-medium text-[#C2185B] hover:underline"
                  >
                    {BRAND.whatsappDisplay} · Chat on WhatsApp
                  </a>
                </div>
              </div>

              <div className="flex items-start gap-3.5">
                <Instagram className="mt-0.5 h-5 w-5 text-[#C2185B]" />
                <div>
                  <h2 className="text-sm font-semibold text-[#512D3B]">Instagram Direct</h2>
                  <a
                    href={BRAND.instagramUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-0.5 block text-sm text-[#C2185B] hover:underline"
                  >
                    {BRAND.instagramHandle}
                  </a>
                </div>
              </div>

              <div className="flex items-start gap-3.5">
                <MapPin className="mt-0.5 h-5 w-5 text-[#C2185B]" />
                <div>
                  <h2 className="text-sm font-semibold text-[#512D3B]">Service Region</h2>
                  <p className="mt-0.5 text-sm text-[#512D3B]/75">
                    Handcrafted in India · Pan-India Gifting (INR ₹)
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3.5">
                <Mail className="mt-0.5 h-5 w-5 text-[#C2185B]" />
                <div>
                  <h2 className="text-sm font-semibold text-[#512D3B]">Studio Support</h2>
                  <p className="mt-0.5 text-sm text-[#512D3B]/75">
                    Messages submitted here are delivered privately to the studio admin desk.
                  </p>
                </div>
              </div>
            </div>
          </div>

          <div className="rounded-[2rem] border border-[#D88CA0]/25 bg-white p-7 sm:p-9 lg:col-span-7">
            {sent ? (
              <div className="py-10 text-center">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#FCE4EC] text-[#C2185B]">
                  <Check className="h-6 w-6" />
                </div>
                <h2 className="mt-4 font-editorial text-3xl font-semibold text-[#512D3B]">
                  Message Received
                </h2>
                <p className="mt-2 text-sm text-[#512D3B]/75">
                  Thank you for writing to {BRAND.name}. We will get back to you shortly.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setSent(false);
                    setForm({ ...form, message: '' });
                  }}
                  className="mt-6 rounded-full border border-[#D88CA0]/50 px-5 py-2 text-xs font-medium text-[#512D3B]"
                >
                  Send another message
                </button>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label htmlFor="c-name" className="block text-xs font-medium text-[#512D3B]">
                      Your Name *
                    </label>
                    <input
                      id="c-name"
                      type="text"
                      required
                      value={form.name}
                      onChange={(e) => setForm({ ...form, name: e.target.value })}
                      className="mt-1.5 w-full rounded-xl border border-[#D88CA0]/40 bg-[#FFF9FB] px-4 py-2.5 text-sm text-[#512D3B]"
                    />
                  </div>
                  <div>
                    <label htmlFor="c-email" className="block text-xs font-medium text-[#512D3B]">
                      Email Address *
                    </label>
                    <input
                      id="c-email"
                      type="email"
                      required
                      value={form.email}
                      onChange={(e) => setForm({ ...form, email: e.target.value })}
                      className="mt-1.5 w-full rounded-xl border border-[#D88CA0]/40 bg-[#FFF9FB] px-4 py-2.5 text-sm text-[#512D3B]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label htmlFor="c-phone" className="block text-xs font-medium text-[#512D3B]">
                      Phone / WhatsApp (Optional)
                    </label>
                    <input
                      id="c-phone"
                      type="tel"
                      value={form.phone}
                      onChange={(e) => setForm({ ...form, phone: e.target.value })}
                      className="mt-1.5 w-full rounded-xl border border-[#D88CA0]/40 bg-[#FFF9FB] px-4 py-2.5 text-sm text-[#512D3B]"
                    />
                  </div>
                  <div>
                    <label htmlFor="c-subject" className="block text-xs font-medium text-[#512D3B]">
                      Subject
                    </label>
                    <input
                      id="c-subject"
                      type="text"
                      value={form.subject}
                      onChange={(e) => setForm({ ...form, subject: e.target.value })}
                      className="mt-1.5 w-full rounded-xl border border-[#D88CA0]/40 bg-[#FFF9FB] px-4 py-2.5 text-sm text-[#512D3B]"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="c-message" className="block text-xs font-medium text-[#512D3B]">
                    Message *
                  </label>
                  <textarea
                    id="c-message"
                    rows={4}
                    required
                    value={form.message}
                    onChange={(e) => setForm({ ...form, message: e.target.value })}
                    className="mt-1.5 w-full rounded-xl border border-[#D88CA0]/40 bg-[#FFF9FB] px-4 py-2.5 text-sm text-[#512D3B]"
                  />
                </div>

                {error && (
                  <p role="alert" className="rounded-xl bg-[#FCE4EC] px-4 py-2.5 text-xs font-medium text-[#C2185B]">
                    {error}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="rounded-full bg-[#C2185B] px-7 py-3 text-sm font-medium text-white hover:bg-[#a6144d] disabled:opacity-60"
                >
                  {submitting ? 'Sending…' : 'Send Message'}
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
