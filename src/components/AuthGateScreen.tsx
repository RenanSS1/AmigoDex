import React, { useState } from 'react';
import { AlertTriangle, Loader2, LogOut, RefreshCw, Swords } from 'lucide-react';
import type { AuthGateStatus } from '../services/authGate';
import { CardCornerOrnaments } from './CardCornerOrnaments';
import { OfflineIndicator } from './OfflineIndicator';
import { PWAInstallButton } from './PWAInstallButton';

interface AuthGateScreenProps {
  status: Exclude<AuthGateStatus, 'ready'>;
  pendingPvpRoomCode: string | null;
  supabaseEmail?: string;
  syncErrorMessage: string | null;
  onGoogleSignIn: () => Promise<void>;
  onRetrySync: () => void;
  onSignOut: () => Promise<void>;
}

const GoogleGlyph: React.FC = () => (
  <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0" aria-hidden="true">
    <path
      fill="currentColor"
      d="M21.8 12.23c0-.72-.06-1.41-.18-2.08H12v3.94h5.5a4.7 4.7 0 0 1-2.04 3.09v2.56h3.3c1.93-1.78 3.04-4.4 3.04-7.51Z"
    />
    <path
      fill="currentColor"
      d="M12 22c2.76 0 5.07-.91 6.76-2.47l-3.3-2.56c-.91.61-2.08.97-3.46.97-2.66 0-4.91-1.8-5.72-4.21H2.87v2.64A10.22 10.22 0 0 0 12 22Z"
    />
    <path
      fill="currentColor"
      d="M6.28 13.73a6.12 6.12 0 0 1 0-3.46V7.63H2.87a10.22 10.22 0 0 0 0 9.14l3.41-2.64Z"
    />
    <path
      fill="currentColor"
      d="M12 6.06c1.5 0 2.85.52 3.91 1.53l2.93-2.93C17.06 3 14.75 2 12 2a10.22 10.22 0 0 0-9.13 5.63l3.41 2.64C7.09 7.86 9.34 6.06 12 6.06Z"
    />
  </svg>
);

