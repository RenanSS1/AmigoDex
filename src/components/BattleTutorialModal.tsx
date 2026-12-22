import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ChevronLeft,
  ChevronRight,
  Heart,
  Layers,
  Sparkles,
  Sword,
  X,
} from 'lucide-react';
import { STARTING_HERO_HP } from '../game/arenaEngine';
import { ELEMENT_LIST, ELEMENT_META } from '../game/elements';
import { ArenaChamferPlate, ArenaHorizontalFillet } from './ArenaHudPrimitives';
import { ElementIcon } from './ElementBadge';

export interface BattleTutorialModalProps {
  open: boolean;
  onClose: () => void;
}

const TOTAL_SLIDES = 3;

const SLIDE_TITLES = [
  'Anatomia da Carta',
  'Sinergia de Tipo',
  'Como Vencer',
] as const;

const CardAnatomyDiagram: React.FC = () => (
  <div className="flex flex-col items-center gap-2.5">
    {/* Mini carta exemplo estilizada com os 4 medalhões destacados */}
    <div className="relative w-[132px] h-[166px] shrink-0">
      {/* Corpo da carta */}
      <div className="w-full h-full rounded-xl p-[2px] bg-gradient-to-br from-[#FFF3C4] via-[#C89B3C] to-[#6F521C] shadow-[0_10px_24px_rgba(0,0,0,0.65)]">
        <div className="relative w-full h-full rounded-[10px] overflow-hidden bg-gradient-to-b from-[#172347] via-[#0D152E] to-[#080D1F] flex flex-col">
          {/* Arte simbólica leve em SVG */}
          <div className="relative flex-1 flex items-center justify-center overflow-hidden bg-[radial-gradient(circle_at_50%_40%,rgba(56,189,248,0.22),rgba(11,18,40,0.95)_70%)]">
            <svg
              viewBox="0 0 100 100"
              className="w-16 h-16 opacity-80"
              aria-hidden="true"
            >
              <polygon
                points="50,12 82,30 82,70 50,88 18,70 18,30"
                fill="rgba(56,189,248,0.12)"
                stroke="#E5C16C"
                strokeWidth="1.8"
              />
              <circle
                cx="50"
                cy="42"
                r="14"
                fill="#1E2F5E"
                stroke="#F6E2A5"
                strokeWidth="1.8"
              />
              <path
                d="M28 74 C30 58, 70 58, 72 74"
                fill="#1E2F5E"
                stroke="#F6E2A5"
                strokeWidth="1.8"
                strokeLinecap="round"
              />
            </svg>
          </div>
          {/* Rodapé da carta exemplo */}
          <div className="px-2 py-2 border-t border-[#C89B3C]/40 bg-[#0A1124]/95 text-center">
            <p className="font-display text-[10px] font-bold tracking-wide text-[#F6E2A5] leading-tight">
              Herói Exemplo
            </p>
            <p className="text-[8.5px] text-slate-400 leading-tight mt-0.5">
              Passiva em campo
            </p>
          </div>
        </div>
      </div>

      {/* Medalhão 1: Custo (topo esquerdo, cristal azul) */}
      <div
        aria-label="Custo: 3"
        className="absolute -top-2 -left-2.5 w-8 h-8 flex items-center justify-center drop-shadow-[0_3px_6px_rgba(0,0,0,0.85)]"
      >
        <svg viewBox="0 0 28 32" className="w-full h-full" aria-hidden="true">
          <polygon
            points="14,1.5 26,9 26,23 14,30.5 2,23 2,9"
            fill="#0284C7"
            stroke="#BAE6FD"
            strokeWidth="2"
          />
          <polygon
            points="14,5 22,10.5 14,16 6,10.5"
            fill="#7DD3FC"
            fillOpacity="0.45"
          />
        </svg>
        <span className="font-mono-num absolute text-[12px] font-extrabold text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.95)]">
          3
        </span>
      </div>

      {/* Medalhão 2: Tipo (topo direito) */}
      <div
        aria-label="Tipo"
        className="absolute -top-2 -right-2.5 w-8 h-8 rounded-full bg-[#090E20] border-2 border-[#E5C16C] flex items-center justify-center shadow-[0_3px_8px_rgba(0,0,0,0.85)]"
      >
        <ElementIcon type="tanque" className="w-4 h-4" />
      </div>

      {/* Medalhão 3: ATQ (embaixo à esquerda, dourado) */}
      <div
        aria-label="Ataque: 4"
        className="absolute -bottom-2 -left-2.5 w-8 h-8 rounded-full bg-gradient-to-b from-[#E5C16C] via-[#B7882A] to-[#6E4D12] border-2 border-[#FFF0C2] flex items-center justify-center shadow-[0_3px_8px_rgba(0,0,0,0.85)]"
      >
        <Sword
          aria-hidden="true"
          className="absolute -top-1.5 -left-1 w-3 h-3 text-[#FFF0C2] drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]"
        />
        <span className="font-mono-num text-[12px] font-extrabold text-[#FFFDF5] leading-none drop-shadow-[0_1px_2px_rgba(0,0,0,0.95)]">
          4
        </span>
      </div>

      {/* Medalhão 4: VIDA (embaixo à direita, vermelho) */}
      <div
        aria-label="Vida: 5"
        className="absolute -bottom-2 -right-2.5 w-8 h-9 flex items-center justify-center drop-shadow-[0_3px_8px_rgba(0,0,0,0.9)]"
      >
        <svg viewBox="0 0 36 42" className="absolute inset-0 w-full h-full" aria-hidden="true">
          <path
            d="M18 2 C18 2, 33 17, 33 26.5 C33 34.8, 26.3 40, 18 40 C9.7 40, 3 34.8, 3 26.5 C3 17, 18 2, 18 2 Z"
            fill="#DC2626"
            stroke="#F6E2A5"
            strokeWidth="2.4"
          />
        </svg>
        <span className="font-mono-num relative z-10 text-[12px] font-extrabold text-white leading-none pt-1 drop-shadow-[0_1px_2px_rgba(0,0,0,0.95)]">
          5
        </span>
      </div>
    </div>

    {/* Legenda compacta 2x2 dos 4 medalhões */}
    <div className="grid grid-cols-2 gap-1.5 w-full mt-1">
      <div className="rounded-lg bg-[#0D1836]/85 border border-sky-400/35 px-2 py-1.5">
        <p className="text-[11px] font-bold text-sky-300 leading-tight">Custo</p>
        <p className="text-[10px] text-slate-300 leading-snug">
          Poder gasto para baixar.
        </p>
      </div>
      <div className="rounded-lg bg-[#0D1836]/85 border border-[#E5C16C]/35 px-2 py-1.5">
        <p className="text-[11px] font-bold text-[#F6E2A5] leading-tight">Tipo</p>
        <p className="text-[10px] text-slate-300 leading-snug">
          Tanque, Físico, Suporte ou Magia.
        </p>
      </div>
      <div className="rounded-lg bg-[#0D1836]/85 border border-amber-400/35 px-2 py-1.5">
        <p className="text-[11px] font-bold text-amber-300 leading-tight">ATQ</p>
        <p className="text-[10px] text-slate-300 leading-snug">
          Dano que a carta causa.
        </p>
      </div>
      <div className="rounded-lg bg-[#0D1836]/85 border border-rose-400/35 px-2 py-1.5">
        <p className="text-[11px] font-bold text-rose-300 leading-tight">VIDA</p>
        <p className="text-[10px] text-slate-300 leading-snug">
          Quanto dano ela aguenta.
        </p>
      </div>
    </div>
  </div>
);

