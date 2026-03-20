/**
 * electionalPolicies.ts
 *
 * Extracted configuration & policy definitions for Electional Astrology scoring.
 * Separating policies from logic improves maintainability and makes future
 * tuning easier without touching the scoring engine.
 *
 * policyVersion is bumped whenever weights/modifiers change materially.
 */

import { PlanetName, AspectType, ElectionalScope } from '../types';

export const POLICY_VERSION = '2.0.0';

// ─── PLANETARY WEIGHT SYSTEM ─────────────────────────────────────────────────

/** Base importance of each planet for each life scope (0-10 scale) */
export const SCOPE_PLANET_WEIGHTS: Record<ElectionalScope, Record<string, number>> = {
  work: {
    [PlanetName.Sun]: 7, [PlanetName.Mars]: 8, [PlanetName.Saturn]: 9,
    [PlanetName.Jupiter]: 7, [PlanetName.Mercury]: 6, [PlanetName.Venus]: 3,
    [PlanetName.Moon]: 4, [PlanetName.Pluto]: 5, [PlanetName.Uranus]: 4,
    [PlanetName.Neptune]: 2, [PlanetName.Chiron]: 2,
  },
  relationships: {
    [PlanetName.Venus]: 10, [PlanetName.Moon]: 8, [PlanetName.Mars]: 6,
    [PlanetName.Sun]: 5, [PlanetName.Jupiter]: 6, [PlanetName.Saturn]: 4,
    [PlanetName.Mercury]: 5, [PlanetName.Neptune]: 5, [PlanetName.Pluto]: 4,
    [PlanetName.Uranus]: 3, [PlanetName.Chiron]: 4,
  },
  family: {
    [PlanetName.Moon]: 10, [PlanetName.Saturn]: 7, [PlanetName.Sun]: 6,
    [PlanetName.Venus]: 6, [PlanetName.Jupiter]: 7, [PlanetName.Mars]: 4,
    [PlanetName.Mercury]: 5, [PlanetName.Pluto]: 5, [PlanetName.Neptune]: 4,
    [PlanetName.Uranus]: 3, [PlanetName.Chiron]: 4,
  },
  health: {
    [PlanetName.Mars]: 8, [PlanetName.Sun]: 8, [PlanetName.Moon]: 7,
    [PlanetName.Saturn]: 6, [PlanetName.Jupiter]: 5, [PlanetName.Venus]: 3,
    [PlanetName.Mercury]: 4, [PlanetName.Pluto]: 5, [PlanetName.Neptune]: 4,
    [PlanetName.Uranus]: 4, [PlanetName.Chiron]: 7,
  },
  study: {
    [PlanetName.Mercury]: 10, [PlanetName.Jupiter]: 8, [PlanetName.Saturn]: 6,
    [PlanetName.Sun]: 5, [PlanetName.Moon]: 5, [PlanetName.Uranus]: 5,
    [PlanetName.Mars]: 4, [PlanetName.Venus]: 3, [PlanetName.Neptune]: 4,
    [PlanetName.Pluto]: 3, [PlanetName.Chiron]: 3,
  },
  finance: {
    [PlanetName.Jupiter]: 10, [PlanetName.Venus]: 7, [PlanetName.Saturn]: 8,
    [PlanetName.Sun]: 6, [PlanetName.Mars]: 5, [PlanetName.Pluto]: 6,
    [PlanetName.Mercury]: 6, [PlanetName.Moon]: 4, [PlanetName.Uranus]: 4,
    [PlanetName.Neptune]: 3, [PlanetName.Chiron]: 2,
  },
  creativity: {
    [PlanetName.Venus]: 10, [PlanetName.Neptune]: 9, [PlanetName.Sun]: 7,
    [PlanetName.Moon]: 7, [PlanetName.Mercury]: 5, [PlanetName.Jupiter]: 5,
    [PlanetName.Uranus]: 6, [PlanetName.Mars]: 4, [PlanetName.Saturn]: 3,
    [PlanetName.Pluto]: 4, [PlanetName.Chiron]: 4,
  },
  travel: {
    [PlanetName.Jupiter]: 10, [PlanetName.Mercury]: 8, [PlanetName.Moon]: 6,
    [PlanetName.Mars]: 6, [PlanetName.Sun]: 5, [PlanetName.Uranus]: 6,
    [PlanetName.Venus]: 5, [PlanetName.Saturn]: 4, [PlanetName.Neptune]: 5,
    [PlanetName.Pluto]: 3, [PlanetName.Chiron]: 3,
  },
};

