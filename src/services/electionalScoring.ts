/**
 * electionalScoring.ts  —  v2.0
 *
 * Deterministic scoring engine for Electional Astrology.
 * Improvements over v1:
 *   1. Multi-sample daily scoring (4 samples/day instead of noon-only)
 *   2. Cross-activation layer for relational mode (synastry transit triggers)
 *   3. Raw + normalized scores (consistent raw, relative normalized)
 *   4. Policies extracted to electionalPolicies.ts
 *   5. Retrograde penalties now functional (astronomyMath.ts provides real flags)
 */

import { calculateAstrologyData, calculateTransitAspects } from './astronomyMath';
import {
  AstrologyData,
  PlanetName,
  AspectType,
  PlanetAspect,
  UserProfile,
  ElectionalConfig,
  ElectionalDayScore,
  ElectionalResult,
  ElectionalScope,
  ELECTIONAL_TIMELINES,
} from '../types';
import {
  SCOPE_PLANET_WEIGHTS,
  ACTIVITY_MODIFIERS,
  ASPECT_QUALITY,
  HARD_CONJUNCTION_PLANETS,
  RETROGRADE_PENALTIES,
  SCOPE_HOUSES,
  SYNASTRY_RELEVANT_PLANETS,
  CROSS_ACTIVATION_QUALITY,
  TOP_SYNASTRY_ASPECTS,
  CROSS_ACTIVATION_ORB,
  DAILY_SAMPLE_HOURS,
  RELATIONAL_USER_WEIGHT,
  RELATIONAL_PARTNER_WEIGHT,
  RELATIONAL_CROSS_WEIGHT,
  RELATIONAL_DIVERGENCE_PENALTY,
} from './electionalPolicies';

// ─── HELPERS ────────────────────────────────────────────────────────────────

/** Orb factor: tighter aspects have stronger influence (linear decay) */
function orbDecay(orb: number, maxOrb: number = 8): number {
  return Math.max(0, 1 - orb / maxOrb);
}

const SKIP_PLANETS = new Set<PlanetName>([
  PlanetName.TrueNode, PlanetName.MeanNode, PlanetName.Lilith,
]);

const ALL_ASPECT_TYPES = [
  AspectType.Conjunction, AspectType.Opposition,
  AspectType.Square, AspectType.Trine, AspectType.Sextile,
];

const ASPECT_SETTINGS = {
  orb: 6,
  activeAspects: ALL_ASPECT_TYPES,
};

// ─── CORE SCORING: single person, single timestamp ──────────────────────────

interface ScoringResult {
  rawScore: number;
  breakdown: ElectionalDayScore['breakdown'];
}