const SynergySlide: React.FC = () => (
  <div className="flex flex-col gap-3">
    <p className="text-[12.5px] leading-snug text-slate-200 text-center px-1">
      Ter <strong className="text-[#F6E2A5]">2 ou mais cartas do mesmo tipo</strong> em campo ativa um bônus automático!
    </p>

    <div className="grid grid-cols-2 gap-2">
      {ELEMENT_LIST.map((type) => {
        const meta = ELEMENT_META[type];
        return (
          <div
            key={type}
            className="rounded-lg p-2.5 flex flex-col gap-1.5 border"
            style={{
              backgroundColor: meta.bgTint,
              borderColor: meta.borderTint,
            }}
          >
            <div className="flex items-center gap-1.5">
              <span className="w-6 h-6 rounded-md bg-[#080E20]/85 border border-white/10 flex items-center justify-center shrink-0">
                <ElementIcon type={type} className="w-4 h-4" />
              </span>
              <span className="font-display text-[11.5px] font-bold text-[#F6E2A5] leading-tight">
                {meta.label}
              </span>
            </div>
            <p className="text-[10.5px] font-medium text-slate-100 leading-snug">
              {meta.synergyShort}
            </p>
          </div>
        );
      })}
    </div>

    <div className="rounded-lg bg-[#0C1733]/80 border border-sky-400/25 px-2.5 py-1.5 flex items-center justify-center gap-1.5 text-[10.5px] text-sky-200">
      <Sparkles className="w-3.5 h-3.5 text-sky-300 shrink-0" />
      <span>Os bônus aparecem ativos na lateral do campo.</span>
    </div>
  </div>
);