export const AuthGateScreen: React.FC<AuthGateScreenProps> = ({
  status,
  pendingPvpRoomCode,
  supabaseEmail,
  syncErrorMessage,
  onGoogleSignIn,
  onRetrySync,
  onSignOut,
}) => {
  const [signingIn, setSigningIn] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);

  const handleGoogleClick = async () => {
    setLoginError(null);
    setSigningIn(true);
    try {
      await onGoogleSignIn();
    } catch (err) {
      setLoginError(
        err instanceof Error && err.message
          ? err.message
          : 'Não foi possível iniciar o login com Google. Tente novamente em instantes.'
      );
      setSigningIn(false);
    }
  };

  const handleSignOutClick = async () => {
    setSigningOut(true);
    try {
      await onSignOut();
    } finally {
      setSigningOut(false);
    }
  };

  // === ESTADO 2A: VERIFICANDO SESSÃO / SINCRONIZANDO COM SUPABASE ===
  if (status === 'checking' || status === 'syncing') {
    return (
      <main
        aria-label="Sincronizando coleção"
        data-testid="auth-gate-syncing"
        className="min-h-[100dvh] flex items-center justify-center px-4 py-8 relative overflow-hidden"
      >
        <OfflineIndicator />

        <div className="relative w-full max-w-md rounded-2xl bg-[#0B0F20]/95 border border-[#C89B3C]/60 p-7 sm:p-8 text-center shadow-2xl space-y-5">
          <CardCornerOrnaments color="#F6E2A5" size={16} />

          <div className="inline-flex items-center gap-2 text-xs font-semibold tracking-widest uppercase text-[#E5C16C]">
            <svg viewBox="0 0 24 24" className="w-4 h-4" aria-hidden="true">
              <polygon
                points="12,2 21,7 21,17 12,22 3,17 3,7"
                fill="none"
                stroke="#C89B3C"
                strokeWidth="2"
              />
              <polygon points="12,6 16,12 12,18 8,12" fill="#38BDF8" />
            </svg>
            <span>AmigoDex</span>
          </div>

          <div className="flex justify-center">
            <div className="w-14 h-14 rounded-full bg-[#121936] border border-[#C89B3C]/50 flex items-center justify-center shadow-inner">
              <Loader2 className="w-7 h-7 text-[#E5C16C] animate-spin" />
            </div>
          </div>

          <div className="space-y-1.5">
            <h1 className="font-display text-xl sm:text-2xl font-bold text-[#F6E2A5]">
              Sincronizando sua coleção...
            </h1>
            <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
              Carregando seu perfil, cartas e decks diretamente do servidor.
            </p>
          </div>

          {pendingPvpRoomCode && (
            <div
              data-testid="auth-gate-pending-room-badge"
              className="inline-flex items-center gap-1.5 rounded-lg bg-sky-950/50 border border-sky-400/35 px-3 py-1.5 text-xs font-semibold text-sky-200"
            >
              <Swords className="w-3.5 h-3.5 text-sky-300 shrink-0" />
              <span>Sala PvP {pendingPvpRoomCode} aguardando sincronização</span>
            </div>
          )}
        </div>
      </main>
    );
  }

  // === ESTADO 2B: FALHA NA SINCRONIZAÇÃO COM SUPABASE ===
  if (status === 'sync_error') {
    return (
      <main
        aria-label="Erro ao sincronizar coleção"
        data-testid="auth-gate-sync-error"
        className="min-h-[100dvh] flex items-center justify-center px-4 py-8 relative overflow-hidden"
      >
        <OfflineIndicator />

        <div className="relative w-full max-w-md rounded-2xl bg-[#0B0F20]/95 border border-[#C89B3C]/60 p-6 sm:p-8 text-center shadow-2xl space-y-5">
          <CardCornerOrnaments color="#F6E2A5" size={16} />

          <div className="flex justify-center">
            <div className="w-14 h-14 rounded-full bg-rose-950/60 border border-rose-500/50 flex items-center justify-center">
              <AlertTriangle className="w-7 h-7 text-rose-300" />
            </div>
          </div>

          <div className="space-y-2">
            <h1 className="font-display text-xl sm:text-2xl font-bold text-[#F6E2A5]">
              Falha na sincronização
            </h1>
            <p className="text-xs sm:text-sm text-slate-200 leading-relaxed">
              {syncErrorMessage ||
                'Não foi possível carregar sua coleção do servidor. Tente novamente em instantes.'}
            </p>
            {supabaseEmail && (
              <p className="font-mono-num text-[11px] text-slate-400 break-all pt-1">
                Conta: {supabaseEmail}
              </p>
            )}
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-2.5 pt-1">
            <button
              type="button"
              data-testid="auth-gate-retry-btn"
              disabled={signingOut}
              onClick={onRetrySync}
              className="flex-1 min-h-[46px] rounded-lg bg-[#C89B3C] hover:bg-[#DFB24D] disabled:opacity-60 border border-[#F6E2A5]/60 text-[#070913] font-bold text-sm px-5 py-2.5 flex items-center justify-center gap-2 cursor-pointer transition-colors"
            >
              <RefreshCw className="w-4 h-4" />
              <span>Tentar novamente</span>
            </button>

            <button
              type="button"
              data-testid="auth-gate-signout-btn"
              disabled={signingOut}
              onClick={() => void handleSignOutClick()}
              className="flex-1 min-h-[46px] rounded-lg bg-[#141B36] hover:bg-[#1D274D] disabled:opacity-60 border border-slate-700 hover:border-[#C89B3C]/50 text-slate-200 font-semibold text-sm px-5 py-2.5 flex items-center justify-center gap-2 cursor-pointer transition-colors"
            >
              {signingOut ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Saindo...</span>
                </>
              ) : (
                <>
                  <LogOut className="w-4 h-4" />
                  <span>Sair da conta</span>
                </>
              )}
            </button>
          </div>
        </div>
      </main>
    );
  }

  // === ESTADO 1: SEM SESSÃO GOOGLE (LANDING / LOGIN OBRIGATÓRIO) ===
  return (
    <main
      aria-label="Entrar no AmigoDex"
      data-testid="auth-gate-login"
      className="min-h-[100dvh] flex items-center justify-center px-4 py-8 relative overflow-hidden"
    >
      <OfflineIndicator />

      <div className="w-full max-w-5xl grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
        <div className="lg:col-span-6 space-y-5 text-center lg:text-left">
          <div className="inline-flex items-center gap-2 text-xs font-semibold tracking-widest uppercase text-[#E5C16C]">
            <svg viewBox="0 0 24 24" className="w-4 h-4" aria-hidden="true">
              <polygon
                points="12,2 21,7 21,17 12,22 3,17 3,7"
                fill="none"
                stroke="#C89B3C"
                strokeWidth="2"
              />
              <polygon points="12,6 16,12 12,18 8,12" fill="#38BDF8" />
            </svg>
            <span>Temporada 1 · PalHeimMon</span>
          </div>

          <h1 className="font-display text-4xl sm:text-5xl font-extrabold text-[#F6E2A5] leading-tight text-balance">
            AmigoDex
          </h1>

          <p className="text-sm sm:text-base text-slate-300 leading-relaxed max-w-md mx-auto lg:mx-0">
            Abra pacotes diários, evolua suas cartas e vença o Desafio do Criador na Arena AmigoDex.
          </p>

          {pendingPvpRoomCode && (
            <div
              data-testid="auth-gate-pending-room-badge"
              className="inline-flex items-center gap-2 rounded-lg bg-[#101833] border border-sky-400/45 px-3.5 py-2 text-xs font-semibold text-sky-200"
            >
              <Swords className="w-4 h-4 text-sky-300 shrink-0" />
              <span>
                Convite para a sala{' '}
                <strong className="font-mono-num text-[#F6E2A5]">{pendingPvpRoomCode}</strong> — entre
                com Google para duelar.
              </span>
            </div>
          )}

          {loginError && (
            <p
              role="alert"
              data-testid="auth-gate-login-error"
              className="rounded-lg bg-[#2A0E16]/90 border border-rose-500/50 px-3.5 py-2.5 text-xs text-rose-100 max-w-md mx-auto lg:mx-0"
            >
              {loginError}
            </p>
          )}

          <div className="flex flex-col sm:flex-row items-center justify-center lg:justify-start gap-3 pt-1">
            <button
              type="button"
              data-testid="auth-gate-google-btn"
              disabled={signingIn}
              onClick={() => void handleGoogleClick()}
              className="w-full sm:w-auto min-h-[50px] rounded-lg bg-[#C89B3C] hover:bg-[#DFB24D] disabled:opacity-70 disabled:cursor-not-allowed border border-[#F6E2A5]/60 text-[#070913] font-bold text-sm px-8 py-3 flex items-center justify-center gap-2.5 cursor-pointer transition-colors shadow-lg"
            >
              {signingIn ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Conectando...</span>
                </>
              ) : (
                <>
                  <GoogleGlyph />
                  <span>Entrar com Google</span>
                </>
              )}
            </button>
            <PWAInstallButton />
          </div>
        </div>

        <div className="lg:col-span-6 flex justify-center">
          <div className="relative w-60 sm:w-76">
            <div
              className="absolute -inset-6 rounded-full blur-3xl opacity-45 pointer-events-none"
              style={{
                background:
                  'radial-gradient(circle, rgba(56,189,248,0.35), rgba(200,155,60,0.22), transparent)',
              }}
            />
            <div className="relative aspect-[3/4] rounded-xl border-2 border-[#C89B3C]/80 overflow-hidden shadow-2xl bg-[#0B0F20]">
              <CardCornerOrnaments color="#F6E2A5" size={18} />
              <img
                src="/assets/booster-pack.webp"
                alt="Pacote Booster AmigoDex PalHeimMon"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-transparent" />
              <div className="absolute bottom-4 inset-x-4 text-center">
                <p className="font-display text-sm font-bold text-[#F6E2A5]">
                  Coleção Sincronizada na Nuvem
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </main>
  );
};
