import { useEffect, useState } from 'react';
import { Lock, KeyRound, ShieldCheck } from 'lucide-react';

interface AdminAuthModalProps {
  onAuthenticated: (token: string) => void;
  onCancel: () => void;
}

export function AdminAuthModal({ onAuthenticated, onCancel }: AdminAuthModalProps) {
  const [requiresSetup, setRequiresSetup] = useState<boolean>(false);
  const [envConfigured, setEnvConfigured] = useState<boolean>(false);
  const [isLoadingStatus, setIsLoadingStatus] = useState<boolean>(true);

  const [passcode, setPasscode] = useState<string>('');
  const [confirmPasscode, setConfirmPasscode] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    fetch('/api/admin/auth/status')
      .then((res) => res.json())
      .then((data: { requiresSetup: boolean; envConfigured: boolean }) => {
        setRequiresSetup(Boolean(data.requiresSetup));
        setEnvConfigured(Boolean(data.envConfigured));
      })
      .catch(() => {
        setErrorMsg('Gagal memeriksa status autentikasi server.');
      })
      .finally(() => setIsLoadingStatus(false));
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (passcode.trim().length < 4) {
      setErrorMsg('Kata sandi atau PIN admin minimal 4 karakter.');
      return;
    }

    if (requiresSetup && passcode.trim() !== confirmPasscode.trim()) {
      setErrorMsg('Konfirmasi kata sandi tidak cocok.');
      return;
    }

    setIsSubmitting(true);
    try {
      const endpoint = requiresSetup ? '/api/admin/auth/setup' : '/api/admin/auth/login';
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ passcode: passcode.trim() }),
      });

      const body = (await res.json()) as { token?: string; error?: string };
      if (!res.ok || !body.token) {
        setErrorMsg(body.error || 'Autentikasi admin gagal.');
        return;
      }

      onAuthenticated(body.token);
    } catch {
      setErrorMsg('Gagal menghubungi server autentikasi.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <main className="min-h-[calc(100vh-4rem)] bg-[#FAFBF9] flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-md bg-white border border-emerald-950/10 rounded-2xl p-6 sm:p-8">
        <div className="flex items-center gap-3 mb-5">
          <div className="w-10 h-10 rounded-xl bg-[#F2F5F3] border border-emerald-950/10 flex items-center justify-center text-[#047857]">
            {requiresSetup ? <KeyRound className="w-5 h-5" /> : <Lock className="w-5 h-5" />}
          </div>
          <div>
            <h1 className="font-display text-xl font-bold text-[#0F1F1A]">
              {requiresSetup ? 'Buat PIN / Sandi Admin Pertama' : 'Login Panel Admin Masjid'}
            </h1>
            <p className="text-xs text-[#4A5D55]">
              {requiresSetup
                ? 'Atur kata sandi pengelola untuk mengamankan dashboard.'
                : 'Masukkan PIN atau kata sandi khusus takmir / admin.'}
            </p>
          </div>
        </div>

        {isLoadingStatus ? (
          <div className="space-y-3 py-4">
            <div className="h-10 bg-[#F2F5F3] rounded-lg animate-pulse" />
            <div className="h-10 bg-[#F2F5F3] rounded-lg animate-pulse" />
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            {requiresSetup ? (
              <div className="p-3 rounded-lg bg-[#F2F5F3] text-xs text-[#4A5D55]">
                Variabel <span className="font-mono text-[#0F1F1A]">ADMIN_PASSCODE</span> belum diatur di environment. Silakan buat kata sandi admin awal sekarang (atau atur <span className="font-mono">ADMIN_PASSCODE</span> di Secrets).
              </div>
            ) : envConfigured ? (
              <div className="p-3 rounded-lg bg-[#F2F5F3] text-xs text-[#4A5D55] flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-[#047857] shrink-0" />
                <span>Menggunakan verifikasi <span className="font-mono">ADMIN_PASSCODE</span> server.</span>
              </div>
            ) : null}

            <div>
              <label
                htmlFor="admin-passcode"
                className="block text-sm font-medium text-[#0F1F1A] mb-1.5"
              >
                {requiresSetup ? 'PIN / Kata Sandi Admin Baru' : 'PIN / Kata Sandi Admin'}
              </label>
              <input
                id="admin-passcode"
                type="password"
                value={passcode}
                onChange={(e) => setPasscode(e.target.value)}
                placeholder="Minimal 4 karakter"
                autoComplete={requiresSetup ? 'new-password' : 'current-password'}
                className="w-full px-3.5 py-2.5 min-h-[44px] text-base sm:text-sm bg-[#FAFBF9] border border-emerald-950/15 rounded-lg text-[#0F1F1A] focus:outline-none focus:ring-2 focus:ring-[#047857]"
                required
              />
            </div>

            {requiresSetup ? (
              <div>
                <label
                  htmlFor="admin-passcode-confirm"
                  className="block text-sm font-medium text-[#0F1F1A] mb-1.5"
                >
                  Ulangi PIN / Kata Sandi
                </label>
                <input
                  id="admin-passcode-confirm"
                  type="password"
                  value={confirmPasscode}
                  onChange={(e) => setConfirmPasscode(e.target.value)}
                  placeholder="Ketik ulang kata sandi"
                  autoComplete="new-password"
                  className="w-full px-3.5 py-2.5 min-h-[44px] text-base sm:text-sm bg-[#FAFBF9] border border-emerald-950/15 rounded-lg text-[#0F1F1A] focus:outline-none focus:ring-2 focus:ring-[#047857]"
                  required
                />
              </div>
            ) : null}

            {errorMsg ? (
              <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs sm:text-sm text-red-800">
                {errorMsg}
              </div>
            ) : null}

            <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={onCancel}
                className="w-full sm:w-auto min-h-[44px] px-4 py-2.5 text-sm font-medium text-[#4A5D55] hover:text-[#0F1F1A] rounded-lg transition-colors cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full sm:w-auto min-h-[44px] px-5 py-2.5 text-sm font-medium text-white bg-[#047857] hover:bg-[#065F46] disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
              >
                {isSubmitting
                  ? 'Memproses...'
                  : requiresSetup
                  ? 'Simpan & Masuk Dashboard'
                  : 'Masuk Dashboard'}
              </button>
            </div>
          </form>
        )}
      </div>
    </main>
  );
}