function scoreDayForPerson(
  natalData: AstrologyData,
  transitData: AstrologyData,
  scope: ElectionalScope,
  activity: string,
  orbLimit: number = 6,
): ScoringResult {

  const crossAspects = calculateTransitAspects(
    natalData.planets,
    transitData.planets,
    orbLimit,
    ALL_ASPECT_TYPES,
  );

  const baseWeights = SCOPE_PLANET_WEIGHTS[scope] || {};
  const actMods = ACTIVITY_MODIFIERS[activity] || {};

  const getWeight = (planet: string): number => {
    const base = baseWeights[planet] || 2;
    const mod = actMods[planet] || 1.0;
    return base * mod;
  };

  let rawScore = 0;
  const breakdown: ElectionalDayScore['breakdown'] = [];

  // 1. Transit-to-natal aspects
  for (const aspect of crossAspects) {
    const transitPlanet = aspect.planet2;
    const natalPlanet = aspect.planet1;

    if (SKIP_PLANETS.has(transitPlanet as PlanetName)) continue;
    if (SKIP_PLANETS.has(natalPlanet as PlanetName)) continue;

    const transitWeight = getWeight(transitPlanet);
    const natalWeight = getWeight(natalPlanet);
    const combinedWeight = (transitWeight + natalWeight) / 2;

    let quality = ASPECT_QUALITY[aspect.type] || 0;
    if (aspect.type === AspectType.Conjunction) {
      quality = HARD_CONJUNCTION_PLANETS.has(transitPlanet as PlanetName) ? -0.3 : 0.6;
    }

    const orbFactor = orbDecay(aspect.orb, orbLimit);
    const influence = quality * combinedWeight * orbFactor * 3;

    rawScore += influence;
    breakdown.push({
      planet: transitPlanet,
      aspect: aspect.type,
      natalTarget: natalPlanet,
      influence: Math.round(influence * 10) / 10,
      description: `${transitPlanet} in transito ${aspect.type} ${natalPlanet} natale (orb ${aspect.orb.toFixed(1)}°)`,
    });
  }

  // 2. Retrograde penalties
  for (const tp of transitData.planets) {
    if (tp.isRetrograde && RETROGRADE_PENALTIES[tp.name]) {
      const penalty = RETROGRADE_PENALTIES[tp.name][scope] || 0;
      if (penalty !== 0) {
        const weight = getWeight(tp.name) / 10;
        const scaledPenalty = penalty * weight;
        rawScore += scaledPenalty;

        if (Math.abs(scaledPenalty) > 1) {
          breakdown.push({
            planet: tp.name,
            aspect: 'Retrogrado',
            natalTarget: '-',
            influence: Math.round(scaledPenalty * 10) / 10,
            description: `${tp.name} retrogrado (${scope})`,
          });
        }
      }
    }
  }

  // 3. House bonuses
  const scopeHouses = SCOPE_HOUSES[scope] || [];
  for (const tp of transitData.planets) {
    if (scopeHouses.includes(tp.house)) {
      rawScore += getWeight(tp.name) * 0.3;
    }
  }

  breakdown.sort((a, b) => Math.abs(b.influence) - Math.abs(a.influence));
  return { rawScore, breakdown: breakdown.slice(0, 8) };
}

// ─── MULTI-SAMPLE AGGREGATION ────────────────────────────────────────────────

interface MultiSampleResult {
  rawScore: number;
  breakdown: ElectionalDayScore['breakdown'];
}

/**
 * Sample a day at multiple hours and aggregate via weighted-max.
 * The "best window" in the day determines the score (captures brief lunar events, etc.),
 * but we average-in the other samples to avoid outlier spikes.
 * Formula: weightedMax = max * 0.5 + avg * 0.5
 */
function scoreDayMultiSample(
  natalData: AstrologyData,
  dayDate: Date,
  lat: number,
  lng: number,
  scope: ElectionalScope,
  activity: string,
): MultiSampleResult {
  const samples: ScoringResult[] = [];

  for (const hour of DAILY_SAMPLE_HOURS) {
    const sampleDate = new Date(dayDate.getFullYear(), dayDate.getMonth(), dayDate.getDate(), hour, 0, 0);
    const transitData = calculateAstrologyData(sampleDate, lat, lng, ASPECT_SETTINGS);
    samples.push(scoreDayForPerson(natalData, transitData, scope, activity));
  }

  const scores = samples.map(s => s.rawScore);
  const maxScore = Math.max(...scores);
  const avgScore = scores.reduce((a, b) => a + b, 0) / scores.length;

  // Weighted-max aggregation: best window matters, but daily average stabilizes
  const rawScore = maxScore * 0.5 + avgScore * 0.5;

  // Use breakdown from the best sample (most representative of "best window")
  const bestIdx = scores.indexOf(maxScore);
  return { rawScore, breakdown: samples[bestIdx].breakdown };
}

// ─── CROSS-ACTIVATION (Relational) ──────────────────────────────────────────

interface CrossActivationResult {
  crossScore: number;
  crossBreakdown: ElectionalDayScore['breakdown'];
}

/**
 * Cross-activation: identifies the top synastry aspects between two natal charts,
 * then checks if the day's transits activate those sensitive points.
 *
 * E.g. if user Venus conjunct partner Mars is a key synastry aspect,
 * a transit to either Venus or Mars longitude triggers a cross-activation bonus/penalty.
 */
