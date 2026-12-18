import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Check, Sparkles, X } from 'lucide-react';
import { soundFx } from '../game/audio';
import { getStarterEligibleCards } from '../game/onboarding';
import type { CardDefinition } from '../game/types';
import { ElementCrest } from './ElementBadge';
import { HextechCard } from './HextechCard';

interface StarterPickerScreenProps {
  catalog: CardDefinition[];
  onConfirmStarter: (cardId: string) => void;
}

export const StarterPickerScreen: React.FC<StarterPickerScreenProps> = ({
  catalog,
  onConfirmStarter,
}) => {
  const starterCards = useMemo(() => getStarterEligibleCards(catalog), [catalog]);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const selectedCard = useMemo(
    () => (selectedId ? starterCards.find((c) => c.id === selectedId) ?? null : null),
    [selectedId, starterCards]
  );

  useEffect(() => {
    if (!selectedCard) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSelectedId(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedCard]);

  return (
    <main
      aria-label="Escolha da Carta Inicial"
      data-testid="starter-picker-screen"
      className="min-h-[100dvh] w-full px-3.5 sm:px-6 py-6 sm:py-8"
    >
      <div className="max-w-5xl mx-auto space-y-5">
        <header className="text-center space-y-1.5 pt-1">
          <div className="inline-flex items-center gap-1.5 text-[11px] font-bold tracking-widest uppercase text-[#38BDF8]">
            <Sparkles className="w-3.5 h-3.5" />
            <span>Temporada 1 · Início da Coleção</span>
          </div>

          <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-wide text-[#F6E2A5] text-balance">
            ESCOLHA SUA CARTA INICIAL
          </h1>

          <p className="text-xs sm:text-sm text-slate-300 max-w-md mx-auto">
            Escolha seu personagem para começar sua coleção
          </p>
        </header>

        <div
          data-testid="starter-cards-grid"
          className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 sm:gap-4 pb-6"
        >
          {starterCards.map((card, idx) => (
            <motion.div
              key={card.id}
              data-testid={`starter-card-${card.id}`}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: Math.min(idx * 0.025, 0.25), duration: 0.22 }}
              whileTap={{ scale: 0.97 }}
            >
              <HextechCard
                variant="showcase"
                card={card}
                dexNumber={idx + 1}
                stage={1}
                copies={1}
                interactiveTilt={false}
                onClick={() => {
                  soundFx.playClick();
                  setSelectedId(card.id);
                }}
              />
            </motion.div>
          ))}
        </div>
      </div>

      {/* Floating 3D Card Spotlight + Confirmation */}
      <AnimatePresence>
        {selectedCard && (
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label={`Confirmar ${selectedCard.name} como carta inicial`}
            data-testid="starter-confirm-modal"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={(e) => {
              if (e.target === e.currentTarget) setSelectedId(null);
            }}
            className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex flex-col items-center justify-center p-4 sm:p-6 overflow-y-auto no-scrollbar"
          >
            <button
              type="button"
              data-testid="starter-modal-close"
              aria-label="Voltar para escolha"
              onClick={() => setSelectedId(null)}
              className="fixed top-4 right-4 z-[60] w-10 h-10 rounded-full bg-white/10 hover:bg-white/20 backdrop-blur-md border border-white/20 text-white flex items-center justify-center cursor-pointer transition-colors shadow-lg"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="pointer-events-none w-full max-w-sm flex flex-col items-center gap-4 my-auto pt-4 pb-2">
              <motion.div
                initial={{ opacity: 0, scale: 0.9, y: 18 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.92, y: 12 }}
                transition={{ type: 'spring', stiffness: 300, damping: 24 }}
                onClick={(e) => e.stopPropagation()}
                className="pointer-events-auto w-full max-w-[244px] sm:max-w-[264px] mx-auto drop-shadow-[0_28px_48px_rgba(0,0,0,0.92)]"
              >
                <motion.div
                  animate={{ y: [0, -6, 0] }}
                  transition={{ duration: 3.4, repeat: Infinity, ease: 'easeInOut' }}
                >
                  <HextechCard
                    card={selectedCard}
                    stage={1}
                    copies={1}
                    interactiveTilt
                    touchTilt
                  />
                </motion.div>
              </motion.div>

              <motion.div
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 10 }}
                transition={{ duration: 0.2, delay: 0.04 }}
                onClick={(e) => e.stopPropagation()}
                className="pointer-events-auto w-full rounded-2xl bg-[#0B1022]/85 backdrop-blur-md border border-[#C89B3C]/55 p-4 space-y-3 shadow-[0_18px_40px_rgba(0,0,0,0.78)]"
              >
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <ElementCrest type={selectedCard.primaryType} compact />
                  {selectedCard.secondaryType && (
                    <ElementCrest type={selectedCard.secondaryType} compact />
                  )}
                </div>

                <div className="rounded-xl bg-[#101730]/90 border border-[#C89B3C]/35 px-3.5 py-2.5">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[#E5C16C]">
                    Passiva · {selectedCard.passiveName}
                  </p>
                  <p className="text-xs sm:text-sm text-slate-200 leading-snug mt-1">
                    {selectedCard.passiveDesc}
                  </p>
                </div>

                {selectedCard.lore && (
                  <p className="text-xs italic text-slate-300/85 text-center leading-relaxed px-1">
                    “{selectedCard.lore}”
                  </p>
                )}

                <button
                  type="button"
                  data-testid="confirm-starter-button"
                  onClick={() => onConfirmStarter(selectedCard.id)}
                  className="w-full min-h-[48px] rounded-xl bg-[#C89B3C] hover:bg-[#DFB24D] border border-[#F6E2A5]/70 text-[#070913] font-extrabold text-sm tracking-wide flex items-center justify-center gap-2 cursor-pointer transition-colors shadow-[0_8px_22px_rgba(200,155,60,0.38)]"
                >
                  <Check className="w-4 h-4 stroke-[2.6]" />
                  <span>ESCOLHER ESTA CARTA</span>
                </button>
              </motion.div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </main>
  );
};
