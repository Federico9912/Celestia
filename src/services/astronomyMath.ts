
import { PlanetName, ZodiacSign, PlanetPosition, HouseCusp, AstrologyData, Coordinates, AspectType, PlanetAspect } from '../types';

const DEGS = 180 / Math.PI;
const RADS = Math.PI / 180;

// Normalize angle to 0-360
const norm360 = (x: number): number => {
  x = x % 360;
  if (x < 0) x += 360;
  return x;
};

// Normalize angle to 0-2PI (for math functions)
const norm2PI = (x: number): number => {
  x = x % (2 * Math.PI);
  if (x < 0) x += (2 * Math.PI);
  return x;
};

const getZodiacSign = (lon: number): { sign: ZodiacSign, degree: number } => {
  const signs = Object.values(ZodiacSign);
  const index = Math.floor(lon / 30);
  const degree = lon % 30;
  return { sign: signs[index % 12], degree };
};

const getJulianDay = (date: Date): number => {
  return (date.getTime() / 86400000) + 2440587.5;
};

// --- Moon Phase & Eclipse Logic ---

export interface MoonPhaseData {
    phaseAngle: number; // 0-360
    illumination: number; // 0-1
    phaseName: string;
    isEclipsePossible: boolean;
    eclipseType?: 'Solar' | 'Lunar' | null;
    distanceToNode: number;
}

export const calculateMoonPhase = (sunLon: number, moonLon: number, nodeLon: number): MoonPhaseData => {
    // Elongation (Angle from Sun to Moon)
    let elongation = moonLon - sunLon;
    if (elongation < 0) elongation += 360;
    
    // Illumination
    // 0 deg = New Moon (0%), 180 deg = Full Moon (100%)
    const illumination = (1 - Math.cos(elongation * RADS)) / 2;
    
    // Phase Name
    let phaseName = '';
    if (elongation < 10 || elongation > 350) phaseName = 'New Moon';
    else if (elongation < 85) phaseName = 'Waxing Crescent';
    else if (elongation < 95) phaseName = 'First Quarter';
    else if (elongation < 170) phaseName = 'Waxing Gibbous';
    else if (elongation < 190) phaseName = 'Full Moon';
    else if (elongation < 265) phaseName = 'Waning Gibbous';
    else if (elongation < 275) phaseName = 'Last Quarter';
    else phaseName = 'Waning Crescent';

    // Eclipse Check
    // Solar Eclipse: New Moon + Near Node
    // Lunar Eclipse: Full Moon + Near Node
    
    // Distance to nearest Node (Ascending or Descending)
    // Nodes are 180 degrees apart.
    const distToAscNode = Math.abs(sunLon - nodeLon);
    const distToDescNode = Math.abs(sunLon - norm360(nodeLon + 180));
    
    // Find smallest angular distance accounting for 360 wrap
    const normalizeDist = (d: number) => Math.min(d, 360 - d);
    const distNode = Math.min(normalizeDist(distToAscNode), normalizeDist(distToDescNode));
    
    // Solar Eclipse limit approx 18.5 deg (major/minor), Lunar approx 12.5 deg
    const solarLimit = 18.5;
    const lunarLimit = 12.5;
    
    let isEclipsePossible = false;
    let eclipseType: 'Solar' | 'Lunar' | null = null;
    
    if (phaseName === 'New Moon' && distNode < solarLimit) {
        isEclipsePossible = true;
        eclipseType = 'Solar';
    } else if (phaseName === 'Full Moon' && distNode < lunarLimit) {
        isEclipsePossible = true;
        eclipseType = 'Lunar';
    }

    return {
        phaseAngle: elongation,
        illumination,
        phaseName,
        isEclipsePossible,
        eclipseType,
        distanceToNode: distNode
    };
};

export interface LunarEvent {
  date: Date;
  type: 'New Moon' | 'Full Moon';
  sign: ZodiacSign;
  degree: number;
  isEclipse: boolean;
  eclipseType?: 'Solar' | 'Lunar';
}

