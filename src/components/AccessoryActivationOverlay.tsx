import React from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { Heart, Sparkles } from 'lucide-react';
import { CardCornerOrnaments } from './CardCornerOrnaments';

export const ACCESSORY_OVERLAY_DURATION_MS = 1500;
export const ACCESSORY_OVERLAY_REDUCED_MS = 550;

export interface AccessoryActivationData {
  id: number;
  cardName: string;
  passiveName: string;
  imageUrl: string;
  isSynergy: boolean;
  side: 'player' | 'enemy';
  summaryText: string;
}

interface AccessoryActivationOverlayProps {
  activation: AccessoryActivationData | null;
}

const SYNERGY_PARTICLES = Array.from({ length: 18 }, (_, i) => {
  const angle = (i * Math.PI * 2) / 18 + (i % 2 === 0 ? 0.08 : -0.08);
  const dist = 96 + (i % 3) * 34;
  return {
    id: i,
    tx: Math.round(Math.cos(angle) * dist),
    ty: Math.round(Math.sin(angle) * (dist * 1.15)),
    size: i % 3 === 0 ? 10 : i % 2 === 0 ? 7 : 5,
    delay: (i % 5) * 0.03,
    isDiamond: i % 2 === 0,
  };
});

const NORMAL_PARTICLES = Array.from({ length: 12 }, (_, i) => {
  const angle = (i * Math.PI * 2) / 12;
  const dist = 84 + (i % 3) * 24;
  return {
    id: i,
    tx: Math.round(Math.cos(angle) * dist),
    ty: Math.round(Math.sin(angle) * (dist * 1.1)),
    size: i % 2 === 0 ? 7 : 5,
    delay: (i % 4) * 0.035,
    isDiamond: i % 3 !== 0,
  };
});

