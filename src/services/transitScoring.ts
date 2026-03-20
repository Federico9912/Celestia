
import { AstrologyData, PlanetName, AspectType } from '../types';

export interface AreaScore {
  area: string;
  score: number; // 0-100
  interpretation: 'challenging' | 'neutral' | 'favorable';
  primaryFactors: string[];
}

export interface DashboardScores {
  energy: AreaScore;
  communication: AreaScore;
  relationships: AreaScore;
  emotions: AreaScore;
  work: AreaScore;
  creativity: AreaScore;
  timestamp: string;
}

const getInterpretation = (score: number): 'challenging' | 'neutral' | 'favorable' => {
  if (score < 40) return 'challenging';
  if (score > 65) return 'favorable';
  return 'neutral';
};

const clamp = (val: number) => Math.max(0, Math.min(100, val));

// Helper: Check aspect impact
const getAspectScore = (
    data: AstrologyData, 
    planetName: string, 
    benefics: string[] = ['Jupiter', 'Venus', 'Sun'], 
    malefics: string[] = ['Saturn', 'Mars', 'Pluto']
): { score: number, reasons: string[] } => {
    let score = 0;
    const reasons: string[] = [];

    data.aspects.forEach(aspect => {
        const otherPlanet = aspect.planet1 === planetName ? aspect.planet2 : aspect.planet1;
        const isTarget = aspect.planet1 === planetName || aspect.planet2 === planetName;
        
        if (!isTarget) return;
        
        // Safety check to prevent self-aspects or errors
        if (otherPlanet === planetName) return;

        // Trines/Sextiles (Harmonious)
        if (aspect.type === AspectType.Trine || aspect.type === AspectType.Sextile) {
            if (benefics.includes(otherPlanet)) {
                score += 10;
                reasons.push(`${planetName} ${aspect.type} ${otherPlanet} (+10)`);
            } else if (malefics.includes(otherPlanet)) {
                score += 5; // Soft aspect to malefic helps integration
                reasons.push(`${planetName} ${aspect.type} ${otherPlanet} (+5)`);
            } else {
                score += 5;
                reasons.push(`${planetName} ${aspect.type} ${otherPlanet} (+5)`);
            }
        }
        
        // Squares/Oppositions (Challenging)
        if (aspect.type === AspectType.Square || aspect.type === AspectType.Opposition) {
            if (malefics.includes(otherPlanet)) {
                score -= 15;
                reasons.push(`${planetName} ${aspect.type} ${otherPlanet} (-15)`);
            } else if (benefics.includes(otherPlanet)) {
                score -= 5; // Tension with benefic isn't too bad
                reasons.push(`${planetName} ${aspect.type} ${otherPlanet} (-5)`);
            } else {
                score -= 10;
                reasons.push(`${planetName} ${aspect.type} ${otherPlanet} (-10)`);
            }
        }

        // Conjunctions
        if (aspect.type === AspectType.Conjunction) {
            if (benefics.includes(otherPlanet)) {
                score += 15;
                reasons.push(`${planetName} conjunct ${otherPlanet} (+15)`);
            } else if (malefics.includes(otherPlanet)) {
                score -= 10; // Conjunction to malefic usually intense/heavy
                reasons.push(`${planetName} conjunct ${otherPlanet} (-10)`);
            }
        }
    });

    return { score, reasons };
};

// --- SCORING FUNCTIONS ---

const calculateEnergyScore = (data: AstrologyData): AreaScore => {
    let score = 50;
    const factors: string[] = [];
    
    // 1. Mars Condition
    const mars = data.planets.find(p => p.name === PlanetName.Mars);
    if (mars) {
        if ([1, 10].includes(mars.house)) { score += 15; factors.push("Mars in angular house (High Drive)"); }
        if ([4, 7].includes(mars.house)) { score += 10; factors.push("Mars in angular house"); }
        if (mars.isRetrograde) { score -= 20; factors.push("Mars Retrograde (Low Vitality)"); }
    }

    // 2. Sun Condition
    const sun = data.planets.find(p => p.name === PlanetName.Sun);
    if (sun) {
        if ([1, 5, 9].includes(sun.house)) { score += 10; factors.push("Sun in Fire House (Vitality)"); }
    }

    // 3. Aspects
    const aspectInfo = getAspectScore(data, PlanetName.Mars);
    score += aspectInfo.score;
    factors.push(...aspectInfo.reasons.slice(0, 2));

    return {
        area: 'Energy',
        score: clamp(score),
        interpretation: getInterpretation(clamp(score)),
        primaryFactors: [...new Set(factors)]
    };
};

const calculateCommunicationScore = (data: AstrologyData): AreaScore => {
    let score = 50;
    const factors: string[] = [];

    // 1. Mercury Condition
    const mercury = data.planets.find(p => p.name === PlanetName.Mercury);
    if (mercury) {
        if ([3, 9, 11].includes(mercury.house)) { score += 15; factors.push(`Mercury in ${mercury.house}H (Strong Flow)`); }
        if (mercury.isRetrograde) { score -= 25; factors.push("Mercury Retrograde (Misunderstandings)"); }
    }

    // 2. Aspects
    const aspectInfo = getAspectScore(data, PlanetName.Mercury);
    score += aspectInfo.score;
    factors.push(...aspectInfo.reasons.slice(0, 2));

    return {
        area: 'Communication',
        score: clamp(score),
        interpretation: getInterpretation(clamp(score)),
        primaryFactors: [...new Set(factors)]
    };
};