// Scans for New/Full moons in the given month(s)
export const calculateLunarPhases = (startDate: Date, monthsForward: number = 1): LunarEvent[] => {
    const events: LunarEvent[] = [];
    
    // Clone date to start at beginning of the requested month
    let t = new Date(startDate);
    t.setDate(1);
    t.setHours(0,0,0,0);

    const endDate = new Date(t);
    endDate.setMonth(endDate.getMonth() + monthsForward);
    
    // We step in 6-hour increments to find crossings
    const stepSize = 6 * 60 * 60 * 1000; 

    let prevElongation = -1;
    let prevTime = t.getTime();

    // Initial elongation
    const jdStart = getJulianDay(t);
    const TStart = getCenturies(jdStart);
    const sunStart = getSunPosition(TStart);
    const moonStart = getMoonPosition(TStart, sunStart.lambda);
    let elStart = moonStart.lambda - sunStart.lambda;
    if (elStart < 0) elStart += 360;
    prevElongation = elStart;

    while (t < endDate) {
        t = new Date(t.getTime() + stepSize);
        const jd = getJulianDay(t);
        const T = getCenturies(jd);
        const sun = getSunPosition(T);
        const moon = getMoonPosition(T, sun.lambda);
        
        let el = moon.lambda - sun.lambda;
        if (el < 0) el += 360;

        // Detect wrap around 0/360 (New Moon)
        // If prev > 300 and current < 60, we wrapped
        if (prevElongation > 300 && el < 60) {
             // New Moon Crossing
             refineAndAddEvent(prevTime, t.getTime(), 0, events);
        }
        
        // Detect crossing 180 (Full Moon)
        if (prevElongation < 180 && el >= 180) {
             // Full Moon Crossing
             refineAndAddEvent(prevTime, t.getTime(), 180, events);
        }

        prevElongation = el;
        prevTime = t.getTime();
    }

    return events;
};

// Binary search to find precise time of exact phase angle (0 or 180)
const refineAndAddEvent = (t1: number, t2: number, targetAngle: number, events: LunarEvent[]) => {
    let low = t1;
    let high = t2;
    let preciseTime = low;
    
    // 10 iterations is usually enough for minute-level precision
    for(let i=0; i<15; i++) {
        const mid = low + (high - low) / 2;
        const jd = getJulianDay(new Date(mid));
        const T = getCenturies(jd);
        const sun = getSunPosition(T);
        const moon = getMoonPosition(T, sun.lambda);
        
        let el = moon.lambda - sun.lambda;
        if (el < 0) el += 360;
        
        // If target is 0 (New Moon), we handle 359->1 wrap logic
        // We normalize 'el' to be close to 0 for comparison
        let diff = el - targetAngle;
        if (targetAngle === 0) {
             if (el > 180) diff = el - 360;
             else diff = el;
        }

        if (diff > 0) {
             high = mid;
        } else {
             low = mid;
        }
        preciseTime = mid;
    }

    // Final Calculation
    const date = new Date(preciseTime);
    const jd = getJulianDay(date);
    const T = getCenturies(jd);
    const sun = getSunPosition(T);
    const moon = getMoonPosition(T, sun.lambda);
    const { sign, degree } = getZodiacSign(moon.lambda);

    // Eclipse Check logic reused
    const meanNode = norm360(125.04452 - 1934.136261 * T);
    // Rough True Node calc for eclipse check
    const trueNode = norm360(meanNode - 1.5 * Math.sin(2 * (moon.lambda - meanNode) * RADS));
    
    const distToAscNode = Math.abs(sun.lambda - trueNode);
    const distToDescNode = Math.abs(sun.lambda - norm360(trueNode + 180));
    const normalizeDist = (d: number) => Math.min(d, 360 - d);
    const distNode = Math.min(normalizeDist(distToAscNode), normalizeDist(distToDescNode));

    const solarLimit = 18.5; 
    const lunarLimit = 12.5;

    let isEclipse = false;
    let eclipseType: 'Solar' | 'Lunar' | undefined = undefined;

    if (targetAngle === 0 && distNode < solarLimit) {
        isEclipse = true;
        eclipseType = 'Solar';
    } else if (targetAngle === 180 && distNode < lunarLimit) {
        isEclipse = true;
        eclipseType = 'Lunar';
    }

    events.push({
        date,
        type: targetAngle === 0 ? 'New Moon' : 'Full Moon',
        sign,
        degree,
        isEclipse,
        eclipseType
    });
};