const WinConditionsSlide: React.FC = () => (
  <div className="flex flex-col gap-2.5">
    <div className="rounded-xl bg-[#0D1736]/90 border border-rose-400/40 p-3 flex items-start gap-2.5">
      <span className="w-9 h-9 rounded-lg bg-rose-500/20 border border-rose-400/50 flex items-center justify-center shrink-0">
        <Heart className="w-4.5 h-4.5 text-rose-300" />
      </span>
      <div className="min-w-0">
        <p className="font-display text-[12px] font-bold text-[#F6E2A5] leading-tight">
          Zerar a Vida do Herói inimigo
        </p>
        <p className="text-[11px] text-slate-300 leading-snug mt-0.5">
          Leve o oponente de <strong className="text-rose-200">{STARTING_HERO_HP} HP</strong> até 0 atacando suas defesas ou o cristal.
        </p>
      </div>
    </div>

    <div className="rounded-xl bg-[#0D1736]/90 border border-sky-400/40 p-3 flex items-start gap-2.5">
      <span className="w-9 h-9 rounded-lg bg-sky-500/20 border border-sky-400/50 flex items-center justify-center shrink-0">
        <Layers className="w-4.5 h-4.5 text-sky-300" />
      </span>
      <div className="min-w-0">
        <p className="font-display text-[12px] font-bold text-[#F6E2A5] leading-tight">
          Deixar o oponente sem cartas
        </p>
        <p className="text-[11px] text-slate-300 leading-snug mt-0.5">
          Você também vence se campo, mão e deck inimigos ficarem vazios.
        </p>
      </div>
    </div>

    <p className="mt-1 text-center text-[11px] italic text-sky-200/95 bg-[#0A1530]/75 border border-[#C89B3C]/25 rounded-lg px-2.5 py-2">
      &ldquo;Toque 1x para ver a passiva e 2x para baixar a carta.&rdquo;
    </p>
  </div>
);

