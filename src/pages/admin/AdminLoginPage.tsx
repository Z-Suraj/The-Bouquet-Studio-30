import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  Clock,
  Eye,
  EyeOff,
  Lock,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { BRAND } from '../../data/catalog';

export function AdminLoginPage() {
  const {
    isAdmin,
    adminVerifiedOnServer,
    authStatus,
    firebaseReady,
    ownerConfigured,
    authError,
    clearAuthError,
    unlockWithPassword,
  } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [unlocking, setUnlocking] = useState(false);

  const redirectTarget =
    (location.state as { from?: string } | null)?.from &&
    String((location.state as { from?: string }).from).startsWith('/admin') &&
    (location.state as { from?: string }).from !== '/admin/login'
      ? String((location.state as { from?: string }).from)
      : '/admin/dashboard';

  useEffect(() => {
    if (isAdmin && adminVerifiedOnServer) {
      navigate(redirectTarget, { replace: true });
    }
  }, [isAdmin, adminVerifiedOnServer, navigate, redirectTarget]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    clearAuthError();

    if (!password || password.length < 6) {
      setFormError('Please enter your studio password.');
      return;
    }

    setUnlocking(true);
    const ok = await unlockWithPassword(password);
    setUnlocking(false);
    if (ok) {
      setPassword('');
      navigate(redirectTarget, { replace: true });
    }
  };

  const activeError = formError || authError;
  const isConfigured = ownerConfigured;

  return (
    <div className="paper-grain relative flex min-h-screen items-center justify-center bg-gradient-to-b from-[#FFF9FB] via-[#FFF4F8] to-[#FCE4EC]/40 px-4 py-10 sm:px-6">
      <div className="w-full max-w-[440px] rounded-[2.25rem] border border-[#D88CA0]/40 bg-white/95 p-7 shadow-[0_28px_72px_rgba(81,45,59,0.1)] backdrop-blur-sm sm:p-10">
        {/* Official Business Emblem & Owner Identity */}
        <div className="flex flex-col items-center text-center">
          <div className="rounded-full border border-[#D4AF37]/50 bg-[#FFF9FB] p-1.5 shadow-sm">
            <img
              src={BRAND.logo}
              alt="The Bouquet Studio 30 Official Logo"
              referrerPolicy="no-referrer"
              className="h-20 w-20 rounded-full object-contain"
            />
          </div>

          <p className="mt-4 text-[11px] font-semibold tracking-[0.24em] text-[#C2185B] uppercase">
            {BRAND.name}
          </p>

          <h1 className="mt-2 font-editorial text-3xl font-semibold text-[#512D3B] sm:text-4xl">
            Welcome, Anushka.
          </h1>
          <p className="mt-2 max-w-xs text-xs leading-relaxed text-[#512D3B]/75 sm:text-sm">
            Your Studio. Your Creations. Your Business.
          </p>

          <div className="mt-4 inline-flex items-center gap-2 rounded-full border border-[#D88CA0]/35 bg-[#FFF9FB] px-3.5 py-1.5 text-xs text-[#512D3B]">
            <span className="h-2 w-2 rounded-full bg-[#C2185B]" />
            <span className="font-medium">Anushka (Gulu)</span>
            <span className="text-[#D88CA0]">·</span>
            <span className="text-[#512D3B]/70">Business Owner</span>
          </div>
        </div>

        {/* Expired Session Banner */}
        {authStatus === 'expired' && (
          <div
            role="status"
            className="mt-6 rounded-2xl border border-[#D4AF37]/50 bg-[#FFF9FB] p-4 text-xs text-[#512D3B]"
          >
            <p className="font-semibold text-[#C2185B]">Session Expired</p>
            <p className="mt-1 text-[#512D3B]/75">
              For your studio’s security, please enter your password to unlock the portal again.
            </p>
          </div>
        )}

        {/* Unconfigured Server Password State */}
        {!isConfigured ? (
          <div className="mt-7 rounded-2xl border border-[#C2185B]/30 bg-[#FCE4EC]/55 p-5 text-center">
            <ShieldAlert className="mx-auto h-7 w-7 text-[#C2185B]" />
            <p className="mt-2 text-sm font-semibold text-[#512D3B]">
              Server Configuration Required
            </p>
            <p className="mt-1.5 text-xs leading-relaxed text-[#512D3B]/80">
              Set <code className="rounded bg-white/80 px-1.5 py-0.5 font-mono text-[11px]">ADMIN_SECRET_PASSWORD</code> in
              the server environment to enable private studio access. Access is denied until configured.
            </p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-7 space-y-5" noValidate>
            <div>
              <label
                htmlFor="owner-password"
                className="block text-xs font-medium text-[#512D3B]"
              >
                Studio Password
              </label>
              <div className="relative mt-1.5">
                <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#D88CA0]" />
                <input
                  id="owner-password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  autoFocus
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your studio password"
                  className="w-full rounded-xl border border-[#D88CA0]/45 bg-[#FFF9FB] py-3.5 pl-10 pr-12 text-sm text-[#512D3B] placeholder:text-[#512D3B]/40 focus:border-[#C2185B] focus:outline-none focus:ring-2 focus:ring-[#F8C8DC]"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  aria-pressed={showPassword}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-[#512D3B]/60 transition-colors hover:bg-[#FCE4EC]/60 hover:text-[#C2185B]"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            {activeError && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-xl border border-[#C2185B]/25 bg-[#FCE4EC]/80 px-4 py-3 text-xs leading-relaxed text-[#9b1247]"
              >
                {authStatus === 'rate_limited' ? (
                  <Clock className="mt-0.5 h-4 w-4 shrink-0 text-[#C2185B]" />
                ) : (
                  <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-[#C2185B]" />
                )}
                <span>{activeError}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={unlocking || authStatus === 'rate_limited'}
              className="flex w-full items-center justify-center gap-2 rounded-full bg-[#C2185B] px-6 py-3.5 text-sm font-medium text-white shadow-[0_12px_28px_rgba(194,24,91,0.24)] transition-colors hover:bg-[#a6144d] disabled:opacity-60"
            >
              <Lock className="h-4 w-4" />
              <span>{unlocking ? 'Unlocking Studio…' : 'Unlock Studio'}</span>
            </button>

            <div className="flex items-center justify-center gap-2 pt-1 text-[11px] text-[#512D3B]/60">
              <ShieldCheck className="h-3.5 w-3.5 text-[#D4AF37]" />
              <span>Private owner portal · Server-verified Firebase session</span>
            </div>
          </form>
        )}

        {/* Back to Store */}
        <div className="mt-7 border-t border-[#FCE4EC] pt-5 text-center">
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#512D3B]/75 transition-colors hover:text-[#C2185B]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to Store</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
