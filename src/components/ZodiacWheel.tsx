
import React, { useEffect, useRef, useMemo, useState } from 'react';
import * as d3 from 'd3';
import { AstrologyData, PlanetPosition, ZodiacSign, PlanetName, AspectType } from '../types';

interface ZodiacWheelProps {
  data: AstrologyData;
  secondaryData?: AstrologyData | null; // Added for bi-wheel
  width?: number;
  height?: number;
  labels?: { primary: string; secondary: string };
}

interface TooltipData {
  planet: PlanetPosition;
  isSecondary: boolean;
  x: number;
  y: number;
}

const ZODIAC_SYMBOLS: Record<ZodiacSign, string> = {
  [ZodiacSign.Aries]: '♈', [ZodiacSign.Taurus]: '♉', [ZodiacSign.Gemini]: '♊',
  [ZodiacSign.Cancer]: '♋', [ZodiacSign.Leo]: '♌', [ZodiacSign.Virgo]: '♍',
  [ZodiacSign.Libra]: '♎', [ZodiacSign.Scorpio]: '♏', [ZodiacSign.Sagittarius]: '♐',
  [ZodiacSign.Capricorn]: '♑', [ZodiacSign.Aquarius]: '♒', [ZodiacSign.Pisces]: '♓'
};

const SIGN_ELEMENTS: Record<ZodiacSign, 'fire' | 'earth' | 'air' | 'water'> = {
  [ZodiacSign.Aries]: 'fire', [ZodiacSign.Leo]: 'fire', [ZodiacSign.Sagittarius]: 'fire',
  [ZodiacSign.Taurus]: 'earth', [ZodiacSign.Virgo]: 'earth', [ZodiacSign.Capricorn]: 'earth',
  [ZodiacSign.Gemini]: 'air', [ZodiacSign.Libra]: 'air', [ZodiacSign.Aquarius]: 'air',
  [ZodiacSign.Cancer]: 'water', [ZodiacSign.Scorpio]: 'water', [ZodiacSign.Pisces]: 'water',
};

const ELEMENT_COLORS = {
  fire: '#f87171', // Red-400 
  earth: '#34d399', // Emerald-400 
  air: '#fbbf24',   // Amber-400 
  water: '#60a5fa'  // Blue-400 
};

const ASPECT_COLORS: Record<AspectType, string> = {
  [AspectType.Conjunction]: '#facc15', // Yellow
  [AspectType.Opposition]: '#ef4444', // Red
  [AspectType.Square]: '#ef4444',     // Red
  [AspectType.Trine]: '#3b82f6',      // Blue
  [AspectType.Sextile]: '#10b981'     // Emerald
};

const PLANET_SYMBOLS: Record<PlanetName, string> = {
  [PlanetName.Sun]: '☉', [PlanetName.Moon]: '☽', [PlanetName.Mercury]: '☿',
  [PlanetName.Venus]: '♀', [PlanetName.Mars]: '♂', [PlanetName.Jupiter]: '♃',
  [PlanetName.Saturn]: '♄', [PlanetName.Uranus]: '♅', [PlanetName.Neptune]: '♆',
  [PlanetName.Pluto]: '♇', [PlanetName.MeanNode]: '☊', [PlanetName.TrueNode]: '☊',
  [PlanetName.Lilith]: '⚸', [PlanetName.Chiron]: '⚷'
};

const PLANET_COLORS: Record<PlanetName, string> = {
  [PlanetName.Sun]: '#f59e0b',    // Amber-500
  [PlanetName.Moon]: '#f1f5f9',   // Slate-100
  [PlanetName.Mercury]: '#cbd5e1',// Slate-300
  [PlanetName.Venus]: '#f472b6',  // Pink-400
  [PlanetName.Mars]: '#ef4444',   // Red-500
  [PlanetName.Jupiter]: '#d97706',// Amber-600
  [PlanetName.Saturn]: '#eab308', // Yellow-500
  [PlanetName.Uranus]: '#22d3ee', // Cyan-400
  [PlanetName.Neptune]: '#60a5fa',// Blue-400
  [PlanetName.Pluto]: '#a855f7',  // Purple-500
  [PlanetName.MeanNode]: '#94a3b8', // Slate-400
  [PlanetName.TrueNode]: '#64748b', // Slate-500
  [PlanetName.Lilith]: '#1e1b4b',   // Dark Indigo/Black
  [PlanetName.Chiron]: '#2dd4bf'    // Teal-400
};

