import type { ArenaEvent } from './arenaEngine';

/**
 * Tempos centralizados da animação de passivas em 3 batidas (Opção A — ~1.2s total).
 * Ajuste estes valores em um único lugar para recalibrar o ritmo da Arena.
 */
export const PASSIVE_ANIM_TIMINGS = {
  /** Batida 1: scale-up + aura pulsante + pílula acima da carta origem */
  ACTIVATION_MS: 450,
  /** Batida 2: viagem do projétil/feixe luminoso (ou leque AoE) até o alvo */
  TRAVEL_MS: 350,
  /** Batida 3: flash + shake leve + número flutuante + quebra de escudo/destruição */
  IMPACT_MS: 400,
  /** Pequeno respiro para a carta recém-invocada montar no DOM antes de medir rects */
  MOUNT_SETTLE_MS: 36,
  /** Margem de segurança máxima para evitar travamento caso o navegador suspenda timers */
  REDUCED_ACTIVATION_MS: 120,
  REDUCED_TRAVEL_MS: 0,
  REDUCED_IMPACT_MS: 180,
} as const;

export const PASSIVE_ANIM_TOTAL_MS =
  PASSIVE_ANIM_TIMINGS.ACTIVATION_MS +
  PASSIVE_ANIM_TIMINGS.TRAVEL_MS +
  PASSIVE_ANIM_TIMINGS.IMPACT_MS;

export type PassiveEffectType = 'damage' | 'heal' | 'buff_atk' | 'shield';

export interface PassiveStepTarget {
  event: ArenaEvent;
  targetUid: string;
  text: string;
  tone: ArenaEvent['tone'];
  shieldBroken: boolean;
  killed: boolean;
}

export interface PassiveAnimationStep {
  id: string;
  sourceUid: string;
  sourceBadge: string;
  effectType: PassiveEffectType;
  pillLabel: string;
  isAoe: boolean;
  isSelfTarget: boolean;
  /** True quando este passo concede Escudo na própria carta de origem */
  grantsSelfShield: boolean;
  targets: PassiveStepTarget[];
  eventIds: number[];
}

export interface Point2D {
  x: number;
  y: number;
}

export interface ProjectileArcGeometry {
  from: Point2D;
  control: Point2D;
  mid: Point2D;
  to: Point2D;
  pathD: string;
  angleDeg: number;
}

const PASSIVE_QUEUE_KINDS = new Set<ArenaEvent['kind']>([
  'passive',
  'synergy',
  'shield',
  'shield_break',
  'keyword',
]);

/**
 * Classifica o tipo visual da passiva (cor da aura, projétil e impacto):
 * - damage: vermelho/laranja
 * - heal: verde/dourado (inclui cura e buffs de Vida como +1 HP)
 * - buff_atk: âmbar/dourado (buff de Ataque, SHINY +1/+1, Investida)
 * - shield: azul/ciano (ganho de Escudo)
 */
export function classifyPassiveEffectType(event: ArenaEvent): PassiveEffectType {
  const normalizedText = event.text.trim().toUpperCase();

  // Dano direto, dano de sinergia Magia (-1 / -2), dano que quebrou Escudo inimigo
  // ou dano fatal que ativou Guarda Admin do Yago em outro alvo
  const isIncomingAdminTrigger =
    Boolean(event.sourceUid && event.sourceUid !== event.targetUid) &&
    normalizedText.includes('ADMIN');

  if (
    event.tone === 'damage' ||
    event.kind === 'shield_break' ||
    event.shieldBroken ||
    normalizedText.startsWith('-') ||
    isIncomingAdminTrigger
  ) {
    return 'damage';
  }

  // Ganho de Escudo (ex.: Daniel Frodo, Criador Mítica)
  if (event.kind === 'shield' || event.tone === 'shield') {
    return 'shield';
  }

  // Cura ou buff puro de Vida (ex.: +1 HP, +2 HP)
  const isPureHpBuff =
    event.tone === 'buff' &&
    normalizedText.includes('HP') &&
    !normalizedText.includes('ATQ') &&
    !normalizedText.includes('/');

  if (event.tone === 'heal' || isPureHpBuff) {
    return 'heal';
  }

  // Demais buffs ofensivos / keywords (ex.: +1 ATQ, SHINY +1/+1, INVESTIDA!)
  return 'buff_atk';
}