// --- Aspect Calculation Logic ---

const ASPECT_ANGLES: Record<AspectType, number> = {
  [AspectType.Conjunction]: 0,
  [AspectType.Opposition]: 180,
  [AspectType.Square]: 90,
  [AspectType.Trine]: 120,
  [AspectType.Sextile]: 60
};

// Single Chart Aspects
const calculateAspects = (planets: PlanetPosition[], orbLimit: number, enabledTypes: AspectType[]): PlanetAspect[] => {
  const aspects: PlanetAspect[] = [];
  
  for (let i = 0; i < planets.length; i++) {
    for (let j = i + 1; j < planets.length; j++) {
      const p1 = planets[i];
      const p2 = planets[j];
      const aspect = checkAspect(p1, p2, orbLimit, enabledTypes);
      if (aspect) aspects.push(aspect);
    }
  }
  return aspects;
};

// Cross-Chart Aspects (Synastry/Transits)
export const calculateTransitAspects = (natalPlanets: PlanetPosition[], transitPlanets: PlanetPosition[], orbLimit: number, enabledTypes: AspectType[]): PlanetAspect[] => {
    const aspects: PlanetAspect[] = [];
    
    for (const natalP of natalPlanets) {
        for (const transitP of transitPlanets) {
            const aspect = checkAspect(natalP, transitP, orbLimit, enabledTypes);
            if (aspect) {
                aspects.push({
                    ...aspect,
                    isTransit: true
                });
            }
        }
    }
    return aspects;
};

const checkAspect = (p1: PlanetPosition, p2: PlanetPosition, orbLimit: number, enabledTypes: AspectType[]): PlanetAspect | null => {
    let diff = Math.abs(p1.longitude - p2.longitude);
    if (diff > 180) diff = 360 - diff;

    for (const type of enabledTypes) {
      const angle = ASPECT_ANGLES[type];
      const currentOrb = Math.abs(diff - angle);
      
      if (currentOrb <= orbLimit) {
        return {
          planet1: p1.name,
          planet2: p2.name,
          type: type,
          degree: diff,
          orb: currentOrb
        };
      }
    }
    return null;
};

// --- Meeus / JPL Algorithms ---

// 1. Time in Julian Centuries from J2000
const getCenturies = (jd: number): number => {
  return (jd - 2451545.0) / 36525.0;
};

// 2. Solar Coordinates (Meeus Ch 25 - Low precision but sufficient for geocentric conversion)
// Returns Geocentric Ecliptic coordinates of the Sun (Mean Equinox of Date)
const getSunPosition = (T: number) => {
  const L0 = norm360(280.46646 + 36000.76983 * T + 0.0003032 * T * T);
  const M = norm360(357.52911 + 35999.05029 * T - 0.0001537 * T * T);
  const e = 0.016708634 - 0.000042037 * T - 0.0000001267 * T * T;

  // Sun's Equation of Center
  const C = (1.914602 - 0.004817 * T - 0.000014 * T * T) * Math.sin(M * RADS)
          + (0.019993 - 0.000101 * T) * Math.sin(2 * M * RADS)
          + 0.000289 * Math.sin(3 * M * RADS);

  const trueLong = L0 + C;
  // Radius Vector (AU)
  const v = M + C;
  const R = (1.000001018 * (1 - e * e)) / (1 + e * Math.cos(v * RADS));
  
  // Apparent Longitude (Nutations ignored for speed, Aberration approx)
  const omega = 125.04 - 1934.136 * T;
  const lambda = norm360(trueLong - 0.00569 - 0.00478 * Math.sin(omega * RADS));

  return { lambda, R, x: R * Math.cos(lambda * RADS), y: R * Math.sin(lambda * RADS), z: 0 };
};