function computeCrossActivation(
  userNatal: AstrologyData,
  partnerNatal: AstrologyData,
  transitData: AstrologyData,
  scope: ElectionalScope,
  activity: string,
): CrossActivationResult {

  // 1. Find top synastry aspects between the two natal charts
  const synastryAspects = calculateTransitAspects(
    userNatal.planets.filter(p => SYNASTRY_RELEVANT_PLANETS.has(p.name)),
    partnerNatal.planets.filter(p => SYNASTRY_RELEVANT_PLANETS.has(p.name)),
    CROSS_ACTIVATION_ORB,
    ALL_ASPECT_TYPES,
  );

  // Score synastry aspects by importance and select top N
  const baseWeights = SCOPE_PLANET_WEIGHTS[scope] || {};
  const actMods = ACTIVITY_MODIFIERS[activity] || {};
  const getWeight = (planet: string): number => (baseWeights[planet] || 2) * (actMods[planet] || 1.0);

  const scoredSynastry = synastryAspects.map(asp => {
    const w = (getWeight(asp.planet1) + getWeight(asp.planet2)) / 2;
    const q = Math.abs(CROSS_ACTIVATION_QUALITY[asp.type] || 0);
    const decay = orbDecay(asp.orb, CROSS_ACTIVATION_ORB);
    return { aspect: asp, importance: w * q * decay };
  });

  scoredSynastry.sort((a, b) => b.importance - a.importance);
  const topSynastry = scoredSynastry.slice(0, TOP_SYNASTRY_ASPECTS);

  if (topSynastry.length === 0) {
    return { crossScore: 0, crossBreakdown: [] };
  }

  // 2. Check if transits activate sensitive points from top synastry aspects
  // Sensitive points = the longitudes of planets involved in top synastry aspects
  const sensitivePoints: { planet: string; longitude: number; synergyWeight: number }[] = [];
  const seenPlanets = new Set<string>();

  for (const { aspect, importance } of topSynastry) {
    // User natal planet involved
    const up = userNatal.planets.find(p => p.name === aspect.planet1);
    if (up && !seenPlanets.has(`user_${up.name}`)) {
      sensitivePoints.push({ planet: `${up.name} (utente)`, longitude: up.longitude, synergyWeight: importance });
      seenPlanets.add(`user_${up.name}`);
    }
    // Partner natal planet involved
    const pp = partnerNatal.planets.find(p => p.name === aspect.planet2);
    if (pp && !seenPlanets.has(`partner_${pp.name}`)) {
      sensitivePoints.push({ planet: `${pp.name} (partner)`, longitude: pp.longitude, synergyWeight: importance });
      seenPlanets.add(`partner_${pp.name}`);
    }
  }

  // 3. For each transit planet, check aspects to sensitive points
  let crossScore = 0;
  const crossBreakdown: ElectionalDayScore['breakdown'] = [];

  for (const tp of transitData.planets) {
    if (SKIP_PLANETS.has(tp.name as PlanetName)) continue;

    for (const sp of sensitivePoints) {
      let diff = Math.abs(tp.longitude - sp.longitude);
      if (diff > 180) diff = 360 - diff;

      // Check each aspect type
      for (const aspType of ALL_ASPECT_TYPES) {
        const angle = aspType === AspectType.Conjunction ? 0
          : aspType === AspectType.Opposition ? 180
          : aspType === AspectType.Square ? 90
          : aspType === AspectType.Trine ? 120
          : 60;
        const orb = Math.abs(diff - angle);

        if (orb <= CROSS_ACTIVATION_ORB) {
          const quality = CROSS_ACTIVATION_QUALITY[aspType] || 0;
          const decay = orbDecay(orb, CROSS_ACTIVATION_ORB);
          const influence = quality * sp.synergyWeight * decay * 2;

          crossScore += influence;

          if (Math.abs(influence) > 0.5) {
            crossBreakdown.push({
              planet: tp.name,
              aspect: `Cross ${aspType}`,
              natalTarget: sp.planet,
              influence: Math.round(influence * 10) / 10,
              description: `${tp.name} transito ${aspType} punto sinastria ${sp.planet} (orb ${orb.toFixed(1)}°)`,
            });
          }
        }
      }
    }
  }

  crossBreakdown.sort((a, b) => Math.abs(b.influence) - Math.abs(a.influence));
  return { crossScore, crossBreakdown: crossBreakdown.slice(0, 4) };
}

// ─── NORMALIZATION ───────────────────────────────────────────────────────────