/**
 * Resolve o texto curto da pílula exibida acima da carta de origem na Batida 1.
 */
export function resolvePassivePillLabel(
  event: ArenaEvent,
  effectType: PassiveEffectType
): string {
  if (event.kind === 'synergy' || event.badge === 'SINERGIA') {
    return '✨ SINERGIA!';
  }
  if (effectType === 'shield' || event.kind === 'shield' || event.badge === 'ESCUDO') {
    return '🛡️ ESCUDO!';
  }
  if (event.tone === 'heal') {
    return '💚 CURA!';
  }
  if (event.kind === 'keyword' || event.badge === 'INVESTIDA') {
    return '⚡ INVESTIDA!';
  }
  if (event.badge === 'ENTRADA') {
    return '⚡ ENTRADA!';
  }
  if (event.badge === 'MUTADOR') {
    return '⚡ MUTADOR!';
  }
  return '⚡ PASSIVA!';
}

/**
 * Remove eventos duplicados de feedback no próprio emissor quando já existe
 * um evento direcionado ao Herói (ex.: Maga e Matheux emitem "+1 HP" no Herói
 * e "+1 HP Herói" na própria carta).
 */
export function filterActionablePassiveEvents(events: readonly ArenaEvent[]): ArenaEvent[] {
  const actionable = events.filter((ev) => PASSIVE_QUEUE_KINDS.has(ev.kind));
  if (actionable.length <= 1) return actionable;

  const sourcesHealingHero = new Set<string>();
  for (const ev of actionable) {
    if (
      ev.sourceUid &&
      (ev.targetUid === 'player_hero' || ev.targetUid === 'enemy_hero') &&
      ev.tone === 'heal'
    ) {
      sourcesHealingHero.add(ev.sourceUid);
    }
  }

  return actionable.filter((ev) => {
    const isCompanionHeroEcho =
      Boolean(ev.sourceUid) &&
      ev.targetUid === ev.sourceUid &&
      sourcesHealingHero.has(ev.sourceUid!) &&
      ev.text.toLowerCase().includes('herói');
    return !isCompanionHeroEcho;
  });
}

/**
 * Agrupa eventos de passiva em passos sequenciais de 3 batidas.
 * Efeitos em área (AoE) vindos da mesma carta de origem para múltiplos alvos
 * distintos (ex.: renan_sousa_criador_mitica atingindo várias cartas inimigas)
 * são agrupados em UM único passo que dispara todos os projéteis em leque simultaneamente.
 */
export function buildPassiveAnimationSteps(events: readonly ArenaEvent[]): PassiveAnimationStep[] {
  const actionable = filterActionablePassiveEvents(events);
  if (actionable.length === 0) return [];

  const steps: PassiveAnimationStep[] = [];

  for (const ev of actionable) {
    const sourceUid = ev.sourceUid ?? ev.targetUid;
    const sourceBadge = ev.badge ?? '';
    const isSelf = sourceUid === ev.targetUid;
    const rawEffectType = classifyPassiveEffectType(ev);

    // Em AoE de dano (ex.: renan_sousa_criador_mitica), todos os alvos compartilham a mesma origem e selo (ENTRADA/SINERGIA),
    // mesmo quando um alvo quebra Escudo ou ativa Guarda Admin do Yago.
    // Passivas distintas da mesma carta (ex.: PASSIVA da Maga seguida de SINERGIA 2+ Suporte) têm selos diferentes e ficam sequenciais.
    const prevStep = steps[steps.length - 1];
    const canMergeIntoPrevAoe =
      Boolean(prevStep) &&
      !isSelf &&
      !prevStep.isSelfTarget &&
      prevStep.sourceUid === sourceUid &&
      prevStep.sourceBadge === sourceBadge &&
      !prevStep.targets.some((t) => t.targetUid === ev.targetUid) &&
      (prevStep.effectType === rawEffectType ||
        (prevStep.effectType === 'damage' &&
          (ev.shieldBroken ||
            ev.kind === 'shield_break' ||
            ev.text.toUpperCase().includes('ADMIN'))));

    const targetEntry: PassiveStepTarget = {
      event: ev,
      targetUid: ev.targetUid,
      text: ev.text,
      tone: ev.tone,
      shieldBroken: Boolean(ev.shieldBroken || ev.kind === 'shield_break'),
      killed: Boolean(ev.killed),
    };

    if (canMergeIntoPrevAoe && prevStep) {
      prevStep.targets.push(targetEntry);
      prevStep.eventIds.push(ev.id);
      prevStep.isAoe = prevStep.targets.length > 1;
      // Se qualquer evento do leque AoE ativou sinergia 2+ Magia, prioriza o selo SINERGIA
      if (ev.kind === 'synergy' || ev.badge === 'SINERGIA') {
        prevStep.pillLabel = '✨ SINERGIA!';
      }
      continue;
    }

    steps.push({
      id: `passive-step-${ev.id}`,
      sourceUid,
      sourceBadge,
      effectType: rawEffectType,
      pillLabel: resolvePassivePillLabel(ev, rawEffectType),
      isAoe: false,
      isSelfTarget: isSelf,
      grantsSelfShield: isSelf && rawEffectType === 'shield',
      targets: [targetEntry],
      eventIds: [ev.id],
    });
  }

  return steps;
}

