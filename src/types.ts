
export enum PlanetName {
  Sun = 'Sun',
  Moon = 'Moon',
  Mercury = 'Mercury',
  Venus = 'Venus',
  Mars = 'Mars',
  Jupiter = 'Jupiter',
  Saturn = 'Saturn',
  Uranus = 'Uranus',
  Neptune = 'Neptune',
  Pluto = 'Pluto',
  MeanNode = 'Mean Node',
  TrueNode = 'True Node',
  Lilith = 'Lilith',
  Chiron = 'Chiron'
}

export enum ZodiacSign {
  Aries = 'Aries',
  Taurus = 'Taurus',
  Gemini = 'Gemini',
  Cancer = 'Cancer',
  Leo = 'Leo',
  Virgo = 'Virgo',
  Libra = 'Libra',
  Scorpio = 'Scorpio',
  Sagittarius = 'Sagittarius',
  Capricorn = 'Capricorn',
  Aquarius = 'Aquarius',
  Pisces = 'Pisces'
}

export enum AspectType {
  Conjunction = 'Conjunction',
  Opposition = 'Opposition',
  Square = 'Square',
  Trine = 'Trine',
  Sextile = 'Sextile'
}

export interface Coordinates {
  latitude: number;
  longitude: number;
}

export interface PlanetPosition {
  name: PlanetName;
  longitude: number; // 0-360 degrees
  speed: number;
  sign: ZodiacSign;
  signDegree: number; // 0-30 within the sign
  house: number; // 1-12
  isRetrograde: boolean;
}

export interface HouseCusp {
  house: number;
  longitude: number; // 0-360
  sign: ZodiacSign;
  degree: number;
}

export interface PlanetAspect {
  planet1: PlanetName;
  planet2: PlanetName;
  type: AspectType;
  degree: number; // The exact angle difference
  orb: number; // How far off exact it is
  isTransit?: boolean; // True if it's a cross-chart aspect
}

export interface AstrologyData {
  planets: PlanetPosition[];
  houses: HouseCusp[];
  aspects: PlanetAspect[];
  ascendant: number;
  midheaven: number;
  timestamp: number;
  location: Coordinates;
}

export interface AIInsight {
  title: string;
  content: string;
}

export interface UserProfile {
  name: string;
  birthDate: Date;
  birthLocation: Coordinates;
  birthCityName: string;
  partnerId?: string;
}

export type ChartMode = 'daily' | 'natal' | 'transit' | 'synastry' | 'moon' | 'journal' | 'dashboard' | 'electional';

// --- Electional Astrology Types ---

export type ElectionalMode = 'personal' | 'relational';

export type ElectionalScope =
  | 'work' | 'relationships' | 'family' | 'health'
  | 'study' | 'finance' | 'creativity' | 'travel';

export type ElectionalTimeline = '7d' | '30d' | '3m' | '6m' | '1y';

export const ELECTIONAL_SCOPES: Record<ElectionalScope, string> = {
  work: 'Lavoro',
  relationships: 'Relazioni',
  family: 'Famiglia',
  health: 'Salute / Benessere',
  study: 'Studio',
  finance: 'Finanze',
  creativity: 'Creatività',
  travel: 'Viaggi',
};

export const ELECTIONAL_ACTIVITIES: Record<ElectionalScope, { id: string; label: string }[]> = {
  work: [
    { id: 'meeting', label: 'Meeting importante' },
    { id: 'negotiation', label: 'Negoziazione' },
    { id: 'project_launch', label: 'Lancio progetto' },
    { id: 'job_interview', label: 'Colloquio di lavoro' },
    { id: 'contract_signing', label: 'Firma contratto' },
    { id: 'presentation', label: 'Presentazione' },
  ],
  relationships: [
    { id: 'first_date', label: 'Primo appuntamento' },
    { id: 'proposal', label: 'Proposta / Dichiarazione' },
    { id: 'wedding', label: 'Matrimonio' },
    { id: 'important_talk', label: 'Conversazione importante' },
    { id: 'reconciliation', label: 'Riconciliazione' },
  ],
  family: [
    { id: 'family_meeting', label: 'Riunione di famiglia' },
    { id: 'moving', label: 'Trasloco' },
    { id: 'birth_planning', label: 'Pianificazione nascita' },
    { id: 'inheritance', label: 'Questioni ereditarie' },
  ],
  health: [
    { id: 'surgery', label: 'Intervento chirurgico' },
    { id: 'therapy_start', label: 'Inizio terapia' },
    { id: 'diet_start', label: 'Inizio dieta / regime' },
    { id: 'detox', label: 'Detox / Pulizia' },
  ],
  study: [
    { id: 'exam', label: 'Esame' },
    { id: 'course_start', label: 'Inizio corso' },
    { id: 'thesis_defense', label: 'Discussione tesi' },
    { id: 'study_abroad', label: 'Studio all\'estero' },
  ],
  finance: [
    { id: 'investment', label: 'Investimento' },
    { id: 'business_start', label: 'Apertura attività' },
    { id: 'loan_request', label: 'Richiesta prestito' },
    { id: 'real_estate', label: 'Compravendita immobiliare' },
  ],
  creativity: [
    { id: 'art_launch', label: 'Lancio opera artistica' },
    { id: 'performance', label: 'Performance / Esibizione' },
    { id: 'writing_start', label: 'Inizio scrittura' },
    { id: 'creative_collab', label: 'Collaborazione creativa' },
  ],
  travel: [
    { id: 'trip_departure', label: 'Partenza viaggio' },
    { id: 'relocation', label: 'Trasferimento' },
    { id: 'adventure', label: 'Avventura / Esplorazione' },
    { id: 'spiritual_retreat', label: 'Ritiro spirituale' },
  ],
};

export const ELECTIONAL_TIMELINES: { id: ElectionalTimeline; label: string; days: number }[] = [
  { id: '7d', label: '7 giorni', days: 7 },
  { id: '30d', label: '30 giorni', days: 30 },
  { id: '3m', label: '3 mesi', days: 90 },
  { id: '6m', label: '6 mesi', days: 180 },
  { id: '1y', label: '1 anno', days: 365 },
];

export interface ElectionalConfig {
  mode: ElectionalMode;
  scope: ElectionalScope;
  activity: string;
  timeline: ElectionalTimeline;
  partnerId?: string | null;
  partnerName?: string | null;
}

export interface ElectionalDayScore {
  date: string; // YYYY-MM-DD
  score: number; // 0-100 (normalized, relative to timeline window)
  rawScore: number; // absolute raw score (consistent across timelines)
  userScore?: number;
  partnerScore?: number;
  combinedScore?: number;
  crossScore?: number; // cross-activation score (relational only)
  userRawScore?: number;
  partnerRawScore?: number;
  crossRawScore?: number;
  breakdown: {
    planet: string;
    aspect: string;
    natalTarget: string;
    influence: number; // positive or negative
    description: string;
  }[];
  topFactors: string[];
  samplingMethod?: 'multi-sample'; // indicates aggregation method
}

export interface ElectionalResult {
  config: ElectionalConfig;
  dailyScores: ElectionalDayScore[];
  topDates: ElectionalDayScore[];
  calculatedAt: string;
}