export const AccessoryActivationOverlay: React.FC<AccessoryActivationOverlayProps> = ({
  activation,
}) => {
  const prefersReducedMotion = Boolean(useReducedMotion());

  return (
    <AnimatePresence>
      {activation && (
        <motion.div
          key={activation.id}
          data-testid="accessory-activation-overlay"
          data-synergy={activation.isSynergy ? 'true' : 'false'}
          aria-live="polite"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: prefersReducedMotion ? 0.14 : 0.22 }}
          className="pointer-events-none absolute inset-0 z-50 flex items-center justify-center overflow-hidden px-4"
        >
          {/* Ambient radial aura */}
          <motion.div
            aria-hidden="true"
            initial={{ opacity: 0, scale: 0.72 }}
            animate={{ opacity: activation.isSynergy ? 0.96 : 0.85, scale: 1.08 }}
            exit={{ opacity: 0, scale: 1.15 }}
            transition={{ duration: prefersReducedMotion ? 0.2 : 0.45, ease: 'easeOut' }}
            className="absolute inset-0"
            style={{
              background: activation.isSynergy
                ? 'radial-gradient(circle at 50% 48%, rgba(254, 240, 138, 0.48) 0%, rgba(245, 158, 11, 0.3) 34%, rgba(7, 9, 19, 0.72) 72%)'
                : 'radial-gradient(circle at 50% 48%, rgba(56, 189, 248, 0.36) 0%, rgba(229, 193, 108, 0.22) 34%, rgba(7, 9, 19, 0.68) 72%)',
            }}
          />

          {/* Shockwave rings */}
          {!prefersReducedMotion && (
            <>
              <motion.span
                aria-hidden="true"
                initial={{ opacity: 0.95, scale: 0.45 }}
                animate={{ opacity: 0, scale: activation.isSynergy ? 2.25 : 1.85 }}
                transition={{ duration: 0.85, ease: [0.16, 1, 0.3, 1] }}
                className="absolute w-44 h-44 rounded-full border-2"
                style={{
                  borderColor: activation.isSynergy ? '#FEF08A' : '#7DD3FC',
                  boxShadow: activation.isSynergy
                    ? '0 0 38px rgba(251, 191, 36, 0.95), inset 0 0 22px rgba(254, 240, 138, 0.7)'
                    : '0 0 28px rgba(56, 189, 248, 0.8), inset 0 0 18px rgba(246, 226, 165, 0.45)',
                }}
              />
              {activation.isSynergy && (
                <motion.span
                  aria-hidden="true"
                  initial={{ opacity: 0.9, scale: 0.55 }}
                  animate={{ opacity: 0, scale: 2.55 }}
                  transition={{ duration: 1.05, delay: 0.12, ease: [0.16, 1, 0.3, 1] }}
                  className="absolute w-44 h-44 rounded-full border-2 border-amber-300/90"
                  style={{
                    boxShadow: '0 0 46px rgba(245, 158, 11, 0.92)',
                  }}
                />
              )}
            </>
          )}

          {/* Burst particles */}
          {!prefersReducedMotion && (
            <div aria-hidden="true" className="absolute inset-0 flex items-center justify-center">
              {(activation.isSynergy ? SYNERGY_PARTICLES : NORMAL_PARTICLES).map((p) => (
                <motion.span
                  key={p.id}
                  initial={{ x: 0, y: 0, opacity: 1, scale: 1.15, rotate: 0 }}
                  animate={{
                    x: p.tx,
                    y: p.ty,
                    opacity: 0,
                    scale: 0.25,
                    rotate: p.isDiamond ? 135 : 0,
                  }}
                  transition={{
                    duration: activation.isSynergy ? 1.05 : 0.85,
                    delay: p.delay,
                    ease: [0.16, 1, 0.3, 1],
                  }}
                  style={{
                    width: p.size,
                    height: p.size,
                    backgroundColor: activation.isSynergy
                      ? p.id % 3 === 0
                        ? '#FFFBEB'
                        : p.id % 2 === 0
                        ? '#FDE047'
                        : '#F59E0B'
                      : p.id % 2 === 0
                      ? '#7DD3FC'
                      : '#F6E2A5',
                    boxShadow: activation.isSynergy
                      ? '0 0 12px rgba(253, 224, 71, 0.95)'
                      : '0 0 10px rgba(125, 211, 252, 0.85)',
                  }}
                  className={`absolute ${p.isDiamond ? 'rotate-45 rounded-[1.5px]' : 'rounded-full'}`}
                />
              ))}
            </div>
          )}

          {/* Center Card Showcase */}
          <motion.div
            initial={
              prefersReducedMotion
                ? { opacity: 0, scale: 0.95 }
                : { opacity: 0, scale: 0.58, y: 24 }
            }
            animate={
              prefersReducedMotion
                ? { opacity: 1, scale: 1 }
                : { opacity: 1, scale: [0.58, 1.06, 1], y: [24, -4, 0] }
            }
            exit={
              prefersReducedMotion
                ? { opacity: 0 }
                : { opacity: 0, scale: 1.12, y: -12 }
            }
            transition={{
              duration: prefersReducedMotion ? 0.16 : 0.42,
              ease: [0.22, 1, 0.36, 1],
            }}
            className="relative z-10 flex flex-col items-center gap-2.5 max-w-[260px] w-full"
          >
            {/* Top Status Pill */}
            <div
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[10px] font-extrabold uppercase tracking-widest shadow-xl ${
                activation.isSynergy
                  ? 'bg-gradient-to-r from-[#3D2505]/95 via-[#5C3A06]/95 to-[#3D2505]/95 border-[#FEF08A] text-[#FEF9C3] shadow-[0_0_22px_rgba(251,191,36,0.9)]'
                  : 'bg-gradient-to-r from-[#0A1A36]/95 to-[#16274D]/95 border-sky-300/90 text-sky-100 shadow-[0_0_18px_rgba(56,189,248,0.75)]'
              }`}
            >
              {activation.isSynergy ? (
                <Sparkles className="w-3.5 h-3.5 text-[#FEF08A] shrink-0" />
              ) : (
                <Heart className="w-3 h-3 text-sky-300 fill-sky-300/40 shrink-0" />
              )}
              <span>
                {activation.isSynergy ? 'SINERGIA · ACESSÓRIO!' : 'ACESSÓRIO ATIVADO'}
              </span>
            </div>

            {/* Artwork Frame */}
            <div
              className={`relative w-36 sm:w-40 aspect-[2/3] rounded-2xl p-[2.5px] ${
                activation.isSynergy
                  ? 'shadow-[0_0_46px_rgba(251,191,36,0.9),0_0_18px_rgba(254,240,138,0.95)]'
                  : 'shadow-[0_0_34px_rgba(56,189,248,0.75),0_0_16px_rgba(246,226,165,0.55)]'
              }`}
              style={{
                background: activation.isSynergy
                  ? 'linear-gradient(135deg, #FEF9C3 0%, #F59E0B 48%, #FFFBEB 100%)'
                  : 'linear-gradient(135deg, #7DD3FC 0%, #C89B3C 52%, #BAE6FD 100%)',
              }}
            >
              <CardCornerOrnaments
                color={activation.isSynergy ? '#FEF9C3' : '#BAE6FD'}
                size={14}
              />
              <div className="relative w-full h-full rounded-[13.5px] overflow-hidden bg-[#080B18]">
                <img
                  src={activation.imageUrl}
                  alt={activation.cardName}
                  className="w-full h-full object-cover object-center"
                />
                <div
                  aria-hidden="true"
                  className={`absolute inset-0 ${
                    activation.isSynergy
                      ? 'holo-foil-mythic opacity-55'
                      : 'holo-foil-rare opacity-45'
                  }`}
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#060914]/90 via-transparent to-transparent" />
                <div className="absolute bottom-2 inset-x-2 text-center">
                  <p className="font-display text-xs font-extrabold text-[#FEF3C7] drop-shadow-[0_2px_4px_rgba(0,0,0,0.95)] truncate">
                    {activation.cardName}
                  </p>
                </div>
              </div>
            </div>

            {/* Passive Name & Effect Summary Banner */}
            <div
              className={`w-full rounded-xl border px-3 py-2 text-center backdrop-blur-md shadow-2xl ${
                activation.isSynergy
                  ? 'bg-[#1F1404]/92 border-[#FDE047]/85'
                  : 'bg-[#091329]/92 border-sky-400/70'
              }`}
            >
              <p
                className={`font-display text-xs font-extrabold leading-tight ${
                  activation.isSynergy ? 'text-[#FEF08A]' : 'text-[#F6E2A5]'
                }`}
              >
                {activation.passiveName}
              </p>
              <p
                className={`font-mono-num text-[11px] font-bold mt-0.5 ${
                  activation.isSynergy ? 'text-amber-200' : 'text-sky-200'
                }`}
              >
                {activation.summaryText}
              </p>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
