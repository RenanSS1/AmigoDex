import type { ElementType } from './types';

export interface ElementMeta {
  id: ElementType;
  label: string;
  accentHex: string;
  glowRgba: string;
  bgTint: string;
  borderTint: string;
  concept: string;
  synergyLabel: string;
  synergyShort: string;
  synergyDesc: string;
}

export const SYNERGY_THRESHOLD = 2;

export const ELEMENT_LIST: ElementType[] = ['tanque', 'fisico', 'suporte', 'magia'];

export const ELEMENT_META: Record<ElementType, ElementMeta> = {
  tanque: {
    id: 'tanque',
    label: 'Tanque',
    accentHex: '#D97706',
    glowRgba: 'rgba(217, 119, 6, 0.36)',
    bgTint: 'rgba(217, 119, 6, 0.16)',
    borderTint: 'rgba(217, 119, 6, 0.55)',
    concept: 'Linha de frente, resistência, Provocar e proteção de mesa',
    synergyLabel: '2+ Tanque',
    synergyShort: '-1 dano no 1º ataque/turno',
    synergyDesc:
      'Cartas Tanque sofrem -1 de dano no primeiro ataque recebido em cada turno (mínimo 1; Escudo anula normalmente).',
  },
  fisico: {
    id: 'fisico',
    label: 'Físico',
    accentHex: '#EF4444',
    glowRgba: 'rgba(239, 68, 68, 0.38)',
    bgTint: 'rgba(239, 68, 68, 0.16)',
    borderTint: 'rgba(239, 68, 68, 0.55)',
    concept: 'Pressão direta, dano corpo a corpo, ritmo agressivo e combate',
    synergyLabel: '2+ Físico',
    synergyShort: '+1 ATQ ao atacar',
    synergyDesc: 'Cartas Físico ganham +1 de Ataque sempre que atacam.',
  },
  suporte: {
    id: 'suporte',
    label: 'Suporte',
    accentHex: '#10B981',
    glowRgba: 'rgba(16, 185, 129, 0.36)',
    bgTint: 'rgba(16, 185, 129, 0.16)',
    borderTint: 'rgba(16, 185, 129, 0.55)',
    concept: 'Cura, sustento de aliados, controle de fôlego e utilidade',
    synergyLabel: '2+ Suporte',
    synergyShort: 'Fim do turno: cura +1 HP',
    synergyDesc:
      'Ao fim do seu turno, cura +1 de Vida do aliado mais ferido em campo (ou +1 do Herói se ninguém estiver ferido).',
  },
  magia: {
    id: 'magia',
    label: 'Magia',
    accentHex: '#A855F7',
    glowRgba: 'rgba(168, 85, 247, 0.40)',
    bgTint: 'rgba(168, 85, 247, 0.16)',
    borderTint: 'rgba(168, 85, 247, 0.55)',
    concept: 'Efeitos de Entrada, dano arcano, estratégia e impacto imediato',
    synergyLabel: '2+ Magia',
    synergyShort: '+1 dano na Entrada',
    synergyDesc:
      'Habilidades de Entrada de cartas Magia causam +1 de dano extra (ou 1 de dano ao Herói inimigo se não tiver dano de entrada).',
  },
};

export function isValidElementType(value: unknown): value is ElementType {
  return typeof value === 'string' && ELEMENT_LIST.includes(value as ElementType);
}