/**
 * Calcula tempos efetivos considerando preferência de acessibilidade `prefers-reduced-motion`.
 */
export function getEffectivePassiveTimings(prefersReducedMotion: boolean): {
  activationMs: number;
  travelMs: number;
  impactMs: number;
} {
  if (prefersReducedMotion) {
    return {
      activationMs: PASSIVE_ANIM_TIMINGS.REDUCED_ACTIVATION_MS,
      travelMs: PASSIVE_ANIM_TIMINGS.REDUCED_TRAVEL_MS,
      impactMs: PASSIVE_ANIM_TIMINGS.REDUCED_IMPACT_MS,
    };
  }
  return {
    activationMs: PASSIVE_ANIM_TIMINGS.ACTIVATION_MS,
    travelMs: PASSIVE_ANIM_TIMINGS.TRAVEL_MS,
    impactMs: PASSIVE_ANIM_TIMINGS.IMPACT_MS,
  };
}

/**
 * Calcula curva Bézier quadrática para projétil/feixe luminoso.
 * Quando há múltiplos alvos (leque AoE), aplica uma curvatura lateral suave
 * proporcional ao índice para separar visualmente os feixes sem sobreposição.
 */
export function computeProjectileArc(
  from: Point2D,
  to: Point2D,
  fanIndex = 0,
  fanTotal = 1
): ProjectileArcGeometry {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const dist = Math.hypot(dx, dy) || 1;
  const nx = -dy / dist;
  const ny = dx / dist;

  // Curva leve para disparo único e leque bem aberto para AoE
  const centeredOffset = fanTotal > 1 ? fanIndex - (fanTotal - 1) / 2 : 0;
  const bendMagnitude =
    fanTotal > 1
      ? centeredOffset * Math.min(34, Math.max(16, dist * 0.14))
      : Math.min(18, dist * 0.08) * (dx >= 0 ? -1 : 1);

  const midLinearX = (from.x + to.x) / 2;
  const midLinearY = (from.y + to.y) / 2;
  const control: Point2D = {
    x: midLinearX + nx * bendMagnitude,
    y: midLinearY + ny * bendMagnitude,
  };
  const mid: Point2D = {
    x: 0.25 * from.x + 0.5 * control.x + 0.25 * to.x,
    y: 0.25 * from.y + 0.5 * control.y + 0.25 * to.y,
  };
  const angleDeg = (Math.atan2(dy, dx) * 180) / Math.PI;
  const pathD = `M ${from.x.toFixed(1)} ${from.y.toFixed(1)} Q ${control.x.toFixed(1)} ${control.y.toFixed(1)} ${to.x.toFixed(1)} ${to.y.toFixed(1)}`;

  return { from, control, mid, to, pathD, angleDeg };
}
