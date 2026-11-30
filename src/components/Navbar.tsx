import { Lock } from 'lucide-react';

export type PortalSection = 'home' | 'wifi' | 'activities' | 'donation';

interface NavbarProps {
  masjidName: string;
  logoUrl?: string;
  activeView: 'portal' | 'admin';
  portalSection: PortalSection;
  onSelectPortalSection: (section: PortalSection) => void;
  onNavigateView: (view: 'portal' | 'admin') => void;
}

const NAV_ITEMS: Array<{ id: PortalSection; label: string; mobileLabel: string }> = [
  { id: 'home', label: 'Halaman Utama', mobileLabel: 'Utama' },
  { id: 'wifi', label: 'Portal WiFi', mobileLabel: 'WiFi' },
  { id: 'activities', label: 'Kegiatan Masjid', mobileLabel: 'Kegiatan' },
  { id: 'donation', label: 'Donasi Masjid', mobileLabel: 'Donasi' },
];

export function Navbar({
  masjidName,
  logoUrl,
  activeView,
  portalSection,
  onSelectPortalSection,
  onNavigateView,
}: NavbarProps) {
  return (
    <>
      <header className="sticky top-0 z-30 shrink-0 bg-[#FAFBF9]/95 backdrop-blur-sm border-b border-emerald-950/10">
        <div className="max-w-6xl mx-auto px-3.5 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-3 sm:gap-8">
          <button
            type="button"
            onClick={() => onSelectPortalSection('home')}
            className="flex items-center gap-2 sm:gap-2.5 text-left min-w-0 flex-1 md:flex-none cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#047857] rounded-sm"
          >
            {logoUrl ? (
              <img
                src={logoUrl}
                alt={`Logo ${masjidName}`}
                referrerPolicy="no-referrer"
                className="w-8 h-8 sm:w-10 sm:h-10 rounded-full object-cover shrink-0 bg-white border border-emerald-950/10"
              />
            ) : null}
            <span className="flex flex-col min-w-0">
              <span className="font-display text-sm sm:text-base lg:text-lg font-bold tracking-tight text-[#0F1F1A] leading-tight truncate">
                {masjidName}
              </span>
              <span className="text-[10px] sm:text-[11px] font-normal text-[#4A5D55] leading-tight truncate mt-0.5">
                Jl. Sadar Raya RT 03/02 Ciganjur, Jakarta Selatan
              </span>
            </span>
          </button>

          <nav
            aria-label="Navigasi Utama"
            className="hidden md:flex items-center gap-6 text-sm font-medium text-[#4A5D55]"
          >
            {NAV_ITEMS.map((item) => {
              const isActive = activeView === 'portal' && portalSection === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectPortalSection(item.id)}
                  className={`transition-colors whitespace-nowrap shrink-0 cursor-pointer underline-offset-8 ${
                    isActive
                      ? 'text-[#047857] font-semibold underline decoration-2'
                      : 'hover:text-[#0F1F1A] hover:underline'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          <div className="shrink-0">
            {activeView === 'portal' ? (
              <button
                type="button"
                onClick={() => onNavigateView('admin')}
                aria-label="Akses Panel Admin"
                title="Panel Admin"
                className="inline-flex items-center justify-end gap-1.5 px-2.5 py-1.5 min-w-[48px] sm:min-w-[78px] min-h-[36px] sm:min-h-[40px] text-xs font-medium text-[#4A5D55] hover:text-[#0F1F1A] hover:bg-[#F2F5F3] border border-transparent hover:border-emerald-950/15 rounded-lg opacity-0 hover:opacity-100 focus-visible:opacity-100 active:opacity-100 transition-opacity duration-200 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#047857]"
              >
                <Lock className="w-3.5 h-3.5 text-[#047857]" aria-hidden="true" />
                <span>Admin</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onNavigateView('portal')}
                className="px-3 sm:px-4 py-1.5 sm:py-2 min-h-[36px] sm:min-h-[40px] text-xs sm:text-sm font-medium text-[#0F1F1A] bg-white border border-emerald-950/15 hover:bg-[#F2F5F3] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#047857]"
              >
                Kembali ke Portal
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Single-row compact mobile navigation */}
      {activeView === 'portal' ? (
        <nav
          aria-label="Menu Portal Mobile"
          className="md:hidden shrink-0 bg-white border-b border-emerald-950/10 px-3 py-1.5"
        >
          <div className="grid grid-cols-4 gap-1">
            {NAV_ITEMS.map((item) => {
              const isActive = portalSection === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectPortalSection(item.id)}
                  className={`min-h-[38px] px-1.5 py-1.5 text-xs font-medium rounded-md whitespace-nowrap transition-colors cursor-pointer ${
                    isActive
                      ? 'bg-[#047857] text-white'
                      : 'text-[#4A5D55] hover:text-[#0F1F1A] hover:bg-[#FAFBF9]'
                  }`}
                >
                  {item.mobileLabel}
                </button>
              );
            })}
          </div>
        </nav>
      ) : null}
    </>
  );
}