// 3. Moon Position (Meeus Ch 47 - Truncated ELP-2000-82)
// Returns Lambda and also returns Mean Anomaly M_prime needed for node correction
const getMoonPosition = (T: number, sunLambda: number) => {
  // Mean arguments
  const L_prime = norm360(218.316410 + 481267.8812342 * T); // Mean Longitude
  const D = norm360(297.850192 + 445267.1114034 * T);       // Mean Elongation
  const M = norm360(357.529109 + 35999.0502909 * T);        // Sun Mean Anomaly
  const M_prime = norm360(134.963396 + 477198.8675055 * T); // Moon Mean Anomaly
  const F = norm360(93.272095 + 483202.0175233 * T);        // Argument of Latitude

  // Convert to radians
  const Dr = D * RADS;
  const Mr = M * RADS;
  const Mpr = M_prime * RADS;
  const Fr = F * RADS;

  // Periodic terms (Sum of sine arguments)
  let Sigma_l = 0;
  
  // Major terms (> 0.05 degrees)
  Sigma_l += 6.288774 * Math.sin(Mpr);             // Equation of Center
  Sigma_l += 1.274027 * Math.sin(2 * Dr - Mpr);    // Evection
  Sigma_l += 0.658314 * Math.sin(2 * Dr);          // Variation
  Sigma_l -= 0.185116 * Math.sin(Mr);              // Annual Equation
  Sigma_l -= 0.114332 * Math.sin(2 * Fr);
  Sigma_l -= 0.058793 * Math.sin(2 * Dr - 2 * Mpr);
  Sigma_l += 0.057066 * Math.sin(2 * Dr - Mpr - Mr);
  Sigma_l += 0.053322 * Math.sin(2 * Dr + Mpr);
  Sigma_l += 0.045758 * Math.sin(2 * Dr - Mr);
  
  const lambda = norm360(L_prime + Sigma_l);
  
  return { lambda, M_prime };
};

// 4. Planetary Elements (JPL approx 3000 year series - J2000 Frame)
// NOTE: w = Longitude of Perihelion (w = Node + Omega), NOT Argument of Perihelion
const PLANET_DATA: Record<string, any> = {
  Mercury: { a: 0.38709893, e: [0.20563069, 0.00002527], I: [7.00487, 0.00182], L: [252.25084, 149472.67464], w: [77.45645, 0.16047], node: [48.33167, -0.12542] },
  Venus:   { a: 0.72333199, e: [0.00677323, -0.00004938], I: [3.39471, 0.00161], L: [181.97980, 58517.81568], w: [131.53298, 0.79791], node: [76.68069, -0.24688] },
  Mars:    { a: 1.52366231, e: [0.09341233, 0.00011902], I: [1.85061, -0.00041], L: [355.45332, 19140.29931], w: [336.04084, 1.56955], node: [49.57854, -0.29496] },
  Jupiter: { a: 5.20336301, e: [0.04839266, -0.00012880], I: [1.30530, -0.00050], L: [34.40438, 3034.90565], w: [14.75385, 0.21252], node: [100.55615, 0.16393] },
  Saturn:  { a: 9.53707032, e: [0.05415060, -0.00036762], I: [2.48446, 0.00062], L: [49.94432, 1222.11379], w: [92.43194, -0.37053], node: [113.71504, -0.15902] },
  Uranus:  { a: 19.19126393, e: [0.04716771, -0.00019150], I: [0.76986, -0.00045], L: [313.23218, 428.46697], w: [170.96424, 0.65520], node: [74.22988, 0.33400] },
  Neptune: { a: 30.06896348, e: [0.00858587, 0.00002514], I: [1.76917, -0.00035], L: [304.88003, 218.48620], w: [44.97135, 0.29742], node: [131.72169, -0.00621] },
  Pluto:   { a: 39.482, e: [0.2488, 0], I: [17.14175, 0], L: [238.92881, 145.2078], w: [224.06676, -0.03263], node: [110.30347, -0.00183] },
  // Chiron CORRECTED J2000 (JPL Horizons)
  Chiron:  { a: 13.670, e: [0.381, 0], I: [6.93, 0], L: [215.75, 710.0], w: [188.29, 0], node: [208.73, 0] } 
};