/** Activity modifiers: multipliers applied on top of scope weights */
export const ACTIVITY_MODIFIERS: Record<string, Record<string, number>> = {
  // Work activities
  meeting:          { [PlanetName.Mercury]: 1.5, [PlanetName.Jupiter]: 1.3, [PlanetName.Mars]: 1.2 },
  negotiation:      { [PlanetName.Mercury]: 1.5, [PlanetName.Venus]: 1.4, [PlanetName.Jupiter]: 1.3 },
  project_launch:   { [PlanetName.Mars]: 1.5, [PlanetName.Sun]: 1.4, [PlanetName.Jupiter]: 1.3 },
  job_interview:    { [PlanetName.Mercury]: 1.5, [PlanetName.Sun]: 1.4, [PlanetName.Jupiter]: 1.3 },
  contract_signing: { [PlanetName.Saturn]: 1.5, [PlanetName.Mercury]: 1.4, [PlanetName.Jupiter]: 1.3 },
  presentation:     { [PlanetName.Mercury]: 1.5, [PlanetName.Sun]: 1.4, [PlanetName.Mars]: 1.2 },
  // Relationship activities
  first_date:       { [PlanetName.Venus]: 1.5, [PlanetName.Moon]: 1.3, [PlanetName.Mars]: 1.2 },
  proposal:         { [PlanetName.Venus]: 1.5, [PlanetName.Jupiter]: 1.4, [PlanetName.Sun]: 1.3 },
  wedding:          { [PlanetName.Venus]: 1.5, [PlanetName.Jupiter]: 1.5, [PlanetName.Saturn]: 1.3, [PlanetName.Moon]: 1.3 },
  important_talk:   { [PlanetName.Mercury]: 1.5, [PlanetName.Moon]: 1.4, [PlanetName.Venus]: 1.2 },
  reconciliation:   { [PlanetName.Venus]: 1.5, [PlanetName.Moon]: 1.4, [PlanetName.Chiron]: 1.4 },
  // Family activities
  family_meeting:   { [PlanetName.Moon]: 1.5, [PlanetName.Jupiter]: 1.3, [PlanetName.Venus]: 1.2 },
  moving:           { [PlanetName.Moon]: 1.5, [PlanetName.Mars]: 1.3, [PlanetName.Saturn]: 1.2 },
  birth_planning:   { [PlanetName.Moon]: 1.5, [PlanetName.Venus]: 1.4, [PlanetName.Jupiter]: 1.4 },
  inheritance:      { [PlanetName.Saturn]: 1.5, [PlanetName.Pluto]: 1.4, [PlanetName.Jupiter]: 1.3 },
  // Health activities
  surgery:          { [PlanetName.Mars]: 1.5, [PlanetName.Saturn]: 1.3, [PlanetName.Chiron]: 1.4 },
  therapy_start:    { [PlanetName.Chiron]: 1.5, [PlanetName.Moon]: 1.4, [PlanetName.Neptune]: 1.3 },
  diet_start:       { [PlanetName.Mars]: 1.4, [PlanetName.Moon]: 1.3, [PlanetName.Saturn]: 1.3 },
  detox:            { [PlanetName.Pluto]: 1.5, [PlanetName.Moon]: 1.3, [PlanetName.Neptune]: 1.3 },
  // Study activities
  exam:             { [PlanetName.Mercury]: 1.5, [PlanetName.Jupiter]: 1.4, [PlanetName.Saturn]: 1.2 },
  course_start:     { [PlanetName.Jupiter]: 1.5, [PlanetName.Mercury]: 1.4, [PlanetName.Sun]: 1.2 },
  thesis_defense:   { [PlanetName.Mercury]: 1.5, [PlanetName.Saturn]: 1.4, [PlanetName.Sun]: 1.3 },
  study_abroad:     { [PlanetName.Jupiter]: 1.5, [PlanetName.Mercury]: 1.3, [PlanetName.Uranus]: 1.3 },
  // Finance activities
  investment:       { [PlanetName.Jupiter]: 1.5, [PlanetName.Saturn]: 1.3, [PlanetName.Pluto]: 1.3 },
  business_start:   { [PlanetName.Jupiter]: 1.5, [PlanetName.Sun]: 1.4, [PlanetName.Mars]: 1.3 },
  loan_request:     { [PlanetName.Jupiter]: 1.5, [PlanetName.Saturn]: 1.4, [PlanetName.Venus]: 1.2 },
  real_estate:      { [PlanetName.Saturn]: 1.5, [PlanetName.Moon]: 1.3, [PlanetName.Jupiter]: 1.3 },
  // Creativity activities
  art_launch:       { [PlanetName.Venus]: 1.5, [PlanetName.Sun]: 1.4, [PlanetName.Neptune]: 1.3 },
  performance:      { [PlanetName.Sun]: 1.5, [PlanetName.Mars]: 1.3, [PlanetName.Venus]: 1.3 },
  writing_start:    { [PlanetName.Mercury]: 1.5, [PlanetName.Neptune]: 1.4, [PlanetName.Moon]: 1.3 },
  creative_collab:  { [PlanetName.Venus]: 1.4, [PlanetName.Mercury]: 1.3, [PlanetName.Jupiter]: 1.3 },
  // Travel activities
  trip_departure:   { [PlanetName.Jupiter]: 1.5, [PlanetName.Mercury]: 1.4, [PlanetName.Mars]: 1.2 },
  relocation:       { [PlanetName.Moon]: 1.5, [PlanetName.Saturn]: 1.4, [PlanetName.Jupiter]: 1.3 },
  adventure:        { [PlanetName.Mars]: 1.5, [PlanetName.Jupiter]: 1.4, [PlanetName.Uranus]: 1.3 },
  spiritual_retreat:{ [PlanetName.Neptune]: 1.5, [PlanetName.Moon]: 1.4, [PlanetName.Jupiter]: 1.3 },
};