// Helper to resolve collisions angularly within a sign
// Returns a map of planetName -> visualDegree (0-30)
const resolvePlanetPositions = (planets: PlanetPosition[]): Map<PlanetName, number> => {
    const sorted = [...planets].sort((a, b) => a.signDegree - b.signDegree);
    const result = new Map<PlanetName, number>();
    
    if (sorted.length === 0) return result;

    const MIN_DIST = 5.5; // Minimum degrees between planet centers
    const MARGIN = 4.5;   // Padding from sign boundaries
    const MAX_DEG = 30 - MARGIN;

    // Initial pass: place respecting min distance from previous
    let currentPos = Math.max(sorted[0].signDegree, MARGIN);
    const positions: number[] = [];

    // Forward pass
    for (let i = 0; i < sorted.length; i++) {
        if (i > 0) {
            const minPos = positions[i-1] + MIN_DIST;
            if (sorted[i].signDegree < minPos) {
                currentPos = minPos;
            } else {
                currentPos = sorted[i].signDegree;
            }
        }
        if (currentPos < MARGIN) currentPos = MARGIN;
        positions.push(currentPos);
    }

    // Check boundary overflow (if last planet is > MAX_DEG)
    if (positions[positions.length - 1] > MAX_DEG) {
        let shift = positions[positions.length - 1] - MAX_DEG;
        for (let i = positions.length - 1; i >= 0; i--) {
            positions[i] -= shift;
        }
        
        // If shifting back pushes first item below MARGIN, compress or center
        if (positions[0] < MARGIN) {
            const totalSpace = MAX_DEG - MARGIN;
            const requiredSpace = (positions.length - 1) * MIN_DIST;
            
            if (requiredSpace > totalSpace) {
                const step = totalSpace / (positions.length - 1 || 1);
                for(let i=0; i<positions.length; i++) {
                    positions[i] = MARGIN + i * step;
                }
            } else {
                // Center the group
                const start = MARGIN + (totalSpace - requiredSpace) / 2;
                for(let i=0; i<positions.length; i++) {
                    positions[i] = start + i * MIN_DIST;
                }
            }
        }
    }

    sorted.forEach((p, i) => {
        result.set(p.name, positions[i]);
    });

    return result;
};