// Calculate perturbations for Jupiter, Saturn, Uranus (Meeus Ch. 32 simplified)
const getPerturbations = (name: string, T: number, meanAnomalies: { M_J: number, M_S: number }): number => {
    const { M_J, M_S } = meanAnomalies;
    
    // Arguments in Radians
    const M_Jr = M_J * RADS;
    const M_Sr = M_S * RADS;

    let corr = 0;

    if (name === 'Jupiter') {
        // The Great Inequality Terms
        corr += -0.332 * Math.sin(2 * M_Jr - 5 * M_Sr - 67.6 * RADS);
        corr += -0.056 * Math.sin(2 * M_Jr - 2 * M_Sr + 21 * RADS);
        corr += +0.042 * Math.sin(3 * M_Jr - 5 * M_Sr + 21 * RADS);
        corr += -0.036 * Math.sin(M_Jr - 2 * M_Sr);
        corr += +0.022 * Math.cos(M_Jr - M_Sr);
        corr += +0.023 * Math.sin(2 * M_Jr - 3 * M_Sr + 52 * RADS);
        corr += -0.016 * Math.sin(M_Jr - 5 * M_Sr - 69 * RADS);
    } else if (name === 'Saturn') {
        corr += +0.812 * Math.sin(2 * M_Jr - 5 * M_Sr - 67.6 * RADS);
        corr += -0.229 * Math.cos(2 * M_Jr - 4 * M_Sr - 2 * RADS);
        corr += +0.119 * Math.sin(M_Jr - 2 * M_Sr - 3 * RADS);
        corr += +0.046 * Math.sin(2 * M_Jr - 6 * M_Sr - 69 * RADS);
        corr += +0.014 * Math.sin(M_Jr - 3 * M_Sr + 32 * RADS);
    } else if (name === 'Uranus') {
        // Terms involving J and S affecting U
        corr += +0.040 * Math.sin(M_Sr - 2 * M_Jr + 6 * RADS);
        corr += +0.035 * Math.sin(M_Sr - 3 * M_Jr + 33 * RADS);
        corr += -0.015 * Math.sin(M_Jr - M_Sr + 20 * RADS);
    }

    return corr; // Degrees
};

const getPlanetPosition = (name: string, T: number, sunPos: {x: number, y: number, z: number}, perturbations: number = 0) => {
  const p = PLANET_DATA[name];
  if (!p) return 0;

  // Calculate elements at time T
  const a = p.a; 
  const e = p.e[0] + p.e[1] * T;
  const I = (p.I[0] + p.I[1] * T) * RADS;
  const L = norm360(p.L[0] + p.L[1] * T); 
  const w = norm360(p.w[0] + p.w[1] * T); 
  const node = norm360(p.node[0] + p.node[1] * T); 

  const omega = norm360(w - node) * RADS;
  const nodeRad = node * RADS;

  const M = norm360(L - w); 
  
  let E = M * RADS;
  let delta = 1;
  let i = 0;
  while (Math.abs(delta) > 1e-7 && i < 20) {
    delta = (E - e * Math.sin(E) - M * RADS) / (1 - e * Math.cos(E));
    E -= delta;
    i++;
  }

  const x_prime = a * (Math.cos(E) - e);
  const y_prime = a * Math.sqrt(1 - e * e) * Math.sin(E);

  const cosO = Math.cos(omega);
  const sinO = Math.sin(omega);
  const cosI = Math.cos(I);
  const sinI = Math.sin(I);
  const cosN = Math.cos(nodeRad);
  const sinN = Math.sin(nodeRad);

  const x_orbit = x_prime * cosO - y_prime * sinO;
  const y_orbit = x_prime * sinO + y_prime * cosO;
  
  const x_inc = x_orbit;
  const y_inc = y_orbit * cosI;
  const z_inc = y_orbit * sinI;

  const x_helio_J2000 = x_inc * cosN - y_inc * sinN;
  const y_helio_J2000 = x_inc * sinN + y_inc * cosN;
  const z_helio_J2000 = z_inc;

  const P_deg = (5029.0966 * T + 1.1116 * T * T) / 3600;
  const P_rad = P_deg * RADS;
  const cosP = Math.cos(P_rad);
  const sinP = Math.sin(P_rad);

  const x_helio_date = x_helio_J2000 * cosP - y_helio_J2000 * sinP;
  const y_helio_date = x_helio_J2000 * sinP + y_helio_J2000 * cosP;
  const z_helio_date = z_helio_J2000;

  const x_geo = x_helio_date + sunPos.x;
  const y_geo = y_helio_date + sunPos.y;
  const z_geo = z_helio_date + sunPos.z;

  let lambda = norm360(Math.atan2(y_geo, x_geo) * DEGS);
  
  // Apply perturbation correction to the final geocentric longitude
  lambda += perturbations;

  return norm360(lambda);
};