export const BattleTutorialModal: React.FC<BattleTutorialModalProps> = ({
  open,
  onClose,
}) => {
  const [step, setStep] = useState(0);

  // Reset to first slide whenever the modal opens
  useEffect(() => {
    if (open) {
      setStep(0);
    }
  }, [open]);

  // Close on Escape
  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  const isFirst = step === 0;
  const isLast = step === TOTAL_SLIDES - 1;

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="battle-tutorial-backdrop"
          data-testid="battle-tutorial-modal"
          role="dialog"
          aria-modal="true"
          aria-labelledby="battle-tutorial-title"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          onClick={onClose}
          className="fixed inset-0 z-[120] bg-[#040711]/82 backdrop-blur-[3px] flex items-center justify-center p-3"
        >
          <motion.div
            key="battle-tutorial-panel"
            initial={{ opacity: 0, scale: 0.95, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 8 }}
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm"
          >
            <ArenaChamferPlate
              shape="md"
              tone="cyan"
              surface="default"
              innerClassName="p-3.5 flex flex-col gap-2.5 overflow-hidden"
            >
              {/* Topo: contador + título + botão fechar/pular */}
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p
                    data-testid="battle-tutorial-step-counter"
                    className="font-mono-num text-[10px] font-bold uppercase tracking-widest text-sky-300 leading-none"
                  >
                    Guia Rápido · {step + 1} / {TOTAL_SLIDES}
                  </p>
                  <h2
                    id="battle-tutorial-title"
                    className="font-display text-[17px] font-bold text-[#F6E2A5] leading-tight mt-1"
                  >
                    {SLIDE_TITLES[step]}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Fechar tutorial"
                  className="arena-clip-chamfer-sm arena-plate-frame-subtle w-7 h-7 shrink-0 cursor-pointer transition-transform active:scale-95"
                >
                  <span className="arena-clip-chamfer-sm w-full h-full bg-[#132044] hover:bg-[#1E2F5E] text-[#F6E2A5] flex items-center justify-center transition-colors">
                    <X className="w-3.5 h-3.5" />
                  </span>
                </button>
              </div>

              <ArenaHorizontalFillet />

              {/* Conteúdo com altura estável para não pular e caber sem scroll no 393×852 */}
              <div className="min-h-[272px] flex flex-col justify-center">
                <AnimatePresence mode="wait">
                  <motion.div
                    key={step}
                    initial={{ opacity: 0, x: 10 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -10 }}
                    transition={{ duration: 0.14 }}
                  >
                    {step === 0 && <CardAnatomyDiagram />}
                    {step === 1 && <SynergySlide />}
                    {step === 2 && <WinConditionsSlide />}
                  </motion.div>
                </AnimatePresence>
              </div>

              {/* Indicadores de passo em bolinhas */}
              <div
                className="flex items-center justify-center gap-1.5 pt-0.5"
                aria-hidden="true"
              >
                {Array.from({ length: TOTAL_SLIDES }).map((_, idx) => (
                  <button
                    key={idx}
                    type="button"
                    tabIndex={-1}
                    onClick={() => setStep(idx)}
                    className={`h-1.5 rounded-full transition-all cursor-pointer ${
                      idx === step
                        ? 'w-5 bg-[#F6E2A5] shadow-[0_0_6px_rgba(246,226,165,0.75)]'
                        : 'w-1.5 bg-slate-600 hover:bg-slate-400'
                    }`}
                  />
                ))}
              </div>

              {/* Barra inferior de controles: Pular + Voltar + Próximo/Jogar! */}
              <div className="flex items-center justify-between gap-2 pt-1 border-t border-[#C89B3C]/25">
                <button
                  type="button"
                  data-testid="battle-tutorial-skip-btn"
                  onClick={onClose}
                  className="text-[11.5px] font-semibold text-slate-400 hover:text-sky-200 px-1.5 py-1.5 cursor-pointer transition-colors"
                >
                  Pular
                </button>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    data-testid="battle-tutorial-back-btn"
                    disabled={isFirst}
                    onClick={() => setStep((prev) => Math.max(0, prev - 1))}
                    className="arena-clip-chamfer-sm arena-plate-frame-subtle h-8 cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed transition-transform active:scale-95"
                  >
                    <span className="arena-clip-chamfer-sm h-full px-2.5 bg-[#121D3D] hover:bg-[#1A2A54] text-slate-100 text-[11.5px] font-bold flex items-center gap-0.5 transition-colors">
                      <ChevronLeft className="w-3.5 h-3.5" />
                      Voltar
                    </span>
                  </button>

                  <button
                    type="button"
                    data-testid="battle-tutorial-next-btn"
                    onClick={() => {
                      if (isLast) {
                        onClose();
                      } else {
                        setStep((prev) => Math.min(TOTAL_SLIDES - 1, prev + 1));
                      }
                    }}
                    className="arena-clip-chamfer-sm arena-plate-frame-gold h-8 cursor-pointer transition-transform active:scale-95"
                  >
                    <span className="arena-clip-chamfer-sm h-full px-3 arena-plate-surface-gold text-[#14110B] text-[11.5px] font-extrabold flex items-center gap-0.5">
                      {isLast ? (
                        'Jogar!'
                      ) : (
                        <>
                          Próximo
                          <ChevronRight className="w-3.5 h-3.5" />
                        </>
                      )}
                    </span>
                  </button>
                </div>
              </div>
            </ArenaChamferPlate>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
