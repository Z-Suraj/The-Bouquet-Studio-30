import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { OCCASION_COLLECTIONS, SHOP_COLLECTIONS } from '../data/catalog';
import { filterAndSortProducts } from '../utils/commerce';
import { ChapterRibbonHeader } from '../components/storefront/SatinRibbonDivider';

export function CollectionsPage() {
  const { products } = useStore();

  return (
    <div className="paper-grain min-h-screen py-12 lg:py-16">
      <div className="mx-auto max-w-[1340px] px-4 sm:px-8">
        <ChapterRibbonHeader
          chapter="Curated Lookbook"
          title="Explore all 10 signature collections"
          subtitle="Handcrafted bouquets and keepsake hampers organized by gifting style, ribbon craft, and memory format—all drawing directly from our 22-piece studio catalogue."
        />

        {/* All 10 Curated Product Collections */}
        <div className="mt-12 grid grid-cols-1 gap-7 md:grid-cols-2">
          {SHOP_COLLECTIONS.map((col) => {
            const count = filterAndSortProducts(products, { collection: col.id }).length;
            return (
              <Link
                key={col.id}
                to={`/shop?collection=${encodeURIComponent(col.id)}`}
                className="group grid grid-cols-1 overflow-hidden rounded-[2rem] border border-[#D88CA0]/25 bg-white shadow-[0_12px_36px_rgba(81,45,59,0.05)] transition-shadow hover:shadow-[0_18px_46px_rgba(81,45,59,0.1)] sm:grid-cols-12"
              >
                <div className="aspect-[4/4] overflow-hidden bg-[#FCE4EC]/40 sm:col-span-5 sm:aspect-auto">
                  <img
                    src={col.featuredImage}
                    alt={col.name}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-105"
                  />
                </div>
                <div className="flex flex-col justify-between p-6 sm:col-span-7 sm:p-7">
                  <div>
                    <p className="text-xs font-medium tracking-wider text-[#C2185B] uppercase tabular-nums">
                      {count} {count === 1 ? 'Design' : 'Designs'}
                    </p>
                    <h2 className="mt-2 font-editorial text-2xl font-semibold text-[#512D3B] transition-colors group-hover:text-[#C2185B] sm:text-3xl">
                      {col.name}
                    </h2>
                    <p className="mt-2.5 text-sm leading-relaxed text-[#512D3B]/75">
                      {col.description}
                    </p>
                  </div>
                  <div className="mt-5 inline-flex items-center gap-2 text-xs font-medium text-[#C2185B]">
                    <span>Browse {col.name}</span>
                    <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
                  </div>
                </div>
              </Link>
            );
          })}
        </div>

        {/* Occasion Edits */}
        <div className="mt-20">
          <ChapterRibbonHeader
            chapter="Shop By Moment"
            title="Occasion-based gifting edits"
          />
          <div className="mt-10 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {OCCASION_COLLECTIONS.map((occ) => {
              const occCount = filterAndSortProducts(products, { occasion: occ.id }).length;
              return (
                <Link
                  key={occ.id}
                  to={`/shop?occasion=${encodeURIComponent(occ.id)}`}
                  className="group overflow-hidden rounded-[1.75rem] border border-[#D88CA0]/25 bg-white transition-transform hover:-translate-y-1"
                >
                  <div className="aspect-[4/5] overflow-hidden bg-[#FCE4EC]/40">
                    <img
                      src={occ.image}
                      alt={occ.title}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                    />
                  </div>
                  <div className="p-5">
                    <p className="text-[11px] font-medium tracking-wider text-[#C2185B] uppercase tabular-nums">
                      {occ.chapterNote} · {occCount} {occCount === 1 ? 'Design' : 'Designs'}
                    </p>
                    <h3 className="mt-1 font-display text-xl text-[#512D3B] group-hover:text-[#C2185B]">
                      {occ.title}
                    </h3>
                    <p className="mt-2 text-xs text-[#512D3B]/70">{occ.subtitle}</p>
                  </div>
                </Link>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