export const ZodiacWheel: React.FC<ZodiacWheelProps> = ({ data, secondaryData, width = 600, height = 600, labels }) => {
  const svgRef = useRef<SVGSVGElement>(null);
  const [tooltip, setTooltip] = useState<TooltipData | null>(null);

  const rotationOffset = useMemo(() => {
    return data.ascendant; 
  }, [data.ascendant]);

  useEffect(() => {
    if (!svgRef.current) return;
    const svg = d3.select(svgRef.current);
    svg.selectAll("*").remove();

    const isBiWheel = !!secondaryData;

    const margin = 10; // Reduced margin to increase overall wheel size
    const radius = Math.min(width, height) / 2 - margin;
    const center = { x: width / 2, y: height / 2 };

    // Radii Configuration
    
    // We'll stick to a clearer structure for Bi-Wheel:
    // Center -> Aspects -> Inner Planets (Natal) -> Zodiac Ring -> Outer Planets (Transit)
    
    let rOuterPlanetTrack, rZodiacOuter, rZodiacInner, rInnerPlanetTrack, rAspectInner;

    if (isBiWheel) {
        // Bi-Wheel Layout - Adjusted to keep planets inside the rim
        rOuterPlanetTrack = radius * 0.92; // Moved inward (was 0.95)
        
        // Increased Zodiac Band Width (approx 20% of radius)
        rZodiacOuter = radius * 0.84;      // Moved inward
        rZodiacInner = radius * 0.64;      // Moved inward
        
        // Pushing inner planets significantly inward to create a gap from Zodiac
        rInnerPlanetTrack = radius * 0.50; // Moved inward
        // Reducing aspect circle size
        rAspectInner = radius * 0.35;      
    } else {
        // Single Wheel Layout
        rOuterPlanetTrack = 0; // Unused
        
        // Wider Zodiac Band for readability (approx 18% of radius)
        rZodiacOuter = radius * 0.98;
        rZodiacInner = radius * 0.80; 
        
        rInnerPlanetTrack = radius * 0.65; // Primary planets
        rAspectInner = radius * 0.50;
    }
    
    const rOuterRim = radius;
    const rInnerDecoration = radius * 0.15; 

    const defs = svg.append("defs");

    // Glow Filter
    const filter = defs.append("filter")
      .attr("id", "glow")
      .attr("x", "-50%")
      .attr("y", "-50%")
      .attr("width", "200%")
      .attr("height", "200%");
    filter.append("feGaussianBlur").attr("stdDeviation", "2.5").attr("result", "coloredBlur");
    const feMerge = filter.append("feMerge");
    feMerge.append("feMergeNode").attr("in", "coloredBlur");
    feMerge.append("feMergeNode").attr("in", "SourceGraphic");

    const goldGradient = defs.append("linearGradient")
      .attr("id", "goldGradient")
      .attr("x1", "0%").attr("y1", "0%").attr("x2", "100%").attr("y2", "100%");
    goldGradient.append("stop").attr("offset", "0%").attr("stop-color", "#bf953f");
    goldGradient.append("stop").attr("offset", "100%").attr("stop-color", "#b38728");

    const spaceGradient = defs.append("radialGradient")
      .attr("id", "spaceGradient")
      .attr("cx", "50%").attr("cy", "50%").attr("r", "50%");
    spaceGradient.append("stop").attr("offset", "0%").attr("stop-color", "#0f172a");
    spaceGradient.append("stop").attr("offset", "100%").attr("stop-color", "#02040a");

    const g = svg.append("g")
      .attr("transform", `translate(${center.x},${center.y})`);

    const getAngle = (lon: number) => {
      let a = 180 - (lon - rotationOffset);
      return a * (Math.PI / 180);
    };

    // 1. Outer Rim
    g.append("circle")
      .attr("r", rOuterRim)
      .attr("fill", "none")
      .attr("stroke", "url(#goldGradient)")
      .attr("stroke-width", 1)
      .attr("stroke-opacity", 0.5);

    // 2. Zodiac Background
    const zodiacBgArc = d3.arc()
      .innerRadius(rZodiacInner)
      .outerRadius(rZodiacOuter)
      .startAngle(0)
      .endAngle(2 * Math.PI);

    g.append("path")
       .attr("d", zodiacBgArc as any)
       .attr("fill", "#1e293b")
       .attr("opacity", 0.3);
    
    // 3. Aspects (The "Inner Circle")
    g.append("circle")
       .attr("r", rAspectInner)
       .attr("fill", "none")
       .attr("stroke", "#475569") 
       .attr("stroke-width", 1.5)
       .attr("opacity", 0.7);
    
    const aspectGroup = g.append("g").attr("class", "aspects");
    
    const aspectsToDraw = isBiWheel ? secondaryData?.aspects : data.aspects;
    const planetsInner = new Map<string, number>();
    data.planets.forEach(p => planetsInner.set(p.name, p.longitude));

    const planetsOuter = new Map<string, number>();
    if (secondaryData) {
        secondaryData.planets.forEach(p => planetsOuter.set(p.name, p.longitude));
    }

    aspectsToDraw?.forEach(aspect => {
      let lon1, lon2;
      
      if (isBiWheel) {
         lon1 = planetsInner.get(aspect.planet1); // Natal
         lon2 = planetsOuter.get(aspect.planet2); // Transit
      } else {
         lon1 = planetsInner.get(aspect.planet1);
         lon2 = planetsInner.get(aspect.planet2);
      }

      if (lon1 !== undefined && lon2 !== undefined) {
        const a1 = getAngle(lon1);
        const a2 = getAngle(lon2);

        const x1 = rAspectInner * Math.cos(a1);
        const y1 = rAspectInner * Math.sin(a1);
        const x2 = rAspectInner * Math.cos(a2);
        const y2 = rAspectInner * Math.sin(a2);

        aspectGroup.append("line")
          .attr("x1", x1)
          .attr("y1", y1)
          .attr("x2", x2)
          .attr("y2", y2)
          .attr("stroke", ASPECT_COLORS[aspect.type])
          .attr("stroke-width", aspect.type === AspectType.Conjunction ? 1.5 : 0.8) 
          .attr("stroke-opacity", aspect.type === AspectType.Conjunction ? 0.8 : 0.4); 
      }
    });

    // 4. Zodiac Separators & Text
    const zodiacGroup = g.append("g").attr("class", "zodiac-ring");
    const signs = Object.values(ZodiacSign);
    
    signs.forEach((sign, i) => {
      const startLon = i * 30;
      const endLon = (i + 1) * 30;
      
      const a1 = getAngle(startLon);
      const a2 = getAngle(endLon);
      
      const arcPath = d3.arc()
        .innerRadius(rZodiacInner)
        .outerRadius(rZodiacOuter)
        .startAngle(a2 + Math.PI/2) 
        .endAngle(a1 + Math.PI/2);

      zodiacGroup.append("path")
        .attr("d", arcPath as any)
        .attr("fill", i % 2 === 0 ? "rgba(99, 102, 241, 0.05)" : "transparent")
        .attr("stroke", "rgba(255,255,255,0.1)")
        .attr("stroke-width", 0.5);

      const midLon = startLon + 15;
      const midAngle = getAngle(midLon);
      const rText = (rZodiacInner + rZodiacOuter) / 2;
      const tx = rText * Math.cos(midAngle);
      const ty = rText * Math.sin(midAngle);

      zodiacGroup.append("text")
        .attr("x", tx)
        .attr("y", ty)
        .attr("dominant-baseline", "central")
        .attr("text-anchor", "middle")
        .attr("class", "text-3xl")
        .style("fill", ELEMENT_COLORS[SIGN_ELEMENTS[sign]])
        .style("pointer-events", "none") 
        .style("font-family", "'Segoe UI Symbol', 'Apple Color Emoji', 'Noto Color Emoji', sans-serif")
        .text(ZODIAC_SYMBOLS[sign]);
      
      // Ticks
      [0, 10, 20].forEach(degOffset => {
          const tickLon = startLon + degOffset;
          const tickAngle = getAngle(tickLon);
          const r1 = rZodiacInner;
          const r2 = rZodiacInner + (degOffset === 0 ? 8 : 4);
          g.append("line")
            .attr("x1", r1 * Math.cos(tickAngle))
            .attr("y1", r1 * Math.sin(tickAngle))
            .attr("x2", r2 * Math.cos(tickAngle))
            .attr("y2", r2 * Math.sin(tickAngle))
            .attr("stroke", "#475569")
            .attr("stroke-width", 0.5);
      });
    });

    // 5. Houses
    // Always use primary data houses
    const houseGroup = g.append("g").attr("class", "houses");
    data.houses.forEach((house) => {
      const angle = getAngle(house.longitude);
      // Houses extend from center hub to zodiac inner
      houseGroup.append("line")
        .attr("x1", rInnerDecoration * Math.cos(angle))
        .attr("y1", rInnerDecoration * Math.sin(angle))
        .attr("x2", rZodiacInner * Math.cos(angle))
        .attr("y2", rZodiacInner * Math.sin(angle))
        .attr("stroke", house.house % 3 === 1 ? "rgba(99, 102, 241, 0.4)" : "rgba(148, 163, 184, 0.1)")
        .attr("stroke-width", 1);
      
      const nextCusp = data.houses[house.house % 12].longitude;
      let diff = nextCusp - house.longitude;
      if (diff < 0) diff += 360;
      const midHouseLon = house.longitude + diff / 2;
      const numAngle = getAngle(midHouseLon);
      const rNum = rZodiacInner - 12;
      
      houseGroup.append("text")
        .attr("x", rNum * Math.cos(numAngle))
        .attr("y", rNum * Math.sin(numAngle))
        .attr("text-anchor", "middle")
        .attr("dominant-baseline", "central")
        .attr("class", "font-sans text-[9px] fill-slate-500")
        .text(house.house);
    });

    // Function to draw a set of planets
    const drawPlanets = (planets: PlanetPosition[], trackRadius: number, isSecondary: boolean) => {
        const planetGroup = g.append("g").attr("class", isSecondary ? "planets-outer" : "planets-inner");

        const planetsBySign: Record<string, PlanetPosition[]> = {};
        planets.forEach(p => {
            if (!planetsBySign[p.sign]) planetsBySign[p.sign] = [];
            planetsBySign[p.sign].push(p);
        });

        const visualDegrees = new Map<PlanetName, number>();
        Object.values(planetsBySign).forEach(group => {
            const solved = resolvePlanetPositions(group);
            solved.forEach((deg, name) => visualDegrees.set(name, deg));
        });

        planets.forEach(p => {
            const trueAngle = getAngle(p.longitude);
            const signIndex = Object.values(ZodiacSign).indexOf(p.sign);
            const signStartLon = signIndex * 30;
            const visualDegree = visualDegrees.get(p.name) || p.signDegree;
            const visualLon = signStartLon + visualDegree;
            const visualAngle = getAngle(visualLon);

            // Tick on ring boundary
            const rTickBase = isSecondary ? rZodiacOuter : rZodiacInner;
            
            planetGroup.append("circle")
                .attr("cx", rTickBase * Math.cos(trueAngle))
                .attr("cy", rTickBase * Math.sin(trueAngle))
                .attr("r", 2.5)
                .attr("fill", isSecondary ? "#60a5fa" : "#fbbf24") 
                .attr("opacity", 0.9);

            // Leader Line
            const pTick = { x: rTickBase * Math.cos(trueAngle), y: rTickBase * Math.sin(trueAngle) };
            const pSymbol = { x: trackRadius * Math.cos(visualAngle), y: trackRadius * Math.sin(visualAngle) };
            
            planetGroup.append("path")
                .attr("d", `M ${pTick.x} ${pTick.y} L ${pSymbol.x} ${pSymbol.y}`)
                .attr("stroke", isSecondary ? "#60a5fa" : PLANET_COLORS[p.name])
                .attr("stroke-width", 1)
                .attr("stroke-opacity", 0.4)
                .attr("stroke-dasharray", "1,2");
            
            // Glyph Group
            const hitGroup = planetGroup.append("g")
                .style("cursor", "pointer")
                .on("mouseenter", () => setTooltip({ planet: p, isSecondary, x: pSymbol.x + center.x, y: pSymbol.y + center.y }))
                .on("touchstart", (e) => { e.preventDefault(); setTooltip({ planet: p, isSecondary, x: pSymbol.x + center.x, y: pSymbol.y + center.y }); })
                .on("mouseleave", () => setTooltip(null))
                .on("click", (e) => { e.stopPropagation(); setTooltip({ planet: p, isSecondary, x: pSymbol.x + center.x, y: pSymbol.y + center.y }); });

            const isMinor = p.name === PlanetName.Lilith || p.name === PlanetName.Chiron || p.name === PlanetName.TrueNode;
            
            // Glyph Background
            hitGroup.append("circle")
                .attr("cx", pSymbol.x)
                .attr("cy", pSymbol.y)
                .attr("r", isMinor ? 10 : 12)
                .attr("fill", "#02040a")
                .attr("stroke", isSecondary ? "#60a5fa" : (PLANET_COLORS[p.name] || "#fff"))
                .attr("stroke-width", 1.5)
                .attr("class", "transition-colors");

            // Glyph Text
            hitGroup.append("text")
                .attr("x", pSymbol.x)
                .attr("y", pSymbol.y)
                .attr("dy", "0.35em")
                .attr("text-anchor", "middle")
                .attr("class", `${isMinor ? 'text-[10px]' : 'text-sm'} font-bold select-none`)
                .style("fill", isSecondary ? "#93c5fd" : (PLANET_COLORS[p.name] || "#fff"))
                .text(PLANET_SYMBOLS[p.name]);
            
            // Expand hit area
            hitGroup.append("circle")
                .attr("cx", pSymbol.x)
                .attr("cy", pSymbol.y)
                .attr("r", 20)
                .attr("fill", "transparent");
        });
    };

    drawPlanets(data.planets, rInnerPlanetTrack, false);

    if (isBiWheel && secondaryData) {
        drawPlanets(secondaryData.planets, rOuterPlanetTrack, true);
    }

    // 8. Center Hub
    const centerGroup = g.append("g");
    centerGroup.append("circle")
      .attr("r", rInnerDecoration)
      .attr("fill", "url(#spaceGradient)")
      .attr("stroke", "#334155")
      .attr("stroke-width", 1);
    centerGroup.append("text")
      .attr("dy", "0.35em")
      .attr("text-anchor", "middle")
      .attr("class", "font-serif text-slate-500 text-[10px] tracking-[0.1em]")
      .text("EARTH");

  }, [data, secondaryData, width, height, rotationOffset, labels]);

  // Click outside to close tooltip
  useEffect(() => {
    const close = () => setTooltip(null);
    window.addEventListener('click', close);
    return () => window.removeEventListener('click', close);
  }, []);

  return (
    <div className="relative mx-auto" style={{ width, height }} onClick={(e) => e.stopPropagation()}>
      <svg ref={svgRef} width={width} height={height} className="select-none" style={{ filter: 'drop-shadow(0 0 30px rgba(99, 102, 241, 0.15))' }} />
      
      {tooltip && (
        <div 
          className="absolute z-50 pointer-events-none"
          style={{ 
            left: tooltip.x, 
            top: tooltip.y,
            transform: 'translate(-50%, -120%)'
          }}
        >
          <div className="glass-panel px-4 py-3 rounded-xl border border-white/20 shadow-2xl flex flex-col items-center min-w-[120px] animate-in fade-in zoom-in-95 duration-200 backdrop-blur-xl bg-cosmos-900/90">
            {(() => {
                const labelText = tooltip.isSecondary 
                    ? (labels?.secondary !== undefined ? labels.secondary : 'Transit')
                    : (labels?.primary !== undefined ? labels.primary : 'Natal');
                
                if (!labelText) return null;

                return (
                    <div className={`text-xs font-bold uppercase mb-1 tracking-wider ${tooltip.isSecondary ? 'text-blue-400' : 'text-cosmos-gold'}`}>
                        {labelText}
                    </div>
                );
            })()}
            
            <div className={`text-lg font-serif font-bold mb-0.5 leading-none`} style={{ color: PLANET_COLORS[tooltip.planet.name] }}>
              {tooltip.planet.name}
            </div>
            <div className="text-[10px] text-slate-400 uppercase tracking-widest mb-2 font-bold">
              {tooltip.planet.sign}
            </div>
            <div className="flex items-center gap-1.5 text-xs font-mono text-cosmos-gold bg-black/40 px-2 py-1 rounded-md border border-white/5">
              <span>{Math.floor(tooltip.planet.signDegree)}°</span>
              <span className="text-slate-400">{Math.round((tooltip.planet.signDegree % 1) * 60).toString().padStart(2, '0')}'</span>
            </div>
            
            {/* Arrow */}
            <div className="absolute bottom-0 left-1/2 -translate-x-1/2 translate-y-full w-0 h-0 border-l-[6px] border-l-transparent border-r-[6px] border-r-transparent border-t-[6px] border-t-white/20"></div>
          </div>
        </div>
      )}
    </div>
  );
};
