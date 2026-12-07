import { Link } from 'react-router-dom';
import { ArrowRight, Instagram } from 'lucide-react';
import { BRAND } from '../data/catalog';
import { ChapterRibbonHeader, SatinBowAccent } from '../components/storefront/SatinRibbonDivider';

export function AboutPage() {
  return (
    <div className="paper-grain min-h-screen py-12 lg:py-20">
      <div className="mx-auto max-w-[1160px] px-5 sm:px-8">
        <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <ChapterRibbonHeader
              chapter="Our Story"
              title="Little Gifts, Endless Feelings."
              subtitle={`${BRAND.name} is an independent Indian handcrafted bouquet and gifting studio dedicated to turning thoughtful gestures into keepsakes.`}
            />
            <div className="mt-6 space-y-4 text-sm leading-relaxed text-[#512D3B]/80 sm:text-base">
              <p>
                Every creation starts at our studio table—whether we are folding double-faced pink satin ribbons petal by petal, shaping velvet chenille lilies that never wilt, arranging full-size chocolate hampers, or hand-lettering vintage parchment notes.
              </p>
              <p>
                Unlike mass-produced floral warehouses, every piece in our 22-design boutique catalogue is photographed honestly from our actual studio output and assembled to order so colours, wrapping paper crispness, and personal notes feel intentional.
              </p>
            </div>
            <div className="mt-8 flex flex-wrap items-center gap-4">
              <Link
                to="/shop"
                className="inline-flex items-center gap-2 rounded-full bg-[#C2185B] px-6 py-3 text-sm font-medium text-white hover:bg-[#a6144d]"
              >
                <span>Explore Collection</span>
                <ArrowRight className="h-4 w-4" />
              </Link>
              <a
                href={BRAND.instagramUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-2 rounded-full border border-[#D88CA0]/45 bg-white px-6 py-3 text-sm font-medium text-[#512D3B] hover:border-[#C2185B] hover:text-[#C2185B]"
              >
                <Instagram className="h-4 w-4 text-[#C2185B]" />
                <span>{BRAND.instagramHandle}</span>
              </a>
            </div>
          </div>

          <div className="flex justify-center lg:col-span-5">
            <div className="rounded-[2.5rem] border border-[#D4AF37]/40 bg-white p-10 shadow-[0_24px_60px_rgba(81,45,59,0.08)]">
              <img
                src={BRAND.logo}
                alt="The Bouquet Studio 30 Official Emblem"
                referrerPolicy="no-referrer"
                className="h-64 w-64 rounded-full object-contain"
              />
            </div>
          </div>
        </div>

        {/* Craft Pillars */}
        <div className="mt-20 grid grid-cols-1 gap-6 md:grid-cols-3">
          {[
            {
              num: '01',
              title: 'Hand-Folded Craft',
              body: 'Forever chenille blossoms and satin ribbon roses shaped individually so your gift endures long after the celebration.',
            },
            {
              num: '02',
              title: 'Authentic Studio Imagery',
              body: 'Every product listing features genuine studio photographs with transparent INR pricing and permanent catalog IDs.',
            },
            {
              num: '03',
              title: 'Bespoke Personalization',
              body: 'Pair Polaroid photographs, favourite Indian chocolates, plush keepsakes, and handwritten parchment letters in one bouquet.',
            },
          ].map((pillar) => (
            <div
              key={pillar.num}
              className="rounded-[2rem] border border-[#D88CA0]/25 bg-white p-7"
            >
              <span className="font-editorial text-2xl font-semibold text-[#C2185B]">
                {pillar.num}
              </span>
              <h2 className="mt-3 font-display text-xl font-medium text-[#512D3B]">
                {pillar.title}
              </h2>
              <p className="mt-2.5 text-sm leading-relaxed text-[#512D3B]/75">{pillar.body}</p>
            </div>
          ))}
        </div>

        <div className="mt-16 flex justify-center">
          <SatinBowAccent className="h-8 w-16" />
        </div>
      </div>
    </div>
  );
}
