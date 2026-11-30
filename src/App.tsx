import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { Navbar, type PortalSection } from './components/Navbar';
import { PortalView } from './components/PortalView';
import { getOrCreateDeviceId } from './lib/device';
import type { PortalPublicInfo } from './types';

const AdminAuthModal = lazy(() =>
  import('./components/AdminAuthModal').then((m) => ({ default: m.AdminAuthModal }))
);
const AdminDashboard = lazy(() =>
  import('./components/AdminDashboard').then((m) => ({ default: m.AdminDashboard }))
);

export default function App() {
  const [activeView, setActiveView] = useState<'portal' | 'admin'>('portal');
  const [portalSection, setPortalSection] = useState<PortalSection>('home');
  const [adminToken, setAdminToken] = useState<string | null>(null);
  const [portalInfo, setPortalInfo] = useState<PortalPublicInfo | null>(null);
  const [isLoadingPortal, setIsLoadingPortal] = useState<boolean>(true);

  const loadPortalInfo = useCallback(async () => {
    try {
      const deviceId = getOrCreateDeviceId();
      const res = await fetch(`/api/portal/public?deviceId=${encodeURIComponent(deviceId)}`);
      if (res.ok) {
        const json = (await res.json()) as PortalPublicInfo;
        setPortalInfo(json);
      }
    } catch {
      // Ignore transient network errors; fallback defaults remain active
    } finally {
      setIsLoadingPortal(false);
    }
  }, []);

  useEffect(() => {
    void loadPortalInfo();
  }, [loadPortalInfo]);

  const handleLogoutAdmin = useCallback(() => {
    if (adminToken) {
      void fetch('/api/admin/auth/logout', {
        method: 'POST',
        headers: { Authorization: `Bearer ${adminToken}` },
      });
    }
    setAdminToken(null);
    setActiveView('portal');
  }, [adminToken]);

  const handleSelectPortalSection = useCallback((section: PortalSection) => {
    setPortalSection(section);
    setActiveView('portal');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  return (
    <div
      className={
        activeView === 'portal'
          ? 'h-[100dvh] lg:min-h-screen lg:h-auto overflow-hidden lg:overflow-visible flex flex-col bg-islamic-pattern text-[#0F1F1A]'
          : 'min-h-screen flex flex-col bg-islamic-pattern text-[#0F1F1A]'
      }
    >
      <Navbar
        masjidName={portalInfo?.masjidName ?? 'Masjid Al-Mujahidin'}
        logoUrl={portalInfo?.logoImageUrl || '/assets/aistudio/Desain_tanpa_judul_f7119583.png'}
        activeView={activeView}
        portalSection={portalSection}
        onSelectPortalSection={handleSelectPortalSection}
        onNavigateView={(view) => setActiveView(view)}
      />

      {activeView === 'portal' ? (
        <PortalView
          portalInfo={portalInfo}
          isLoadingPortal={isLoadingPortal}
          activeSection={portalSection}
          onSelectSection={handleSelectPortalSection}
          onRefreshPortal={loadPortalInfo}
        />
      ) : (
        <Suspense
          fallback={
            <main className="flex-1 flex items-center justify-center p-8 text-sm text-[#4A5D55]">
              Memuat panel admin...
            </main>
          }
        >
          {adminToken ? (
            <AdminDashboard
              token={adminToken}
              onLogout={handleLogoutAdmin}
              onSettingsUpdated={loadPortalInfo}
            />
          ) : (
            <AdminAuthModal
              onAuthenticated={(token) => setAdminToken(token)}
              onCancel={() => setActiveView('portal')}
            />
          )}
        </Suspense>
      )}
    </div>
  );
}