function normalizeScores(rawScores: number[]): number[] {
  if (rawScores.length === 0) return [];

  const min = Math.min(...rawScores);
  const max = Math.max(...rawScores);
  const range = max - min;

  if (range === 0) return rawScores.map(() => 50);

  return rawScores.map(s => {
    const normalized = ((s - min) / range) * 85 + 10;
    return Math.round(normalized);
  });
}

// ─── MAIN CALCULATION FUNCTION ───────────────────────────────────────────────

export function calculateElectionalResults(
  config: ElectionalConfig,
  userProfile: UserProfile,
  partnerProfile?: UserProfile | null,
): ElectionalResult {
  const timelineDef = ELECTIONAL_TIMELINES.find(t => t.id === config.timeline);
  const totalDays = timelineDef?.days || 30;

  // Pre-calculate natal charts (stable)
  const userNatal = calculateAstrologyData(
    userProfile.birthDate,
    userProfile.birthLocation.latitude,
    userProfile.birthLocation.longitude,
    ASPECT_SETTINGS,
  );

  let partnerNatal: AstrologyData | null = null;
  if (config.mode === 'relational' && partnerProfile) {
    partnerNatal = calculateAstrologyData(
      partnerProfile.birthDate,
      partnerProfile.birthLocation.latitude,
      partnerProfile.birthLocation.longitude,
      ASPECT_SETTINGS,
    );
  }

  const isRelational = config.mode === 'relational' && !!partnerNatal && !!partnerProfile;

  const now = new Date();
  const startDate = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);

  interface RawDayData {
    date: string;
    userRaw: number;
    partnerRaw: number;
    crossRaw: number;
    combinedRaw: number;
    userBreakdown: ElectionalDayScore['breakdown'];
    partnerBreakdown: ElectionalDayScore['breakdown'];
    crossBreakdown: ElectionalDayScore['breakdown'];
  }

  const rawDays: RawDayData[] = [];

  for (let i = 0; i < totalDays; i++) {
    const dayDate = new Date(startDate);
    dayDate.setDate(startDate.getDate() + i);

    // ── Multi-sample scoring for user ──
    const userResult = scoreDayMultiSample(
      userNatal,
      dayDate,
      userProfile.birthLocation.latitude,
      userProfile.birthLocation.longitude,
      config.scope,
      config.activity,
    );

    let partnerRaw = 0;
    let partnerBreakdown: ElectionalDayScore['breakdown'] = [];
    let crossRaw = 0;
    let crossBreakdown: ElectionalDayScore['breakdown'] = [];

    if (isRelational) {
      // ── Multi-sample scoring for partner ──
      const partnerResult = scoreDayMultiSample(
        partnerNatal!,
        dayDate,
        partnerProfile!.birthLocation.latitude,
        partnerProfile!.birthLocation.longitude,
        config.scope,
        config.activity,
      );
      partnerRaw = partnerResult.rawScore;
      partnerBreakdown = partnerResult.breakdown;

      // ── Cross-activation (uses noon transit as reference) ──
      const noonDate = new Date(dayDate.getFullYear(), dayDate.getMonth(), dayDate.getDate(), 12, 0, 0);
      const transitForCross = calculateAstrologyData(
        noonDate,
        userProfile.birthLocation.latitude,
        userProfile.birthLocation.longitude,
        ASPECT_SETTINGS,
      );
      const crossResult = computeCrossActivation(
        userNatal,
        partnerNatal!,
        transitForCross,
        config.scope,
        config.activity,
      );
      crossRaw = crossResult.crossScore;
      crossBreakdown = crossResult.crossBreakdown;
    }

    // ── Combined score ──
    let combinedRaw = userResult.rawScore;
    if (isRelational) {
      const weighted = userResult.rawScore * RELATIONAL_USER_WEIGHT
        + partnerRaw * RELATIONAL_PARTNER_WEIGHT
        + crossRaw * RELATIONAL_CROSS_WEIGHT;
      const divergence = Math.abs(userResult.rawScore - partnerRaw);
      combinedRaw = weighted - divergence * RELATIONAL_DIVERGENCE_PENALTY;
    }

    const dateStr = `${dayDate.getFullYear()}-${String(dayDate.getMonth() + 1).padStart(2, '0')}-${String(dayDate.getDate()).padStart(2, '0')}`;

    rawDays.push({
      date: dateStr,
      userRaw: userResult.rawScore,
      partnerRaw,
      crossRaw,
      combinedRaw,
      userBreakdown: userResult.breakdown,
      partnerBreakdown,
      crossBreakdown,
    });
  }

  // ── Normalize ──
  const userNormalized = normalizeScores(rawDays.map(d => d.userRaw));
  const partnerNormalized = isRelational ? normalizeScores(rawDays.map(d => d.partnerRaw)) : [];
  const combinedNormalized = normalizeScores(rawDays.map(d => d.combinedRaw));

  // ── Build final day scores ──
  const dailyScores: ElectionalDayScore[] = rawDays.map((day, idx) => {
    // Merge breakdowns: user + partner + cross
    const allBreakdown = isRelational
      ? [...day.userBreakdown, ...day.partnerBreakdown, ...day.crossBreakdown]
          .sort((a, b) => Math.abs(b.influence) - Math.abs(a.influence))
          .slice(0, 8)
      : day.userBreakdown;

    const topFactors = allBreakdown
      .filter(b => Math.abs(b.influence) > 1)
      .slice(0, 4) // Show up to 4 factors (was 3, now includes potential cross)
      .map(b => b.description);

    return {
      date: day.date,
      score: combinedNormalized[idx],
      rawScore: Math.round(day.combinedRaw * 100) / 100,
      userScore: userNormalized[idx],
      partnerScore: isRelational ? partnerNormalized[idx] : undefined,
      combinedScore: isRelational ? combinedNormalized[idx] : undefined,
      crossScore: isRelational ? Math.round(day.crossRaw * 100) / 100 : undefined,
      userRawScore: Math.round(day.userRaw * 100) / 100,
      partnerRawScore: isRelational ? Math.round(day.partnerRaw * 100) / 100 : undefined,
      crossRawScore: isRelational ? Math.round(day.crossRaw * 100) / 100 : undefined,
      breakdown: allBreakdown,
      topFactors,
      samplingMethod: 'multi-sample' as const,
    };
  });

  // Find top 3 dates
  const topDates = [...dailyScores]
    .sort((a, b) => b.score - a.score)
    .slice(0, 3);

  return {
    config,
    dailyScores,
    topDates,
    calculatedAt: new Date().toISOString(),
  };
}