// Helper to get Mean Anomaly for Perturbation Calculation
const getMeanAnomaly = (name: string, T: number): number => {
    const p = PLANET_DATA[name];
    if (!p) return 0;
    const L = norm360(p.L[0] + p.L[1] * T);
    const w = norm360(p.w[0] + p.w[1] * T);
    return norm360(L - w);
};

interface AspectSettings {
  orb: number;
  activeAspects: AspectType[];
}

export const calculateAstrologyData = (
  date: Date, 
  lat: number, 
  lng: number, 
  aspectSettings: AspectSettings = { 
    orb: 8, 
    activeAspects: [AspectType.Conjunction, AspectType.Opposition, AspectType.Square, AspectType.Trine, AspectType.Sextile] 
  }
): AstrologyData => {
  const jd = getJulianDay(date);
  const T = getCenturies(jd);

  // 1. Sun
  const sunData = getSunPosition(T);
  
  // 2. Planets
  const planetsRaw: Partial<Record<PlanetName, number>> = {};
  planetsRaw[PlanetName.Sun] = sunData.lambda;
  
  const moonData = getMoonPosition(T, sunData.lambda);
  planetsRaw[PlanetName.Moon] = moonData.lambda;
  
  // Calculate Mean Anomalies for Jupiter and Saturn first (for perturbations)
  const M_J = getMeanAnomaly('Jupiter', T);
  const M_S = getMeanAnomaly('Saturn', T);
  
  const planetNames = ['Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn', 'Uranus', 'Neptune', 'Pluto', 'Chiron'];
  planetNames.forEach(name => {
    const perturbation = getPerturbations(name, T, { M_J, M_S });
    planetsRaw[name as PlanetName] = getPlanetPosition(name, T, sunData, perturbation);
  });

  // 3. Nodes 
  // Mean Node
  const meanNode = norm360(125.04452 - 1934.136261 * T);
  planetsRaw[PlanetName.MeanNode] = meanNode;
  
  // True Node
  planetsRaw[PlanetName.TrueNode] = norm360(meanNode - 1.5 * Math.sin(2 * (moonData.lambda - meanNode) * RADS));

  // 4. Lilith (Mean Apogee)
  const meanPerigee = norm360(83.0 + 4069.01368 * T);
  planetsRaw[PlanetName.Lilith] = norm360(meanPerigee + 180);

  // 5. Houses
  // Obliquity of Date
  const obl = 23.4392911 - 0.0130042 * T;
  const houses = calculatePlacidusHouses(jd, lat, lng, obl);
  
  // ── Compute speed & retrograde via finite-difference ──────────────────────
  // We calculate positions at T - δ (1 day earlier) and derive daily speed.
  // Retrograde = negative geocentric longitudinal speed.
  const DELTA_DAYS = 1; // 1-day finite difference
  const jdPrev = jd - DELTA_DAYS;
  const TPrev = getCenturies(jdPrev);
  const sunDataPrev = getSunPosition(TPrev);

  const prevPositions: Partial<Record<PlanetName, number>> = {};
  prevPositions[PlanetName.Sun] = sunDataPrev.lambda;

  const moonDataPrev = getMoonPosition(TPrev, sunDataPrev.lambda);
  prevPositions[PlanetName.Moon] = moonDataPrev.lambda;

  const M_J_prev = getMeanAnomaly('Jupiter', TPrev);
  const M_S_prev = getMeanAnomaly('Saturn', TPrev);
  planetNames.forEach(name => {
    const perturbation = getPerturbations(name, TPrev, { M_J: M_J_prev, M_S: M_S_prev });
    prevPositions[name as PlanetName] = getPlanetPosition(name, TPrev, sunDataPrev, perturbation);
  });
  // Nodes & Lilith previous
  const meanNodePrev = norm360(125.04452 - 1934.136261 * TPrev);
  prevPositions[PlanetName.MeanNode] = meanNodePrev;
  prevPositions[PlanetName.TrueNode] = norm360(meanNodePrev - 1.5 * Math.sin(2 * (moonDataPrev.lambda - meanNodePrev) * RADS));
  const meanPerigeePrev = norm360(83.0 + 4069.01368 * TPrev);
  prevPositions[PlanetName.Lilith] = norm360(meanPerigeePrev + 180);

  const planets: PlanetPosition[] = Object.keys(planetsRaw).map((key) => {
    const pName = key as PlanetName;
    const lon = planetsRaw[pName]!;
    const lonPrev = prevPositions[pName] ?? lon;
    const { sign, degree } = getZodiacSign(lon);
    const house = getHouseForLongitude(lon, houses.cusps);

    // Speed = change in geocentric longitude per day (degrees/day)
    // Handle 360° wrap-around: if diff > 180 → planet crossed 0°
    let dLon = lon - lonPrev;
    if (dLon > 180) dLon -= 360;
    if (dLon < -180) dLon += 360;
    const speed = dLon / DELTA_DAYS;

    // Sun and Moon are never retrograde; Nodes/Lilith use mean motion (not physical retro)
    const NON_RETRO_BODIES = new Set<PlanetName>([
      PlanetName.Sun, PlanetName.Moon,
      PlanetName.MeanNode, PlanetName.TrueNode, PlanetName.Lilith,
    ]);
    const isRetrograde = NON_RETRO_BODIES.has(pName) ? false : speed < 0;

    return {
      name: pName,
      longitude: lon,
      speed: Math.round(speed * 10000) / 10000, // 4 decimal places
      sign,
      signDegree: degree,
      house,
      isRetrograde,
    };
  });

  // 6. Aspects (calculated later for Transits mode, but computed here for single charts)
  const aspects = calculateAspects(planets, aspectSettings.orb, aspectSettings.activeAspects);

  return {
    planets,
    aspects,
    houses: houses.cusps.map((cusp, idx) => ({
        house: idx + 1,
        longitude: cusp,
        ...getZodiacSign(cusp)
    })),
    ascendant: houses.cusps[0],
    midheaven: houses.cusps[9],
    timestamp: date.getTime(),
    location: { latitude: lat, longitude: lng }
  };
};