const calculateRelationshipsScore = (data: AstrologyData): AreaScore => {
    let score = 50;
    const factors: string[] = [];

    // 1. Venus Condition
    const venus = data.planets.find(p => p.name === PlanetName.Venus);
    if (venus) {
        if ([7].includes(venus.house)) { score += 20; factors.push("Venus in 7th House (Partnership Focus)"); }
        if ([5].includes(venus.house)) { score += 10; factors.push("Venus in 5th House (Romance)"); }
        if (venus.isRetrograde) { score -= 20; factors.push("Venus Retrograde (Re-evaluating Love)"); }
    }

    // 2. Aspects to Venus and Mars
    const venusAspects = getAspectScore(data, PlanetName.Venus);
    score += venusAspects.score;
    factors.push(...venusAspects.reasons.slice(0, 2));

    return {
        area: 'Relationships',
        score: clamp(score),
        interpretation: getInterpretation(clamp(score)),
        primaryFactors: [...new Set(factors)]
    };
};

const calculateEmotionsScore = (data: AstrologyData): AreaScore => {
    let score = 50;
    const factors: string[] = [];

    // 1. Moon Condition
    const moon = data.planets.find(p => p.name === PlanetName.Moon);
    if (moon) {
        // Water houses increase emotional depth/intensity (neutral score but significant)
        // Angular houses make emotions visible
        if ([1, 4, 7, 10].includes(moon.house)) { score += 5; factors.push("Moon Angular (Emotions Visible)"); }
        // Sign influence (simplified)
        if (['Cancer', 'Pisces', 'Scorpio'].includes(moon.sign)) { 
            factors.push(`Moon in ${moon.sign} (High Sensitivity)`); 
            // Score doesn't change much, just quality
        }
    }

    // 2. Aspects
    const aspectInfo = getAspectScore(data, PlanetName.Moon);
    score += aspectInfo.score;
    factors.push(...aspectInfo.reasons.slice(0, 2));

    return {
        area: 'Emotions',
        score: clamp(score),
        interpretation: getInterpretation(clamp(score)),
        primaryFactors: [...new Set(factors)]
    };
};

const calculateWorkScore = (data: AstrologyData): AreaScore => {
    let score = 50;
    const factors: string[] = [];

    // 1. Saturn & Mars
    const saturn = data.planets.find(p => p.name === PlanetName.Saturn);
    if (saturn) {
        if ([10, 6].includes(saturn.house)) { score += 15; factors.push("Saturn in Work House (Discipline)"); }
        if (saturn.isRetrograde) { score -= 10; factors.push("Saturn Rx (Delays)"); }
    }

    const mars = data.planets.find(p => p.name === PlanetName.Mars);
    if (mars && [6, 10].includes(mars.house)) {
        score += 15; 
        factors.push("Mars in Work House (Drive)");
    }

    // 2. Aspects to Saturn
    const saturnAspects = getAspectScore(data, PlanetName.Saturn);
    score += saturnAspects.score;
    if (saturnAspects.reasons.length > 0) factors.push(saturnAspects.reasons[0]);

    return {
        area: 'Work',
        score: clamp(score),
        interpretation: getInterpretation(clamp(score)),
        primaryFactors: [...new Set(factors)]
    };
};

const calculateCreativityScore = (data: AstrologyData): AreaScore => {
    let score = 50;
    const factors: string[] = [];

    // 1. Sun & Venus (Self-expression & Art)
    const sun = data.planets.find(p => p.name === PlanetName.Sun);
    if (sun && [5].includes(sun.house)) { score += 20; factors.push("Sun in 5th House (Expression)"); }

    const venus = data.planets.find(p => p.name === PlanetName.Venus);
    if (venus && [5].includes(venus.house)) { score += 15; factors.push("Venus in 5th House (Artistry)"); }

    // 2. Neptune (Inspiration)
    const neptuneAspects = getAspectScore(data, PlanetName.Neptune, ['Sun', 'Venus', 'Mercury']);
    score += neptuneAspects.score;
    if (neptuneAspects.reasons.length > 0) factors.push(neptuneAspects.reasons[0]);

    return {
        area: 'Creativity',
        score: clamp(score),
        interpretation: getInterpretation(clamp(score)),
        primaryFactors: [...new Set(factors)]
    };
};

export const calculateDashboardScores = (astroData: AstrologyData): DashboardScores => {
    return {
        energy: calculateEnergyScore(astroData),
        communication: calculateCommunicationScore(astroData),
        relationships: calculateRelationshipsScore(astroData),
        emotions: calculateEmotionsScore(astroData),
        work: calculateWorkScore(astroData),
        creativity: calculateCreativityScore(astroData),
        timestamp: new Date().toISOString()
    };
};