// ─── UTILITY: Format results for AI chat context ─────────────────────────────

export function formatElectionalResultsForAI(result: ElectionalResult): string {
  const lines: string[] = [];

  lines.push(`=== ELECTIONAL ANALYSIS RESULTS (v2) ===`);
  lines.push(`Scope: ${result.config.scope}`);
  lines.push(`Activity: ${result.config.activity}`);
  lines.push(`Mode: ${result.config.mode}`);
  lines.push(`Timeline: ${result.config.timeline} (${result.dailyScores.length} days)`);
  lines.push(`Sampling: multi-sample (00:00, 06:00, 12:00, 18:00)`);
  lines.push('');

  lines.push('TOP 3 RECOMMENDED DATES:');
  result.topDates.forEach((td, idx) => {
    const dateObj = new Date(td.date + 'T12:00:00');
    const formatted = dateObj.toLocaleDateString('it-IT', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });

    lines.push(`\n#${idx + 1}: ${formatted} (${td.date})`);
    lines.push(`  Score (normalized): ${td.score}/100`);
    lines.push(`  Raw Score: ${td.rawScore}`);

    if (result.config.mode === 'relational') {
      lines.push(`  User Score: ${td.userScore}/100 (raw: ${td.userRawScore})`);
      lines.push(`  Partner Score: ${td.partnerScore}/100 (raw: ${td.partnerRawScore})`);
      lines.push(`  Combined Score: ${td.combinedScore}/100`);
      if (td.crossScore !== undefined) {
        lines.push(`  Cross-Activation Score: ${td.crossScore} (synastry trigger bonus)`);
      }
    }

    lines.push(`  Key Factors:`);
    td.breakdown.slice(0, 5).forEach(b => {
      const sign = b.influence > 0 ? '+' : '';
      lines.push(`    ${sign}${b.influence}: ${b.description}`);
    });
  });

  // All daily scores (compact) for AI filtering
  lines.push(`\n=== ALL DAILY SCORES (date | score | rawScore | dayOfWeek) ===`);
  result.dailyScores.forEach(ds => {
    const dateObj = new Date(ds.date + 'T12:00:00');
    const dow = dateObj.toLocaleDateString('it-IT', { weekday: 'short' });
    lines.push(`${ds.date} | ${ds.score}/100 | raw:${ds.rawScore} | ${dow}`);
  });

  // Score distribution summary
  const scores = result.dailyScores.map(d => d.score);
  const avg = Math.round(scores.reduce((a, b) => a + b, 0) / scores.length);
  const favorable = scores.filter(s => s >= 65).length;
  const challenging = scores.filter(s => s < 40).length;

  lines.push(`\nSCORE DISTRIBUTION SUMMARY:`);
  lines.push(`  Average: ${avg}/100`);
  lines.push(`  Favorable days (≥65): ${favorable}`);
  lines.push(`  Challenging days (<40): ${challenging}`);
  lines.push(`  Neutral days: ${scores.length - favorable - challenging}`);

  return lines.join('\n');
}