function getHouseForLongitude(lon: number, cusps: number[]): number {
    for (let i = 0; i < 12; i++) {
        const start = cusps[i];
        const end = cusps[(i + 1) % 12];
        if (start < end) {
            if (lon >= start && lon < end) return i + 1;
        } else {
            if (lon >= start || lon < end) return i + 1;
        }
    }
    return 1;
}

function calculatePlacidusHouses(jd: number, lat: number, lng: number, obl: number): { cusps: number[], as: number, mc: number } {
    const T = (jd - 2451545.0) / 36525.0;
    const GMST0 = 280.46061837 + 360.98564736629 * (jd - 2451545.0) + 0.000387933 * T * T;
    const gmst = norm360(GMST0);
    const ramc = norm360(gmst + lng);
    
    const eps = obl * RADS;
    const phi = lat * RADS;
    
    // MC & Asc
    let MC = Math.atan2(Math.sin(ramc * RADS), Math.cos(ramc * RADS) * Math.cos(eps)) * DEGS;
    if (MC < 0) MC += 360;
    const as = Math.atan2(Math.cos(ramc * RADS), -Math.sin(ramc * RADS) * Math.cos(eps) - Math.tan(phi) * Math.sin(eps)) * DEGS;
    let AS = norm360(as);

    const cusps = new Array(12).fill(0);
    cusps[9] = MC;
    cusps[0] = AS;
    cusps[3] = norm360(MC + 180);
    cusps[6] = norm360(AS + 180);

    // Simplified Porphyry Fallback for robustness
    let q1 = (AS - MC + 360) % 360;
    cusps[10] = norm360(MC + q1 / 3);
    cusps[11] = norm360(MC + 2 * q1 / 3);
    let q2 = (cusps[3] - AS + 360) % 360;
    cusps[1] = norm360(AS + q2 / 3);
    cusps[2] = norm360(AS + 2 * q2 / 3);
    cusps[4] = norm360(cusps[10] + 180);
    cusps[5] = norm360(cusps[11] + 180);
    cusps[7] = norm360(cusps[1] + 180);
    cusps[8] = norm360(cusps[2] + 180);

    return { cusps, as: AS, mc: MC };
}