// ─── ASPECT QUALITY SCORING ──────────────────────────────────────────────────

/** How much each aspect type contributes to favorability */
export const ASPECT_QUALITY: Record<string, number> = {
  [AspectType.Trine]: 1.0,        // Very favorable
  [AspectType.Sextile]: 0.7,       // Favorable (opportunity)
  [AspectType.Conjunction]: 0.5,    // Neutral-to-positive (intensity, depends on planets)
  [AspectType.Square]: -0.7,        // Challenging (tension)
  [AspectType.Opposition]: -0.5,    // Challenging but with awareness
};

/** Planets whose conjunction is especially challenging */
export const HARD_CONJUNCTION_PLANETS = new Set([
  PlanetName.Saturn, PlanetName.Pluto, PlanetName.Mars,
]);

// ─── RETROGRADE PENALTY ──────────────────────────────────────────────────────

/** Scope-specific retrograde penalties */
export const RETROGRADE_PENALTIES: Record<string, Record<ElectionalScope, number>> = {
  [PlanetName.Mercury]: {
    work: -12, relationships: -6, family: -6, health: -4,
    study: -15, finance: -10, creativity: -5, travel: -12,
  },
  [PlanetName.Venus]: {
    work: -4, relationships: -15, family: -8, health: -3,
    study: -3, finance: -8, creativity: -10, travel: -5,
  },
  [PlanetName.Mars]: {
    work: -10, relationships: -8, family: -5, health: -12,
    study: -5, finance: -8, creativity: -5, travel: -10,
  },
  [PlanetName.Jupiter]: {
    work: -6, relationships: -4, family: -4, health: -3,
    study: -6, finance: -10, creativity: -3, travel: -8,
  },
  [PlanetName.Saturn]: {
    work: -8, relationships: -5, family: -6, health: -5,
    study: -5, finance: -8, creativity: -3, travel: -5,
  },
};

// ─── HOUSE BONUSES ───────────────────────────────────────────────────────────

/** Relevant houses per scope: transits through these houses get bonuses */
export const SCOPE_HOUSES: Record<ElectionalScope, number[]> = {
  work:          [6, 10, 2],
  relationships: [5, 7, 11],
  family:        [4, 10, 1],
  health:        [1, 6, 8],
  study:         [3, 9, 11],
  finance:       [2, 8, 10],
  creativity:    [5, 3, 11],
  travel:        [3, 9, 12],
};

// ─── CROSS-ACTIVATION (Relational Mode) ──────────────────────────────────────

/** Planets considered "personal" and relevant for synastry cross-activation */
export const SYNASTRY_PERSONAL_PLANETS = new Set<string>([
  PlanetName.Sun, PlanetName.Moon, PlanetName.Mercury,
  PlanetName.Venus, PlanetName.Mars,
]);

/** Planets considered relevant for synastry aspects (personal + social) */
export const SYNASTRY_RELEVANT_PLANETS = new Set<string>([
  PlanetName.Sun, PlanetName.Moon, PlanetName.Mercury,
  PlanetName.Venus, PlanetName.Mars, PlanetName.Jupiter, PlanetName.Saturn,
]);

/** Cross-activation bonus weights by aspect type */
export const CROSS_ACTIVATION_QUALITY: Record<string, number> = {
  [AspectType.Trine]: 1.2,
  [AspectType.Sextile]: 0.8,
  [AspectType.Conjunction]: 1.0,
  [AspectType.Square]: -0.6,
  [AspectType.Opposition]: -0.4,
};

/** Number of top synastry aspects to consider for cross-activation */
export const TOP_SYNASTRY_ASPECTS = 10;

/** Cross-activation orb limit (tighter than general aspects) */
export const CROSS_ACTIVATION_ORB = 5;

// ─── SAMPLING CONFIGURATION ─────────────────────────────────────────────────

/** Hours of the day to sample for multi-sample daily scoring */
export const DAILY_SAMPLE_HOURS = [0, 6, 12, 18];

/** Aggregation strategy: 'weightedMax' for top-date finding, 'avg' for charting */
export const AGGREGATION_STRATEGY = 'weightedMax' as const;

// ─── RELATIONAL FORMULA ──────────────────────────────────────────────────────

/** User weight in relational combined score */
export const RELATIONAL_USER_WEIGHT = 0.45;
/** Partner weight in relational combined score */
export const RELATIONAL_PARTNER_WEIGHT = 0.35;
/** Cross-activation weight in relational combined score */
export const RELATIONAL_CROSS_WEIGHT = 0.20;
/** Divergence penalty multiplier */
export const RELATIONAL_DIVERGENCE_PENALTY = 0.12;