/**
 * Compact version for sending as separate context to the edge function.
 * Includes top dates + breakdown + distribution summary but NOT the full
 * 365-line daily score dump (which would exceed message limits).
 * For follow-up filtering the edge function receives daily scores as a
 * compact array only if filters are active.
 */
export function formatElectionalContextCompact(
  result: ElectionalResult,
  filteredScores?: ElectionalDayScore[] | null,
  filterNote?: string
): string {
  const lines: string[] = [];

  lines.push(`ELECTIONAL ANALYSIS (v2)`);
  lines.push(`Scope: ${result.config.scope} | Activity: ${result.config.activity} | Mode: ${result.config.mode}`);
  lines.push(`Timeline: ${result.config.timeline} (${result.dailyScores.length} days)`);

  lines.push('\nTOP 3 RECOMMENDED DATES:');
  const topDates = filteredScores
    ? [...filteredScores].sort((a, b) => b.score - a.score).slice(0, 3)
    : result.topDates;

  topDates.forEach((td, idx) => {
    const dateObj = new Date(td.date + 'T12:00:00');
    const formatted = dateObj.toLocaleDateString('it-IT', {
      weekday: 'long', day: 'numeric', month: 'long',
    });
    lines.push(`#${idx + 1}: ${formatted} — Score ${td.score}/100 (raw: ${td.rawScore})`);

    if (result.config.mode === 'relational') {
      lines.push(`  Tu: ${td.userScore}/100 | Partner: ${td.partnerScore}/100 | Combinato: ${td.combinedScore}/100`);
      if (td.crossScore !== undefined) lines.push(`  Cross-Activation: ${td.crossScore}`);
    }

    lines.push(`  Fattori:`);
    td.breakdown.slice(0, 5).forEach(b => {
      lines.push(`    ${b.influence > 0 ? '+' : ''}${b.influence}: ${b.description}`);
    });
  });

  // Distribution summary
  const scores = (filteredScores ?? result.dailyScores).map(d => d.score);
  const avg = Math.round(scores.reduce((a, b) => a + b, 0) / scores.length);
  const favorable = scores.filter(s => s >= 65).length;
  const challenging = scores.filter(s => s < 40).length;

  lines.push(`\nDistribuzione: avg=${avg}/100, favorevoli(≥65)=${favorable}, sfidanti(<40)=${challenging}, neutri=${scores.length - favorable - challenging}`);

  if (filterNote) lines.push(filterNote);

  // If filtered, include the top 10 filtered day scores so Gemini can reason about them
  if (filteredScores && filteredScores.length > 0) {
    const top10 = [...filteredScores].sort((a, b) => b.score - a.score).slice(0, 10);
    lines.push(`\nTop 10 date filtrate:`);
    top10.forEach(ds => {
      const dow = new Date(ds.date + 'T12:00:00').toLocaleDateString('it-IT', { weekday: 'short' });
      lines.push(`${ds.date} (${dow}) — ${ds.score}/100`);
    });
  }

  return lines.join('\n');
}
