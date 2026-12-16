'use client';

import React, { useMemo, useState, useEffect } from 'react';
import { Language } from '@/lib/i18n';
import { Maximize2, X, MapPin, Navigation, Sparkles } from 'lucide-react';

export interface FloorplanTableItem {
  id: string;
  table_number: number;
  name: string;
  stage_position: string;
  hierarchy_tag?: string;
  capacity?: number;
}

interface VenueSpot {
  spotNumber: number;
  label: string;
  col: 1 | 2 | 3 | 4;
  isVip: boolean;
  xPercent: number;
  yPercent: number;
}

// Exact 3-3-4-4 staggered Grand Harbor 14-table layout matching VenueFloorplanBuilder.tsx
export const GRAND_HARBOR_SPOTS: VenueSpot[] = [
  // Col 1 (3) — Closest to Sweetheart & 20x20 Dance Floor
  { spotNumber: 1, label: '1', col: 1, isVip: true, xPercent: 60.5, yPercent: 31.5 },
  { spotNumber: 2, label: '2', col: 1, isVip: true, xPercent: 60.5, yPercent: 52.5 },
  { spotNumber: 3, label: '3', col: 1, isVip: false, xPercent: 60.5, yPercent: 73.5 },

  // Col 2 (3) — Staggered behind Col 1, above Mobile Bar
  { spotNumber: 4, label: '4', col: 2, isVip: true, xPercent: 46.5, yPercent: 22.5 },
  { spotNumber: 5, label: '5', col: 2, isVip: false, xPercent: 46.5, yPercent: 43.5 },
  { spotNumber: 6, label: '6', col: 2, isVip: false, xPercent: 46.5, yPercent: 64.5 },

  // Col 3 (4) — Clears North WC between TV 1 & TV 2
  { spotNumber: 7, label: '7', col: 3, isVip: false, xPercent: 32.0, yPercent: 18.0 },
  { spotNumber: 8, label: '8', col: 3, isVip: false, xPercent: 32.0, yPercent: 37.0 },
  { spotNumber: 9, label: '9', col: 3, isVip: false, xPercent: 32.0, yPercent: 56.0 },
  { spotNumber: 10, label: '10', col: 3, isVip: false, xPercent: 32.0, yPercent: 75.0 },

  // Col 4 (4) — Along 5 Live Fish Tanks, clears Kitchen Exits 1 & 2
  { spotNumber: 11, label: '11', col: 4, isVip: false, xPercent: 17.5, yPercent: 24.0 },
  { spotNumber: 12, label: '12', col: 4, isVip: false, xPercent: 17.5, yPercent: 43.0 },
  { spotNumber: 13, label: '13', col: 4, isVip: false, xPercent: 17.5, yPercent: 62.0 },
  { spotNumber: 14, label: '14', col: 4, isVip: false, xPercent: 17.5, yPercent: 81.0 }
];

function derivePlacementMap(tables: FloorplanTableItem[]): Record<number, FloorplanTableItem> {
  const map: Record<number, FloorplanTableItem> = {};
  const usedIds = new Set<string>();

  // 1. Honor explicit stage_position === 'spot-N'
  for (const t of tables) {
    const match = typeof t.stage_position === 'string' ? t.stage_position.match(/^spot-(\d+)$/) : null;
    if (match) {
      const num = parseInt(match[1], 10);
      if (num >= 1 && num <= 14 && !map[num]) {
        map[num] = t;
        usedIds.add(t.id);
      }
    }
  }

  // 2. Fallback to table_number 1..14 if not explicitly unplaced
  for (const t of tables) {
    if (usedIds.has(t.id) || t.stage_position === 'unplaced') continue;
    if (t.table_number >= 1 && t.table_number <= 14 && !map[t.table_number]) {
      map[t.table_number] = t;
      usedIds.add(t.id);
    }
  }

  return map;
}

function shortTableLabel(name: string): string {
  return name
    .replace(/\s*\(Bride VIP\)/i, '')
    .replace(/\s*\(Groom VIP\)/i, '')
    .replace(/^Bàn\s+\d+:\s*/i, '')
    .replace(/^Table\s+\d+:\s*/i, '')
    .trim();
}

function getWalkingCue(col: 1 | 2 | 3 | 4, lang: Language): { entry: 'L' | 'R'; text: string } {
  switch (col) {
    case 1:
      return {
        entry: 'R',
        text:
          lang === 'en'
            ? 'Enter via R-Entry → Right side, next to Dance Floor / Sweetheart'
            : 'Đi cửa phải (R-Entry) → Bên phải, cạnh Sàn Nhảy / Bàn Cô Dâu Chú Rể'
      };
    case 2:
      return {
        entry: 'R',
        text:
          lang === 'en'
            ? 'Enter via R-Entry → Center-right, above Mobile Bar'
            : 'Đi cửa phải (R-Entry) → Giữa-phải, phía trên Quầy Bar'
      };
    case 3:
      return {
        entry: 'L',
        text:
          lang === 'en'
            ? 'Enter via L-Entry → Center-left aisle'
            : 'Đi cửa trái (L-Entry) → Lối đi giữa-trái'
      };
    case 4:
      return {
        entry: 'L',
        text:
          lang === 'en'
            ? 'Enter via L-Entry → Far left along the Fish Tanks'
            : 'Đi cửa trái (L-Entry) → Sát bên trái, dọc Hồ Cá'
      };
  }
}

interface CheckinFloorplanHighlightProps {
  tables: FloorplanTableItem[];
  highlightedTableIds: string[];
  lang: Language;
  partyName?: string;
}

export const CheckinFloorplanHighlight: React.FC<CheckinFloorplanHighlightProps> = ({
  tables,
  highlightedTableIds,
  lang,
  partyName
}) => {
  const [expanded, setExpanded] = useState(false);

  const highlightSet = useMemo(() => new Set(highlightedTableIds), [highlightedTableIds]);
  const spotToTable = useMemo(() => derivePlacementMap(tables), [tables]);

  // Resolve highlighted spots and their walking cues
  const highlightedSpots = useMemo(() => {
    const found: Array<{ spot: VenueSpot; table: FloorplanTableItem }> = [];
    for (const spot of GRAND_HARBOR_SPOTS) {
      const t = spotToTable[spot.spotNumber];
      if (t && highlightSet.has(t.id)) {
        found.push({ spot, table: t });
      }
    }
    return found;
  }, [spotToTable, highlightSet]);

  const cues = useMemo(() => {
    const seenCols = new Set<number>();
    const list: Array<{ tableNumber: number; col: 1 | 2 | 3 | 4; entry: 'L' | 'R'; text: string }> = [];
    for (const item of highlightedSpots) {
      if (!seenCols.has(item.spot.col)) {
        seenCols.add(item.spot.col);
        const cue = getWalkingCue(item.spot.col, lang);
        list.push({
          tableNumber: item.table.table_number,
          col: item.spot.col,
          entry: cue.entry,
          text: cue.text
        });
      }
    }
    return list;
  }, [highlightedSpots, lang]);

  const activeEntries = useMemo(() => {
    const set = new Set<'L' | 'R'>();
    cues.forEach((c) => set.add(c.entry));
    return set;
  }, [cues]);

  // Close fullscreen modal on Escape
  useEffect(() => {
    if (!expanded) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setExpanded(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [expanded]);

  const renderMapCanvas = (isFullscreen: boolean) => (
    <div className="w-full select-none">
      {/* MAIN BALLROOM CANVAS (responsive aspect ratio — zero horizontal scroll) */}
      <div
        className={`relative w-full aspect-[740/530] bg-stone-950 border-2 border-gold-500/40 rounded-xl overflow-hidden shadow-inner ${
          isFullscreen ? 'max-h-[68vh] mx-auto' : ''
        }`}
      >
        {/* Subtle blueprint grid */}
        <div
          className="absolute inset-0 opacity-15 pointer-events-none"
          style={{
            backgroundImage:
              'linear-gradient(to right, rgba(212,175,55,0.22) 1px, transparent 1px), linear-gradient(to bottom, rgba(212,175,55,0.22) 1px, transparent 1px)',
            backgroundSize: '8% 10%'
          }}
        />

        {/* Top Wall: DOOR D */}
        <div
          className={`absolute top-0.5 left-[64%] px-1.5 py-0.5 rounded-b bg-rose-950/90 border border-rose-500/50 text-rose-200 font-bold leading-none z-10 ${
            isFullscreen ? 'text-[10px]' : 'text-[6px] sm:text-[8px]'
          }`}
        >
          DOOR D
        </div>

        {/* Top-Left: KITCHEN EXIT 1 */}
        <div className="absolute top-[1.5%] left-[1%] w-[10%] h-[11%] bg-amber-950/70 border border-amber-500/40 rounded flex flex-col items-center justify-center text-center px-0.5">
          <span
            className={`font-extrabold text-amber-200 leading-tight ${
              isFullscreen ? 'text-[9px]' : 'text-[5.5px] sm:text-[7px]'
            }`}
          >
            KITCHEN 1
          </span>
        </div>

        {/* North Wall: TV 1, WC, TV 2 */}
        <div
          className={`absolute top-[1.2%] left-[13%] px-1.5 py-0.5 bg-stone-800 border border-stone-600 text-stone-300 font-bold rounded-xs leading-none ${
            isFullscreen ? 'text-[9px]' : 'text-[5.5px] sm:text-[7px]'
          }`}
        >
          TV 1
        </div>
        <div
          className={`absolute top-[1.2%] left-[20%] px-2 py-0.5 bg-sky-950/90 border border-sky-500/50 text-sky-200 font-extrabold rounded-xs leading-none ${
            isFullscreen ? 'text-[10px]' : 'text-[6px] sm:text-[8px]'
          }`}
        >
          WC
        </div>
        <div
          className={`absolute top-[1.2%] left-[38%] px-1.5 py-0.5 bg-stone-800 border border-stone-600 text-stone-300 font-bold rounded-xs leading-none ${
            isFullscreen ? 'text-[9px]' : 'text-[5.5px] sm:text-[7px]'
          }`}
        >
          TV 2
        </div>

        {/* CAKE */}
        <div
          className={`absolute top-[4.5%] left-[45.5%] px-1.5 py-0.5 bg-amber-900/80 border border-amber-400/60 text-amber-100 font-extrabold rounded-xs leading-none ${
            isFullscreen ? 'text-[9px]' : 'text-[5.5px] sm:text-[7px]'
          }`}
        >
          CAKE
        </div>

        {/* SWEETHEART TABLE (Door C) */}
        <div className="absolute top-[1.5%] left-[53%] w-[16%] flex flex-col items-center">
          <div className="w-full py-1 px-1 bg-crimson-900/95 border border-gold-400/80 text-gold-200 text-center rounded shadow-xs">
            <div
              className={`font-extrabold tracking-wide leading-tight ${
                isFullscreen ? 'text-[10px]' : 'text-[6px] sm:text-[8px]'
              }`}
            >
              SWEETHEART
            </div>
            <div
              className={`text-gold-300/80 leading-none ${
                isFullscreen ? 'text-[8px]' : 'text-[4.5px] sm:text-[6px]'
              }`}
            >
              Door C
            </div>
          </div>
        </div>

        {/* West Wall: 5 LIVE FISH TANKS */}
        <div className="absolute left-[1%] top-[20%] h-[50%] w-[5.2%] bg-sky-950/75 border border-sky-500/50 rounded flex items-center justify-center overflow-hidden">
          <span
            className={`font-extrabold text-sky-200 tracking-wider whitespace-nowrap -rotate-90 ${
              isFullscreen ? 'text-[9px]' : 'text-[5.5px] sm:text-[7.5px]'
            }`}
          >
            5 LIVE FISH TANKS
          </span>
        </div>

        {/* Bottom-Left: KITCHEN EXIT 2 */}
        <div className="absolute bottom-[1.5%] left-[1%] w-[10%] h-[12%] bg-amber-950/70 border border-amber-500/40 rounded flex flex-col items-center justify-center text-center px-0.5">
          <span
            className={`font-extrabold text-amber-200 leading-tight ${
              isFullscreen ? 'text-[9px]' : 'text-[5.5px] sm:text-[7px]'
            }`}
          >
            KITCHEN 2
          </span>
        </div>

        {/* East Side: DJ ALLEN */}
        <div className="absolute top-[9%] right-[11.5%] w-[11%] py-1 bg-indigo-950/85 border border-indigo-400/50 rounded text-center">
          <div
            className={`font-extrabold text-indigo-200 leading-tight ${
              isFullscreen ? 'text-[10px]' : 'text-[6px] sm:text-[8px]'
            }`}
          >
            DJ ALLEN
          </div>
        </div>

        {/* East Side: 20' x 20' WHITE DANCE FLOOR + 16' LED SCREEN */}
        <div className="absolute top-[25%] right-[12%] w-[19.5%] h-[39%] bg-stone-100/95 border-2 border-dashed border-gold-500 rounded-md flex flex-col items-center justify-center text-center p-1 shadow-inner">
          <span
            className={`font-extrabold text-stone-800 leading-tight ${
              isFullscreen ? 'text-[11px]' : 'text-[6px] sm:text-[8.5px]'
            }`}
          >
            20&apos;×20&apos; WHITE
          </span>
          <span
            className={`font-black text-crimson-800 leading-tight ${
              isFullscreen ? 'text-[11px]' : 'text-[6px] sm:text-[8.5px]'
            }`}
          >
            DANCE FLOOR
          </span>
          {/* 16' LED SCREEN strip */}
          <div className="absolute -right-1.5 top-1.5 bottom-1.5 w-2 bg-stone-900 border border-gold-400 rounded-xs flex items-center justify-center">
            <span
              className={`font-bold text-gold-300 whitespace-nowrap -rotate-90 ${
                isFullscreen ? 'text-[7px]' : 'text-[4.5px] sm:text-[5.5px]'
              }`}
            >
              LED
            </span>
          </div>
        </div>

        {/* Far East Wall: DINING HALL E */}
        <div className="absolute top-[3%] bottom-[10%] right-[1%] w-[8%] bg-emerald-950/60 border border-emerald-600/40 rounded flex items-center justify-center overflow-hidden">
          <span
            className={`font-extrabold text-emerald-300/80 whitespace-nowrap rotate-90 ${
              isFullscreen ? 'text-[9px]' : 'text-[5.5px] sm:text-[7px]'
            }`}
          >
            DINING HALL E
          </span>
        </div>

        {/* South Inside: MOBILE BAR */}
        <div className="absolute bottom-[1.5%] left-[36%] w-[15.5%] flex flex-col items-center">
          <div className="w-full py-1 bg-teal-950/90 border border-teal-400/60 rounded text-center px-1">
            <div
              className={`font-extrabold text-teal-200 leading-tight ${
                isFullscreen ? 'text-[10px]' : 'text-[6px] sm:text-[8px]'
              }`}
            >
              MOBILE BAR
            </div>
          </div>
        </div>

        {/* 14 GRAND HARBOR ROUND TABLES */}
        {GRAND_HARBOR_SPOTS.map((spot) => {
          const table = spotToTable[spot.spotNumber];
          const isHighlighted = Boolean(table && highlightSet.has(table.id));
          const displayNum = table ? table.table_number : spot.spotNumber;

          return (
            <div
              key={spot.spotNumber}
              style={{
                left: `${spot.xPercent}%`,
                top: `${spot.yPercent}%`,
                transform: 'translate(-50%, -50%)'
              }}
              className={`absolute w-[11.2%] aspect-square flex items-center justify-center transition-all duration-300 ${
                isHighlighted ? 'z-30' : 'z-10'
              }`}
            >
              {/* Pulsing Crimson + Gold Radar Halo for Highlighted Table */}
              {isHighlighted && (
                <>
                  <span className="absolute -inset-2 rounded-full bg-gold-400/35 animate-ping" />
                  <span className="absolute -inset-1 rounded-full bg-gradient-to-tr from-crimson-600/60 to-gold-400/60 blur-[3px] animate-pulse" />
                </>
              )}

              {/* Floating "HERE" Pin Beacon */}
              {isHighlighted && (
                <div
                  className={`absolute -top-5 sm:-top-6 left-1/2 -translate-x-1/2 flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-gold-400 text-stone-950 font-black shadow-lg border border-white whitespace-nowrap animate-bounce z-40 ${
                    isFullscreen ? 'text-[10px] px-2 -top-7' : 'text-[7px] sm:text-[8.5px]'
                  }`}
                >
                  <MapPin className={isFullscreen ? 'w-3 h-3' : 'w-2.5 h-2.5'} />
                  <span>{lang === 'en' ? 'HERE' : 'ĐÂY'}</span>
                </div>
              )}

              {/* Table Circle */}
              <div
                className={`relative w-full h-full rounded-full flex flex-col items-center justify-center text-center p-0.5 transition-all ${
                  isHighlighted
                    ? 'bg-gradient-to-br from-crimson-700 via-crimson-800 to-crimson-950 border-[2.5px] sm:border-[3px] border-gold-300 ring-2 sm:ring-4 ring-gold-400/70 text-white shadow-[0_0_24px_rgba(251,191,36,0.75)] scale-110'
                    : 'bg-stone-800/70 border border-stone-600/60 text-stone-400 opacity-50'
                }`}
              >
                <span
                  className={`font-black leading-none ${
                    isHighlighted
                      ? isFullscreen
                        ? 'text-xs sm:text-sm text-gold-200'
                        : 'text-[8px] sm:text-[10px] text-gold-200'
                      : isFullscreen
                      ? 'text-[10px] sm:text-xs text-stone-300'
                      : 'text-[7px] sm:text-[9px] text-stone-300'
                  }`}
                >
                  {isHighlighted ? `Bàn ${displayNum}` : `#${displayNum}`}
                </span>

                {isHighlighted && table && (
                  <span
                    className={`font-bold leading-tight text-white/95 line-clamp-1 px-0.5 mt-0.5 ${
                      isFullscreen ? 'text-[9px] sm:text-[10px]' : 'text-[5.5px] sm:text-[7px]'
                    }`}
                  >
                    {shortTableLabel(table.name)}
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* SOUTH FOYER STRIP — "YOU ARE HERE" + L-ENTRY / R-ENTRY */}
      <div className="mt-1.5 grid grid-cols-12 gap-1.5 items-stretch text-center">
        <div className="col-span-2 rounded-lg bg-stone-900/80 border border-stone-800 flex items-center justify-center px-1 py-1">
          <span
            className={`font-bold text-stone-500 leading-tight ${
              isFullscreen ? 'text-[9px]' : 'text-[6px] sm:text-[7px]'
            }`}
          >
            RM A
          </span>
        </div>

        <div className="col-span-8 rounded-lg bg-gradient-to-r from-emerald-950/90 via-stone-900 to-emerald-950/90 border border-emerald-500/60 px-2 py-1.5 flex flex-col items-center justify-center shadow-sm">
          <div className="w-full flex items-center justify-around mb-0.5">
            <span
              className={`px-1.5 py-0.5 rounded font-black tracking-wide transition-all ${
                isFullscreen ? 'text-[11px]' : 'text-[7.5px] sm:text-[9px]'
              } ${
                activeEntries.has('L')
                  ? 'bg-gold-400 text-stone-950 shadow-[0_0_10px_rgba(251,191,36,0.7)] animate-pulse'
                  : 'text-stone-400'
              }`}
            >
              ↑ L-ENTRY
            </span>

            <span
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/70 text-emerald-300 font-extrabold uppercase tracking-wider ${
                isFullscreen ? 'text-[10px]' : 'text-[7px] sm:text-[8.5px]'
              }`}
            >
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-ping" />
              <span>{lang === 'en' ? 'YOU ARE HERE • FOYER' : 'BẠN ĐANG Ở ĐÂY • SẢNH'}</span>
            </span>

            <span
              className={`px-1.5 py-0.5 rounded font-black tracking-wide transition-all ${
                isFullscreen ? 'text-[11px]' : 'text-[7.5px] sm:text-[9px]'
              } ${
                activeEntries.has('R')
                  ? 'bg-gold-400 text-stone-950 shadow-[0_0_10px_rgba(251,191,36,0.7)] animate-pulse'
                  : 'text-stone-400'
              }`}
            >
              ↑ R-ENTRY
            </span>
          </div>
        </div>

        <div className="col-span-2 rounded-lg bg-stone-900/80 border border-stone-800 flex items-center justify-center px-1 py-1">
          <span
            className={`font-bold text-stone-500 leading-tight ${
              isFullscreen ? 'text-[9px]' : 'text-[6px] sm:text-[7px]'
            }`}
          >
            RM B
          </span>
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Inline Compact Floorplan Card */}
      <div className="bg-stone-950/90 border border-gold-500/40 rounded-2xl p-3 shadow-lg">
        {/* Header Row + Expand Button */}
        <div className="flex items-center justify-between gap-2 mb-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <Sparkles className="w-3.5 h-3.5 text-gold-400 flex-shrink-0" />
            <span className="text-[11px] font-bold uppercase tracking-wider text-gold-300 truncate">
              {lang === 'en' ? 'Grand Harbor Floorplan' : 'Sơ Đồ Bàn Grand Harbor'}
            </span>
          </div>

          <button
            type="button"
            onClick={() => setExpanded(true)}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-stone-800 hover:bg-gold-500/20 border border-gold-500/40 text-gold-300 text-[11px] font-bold transition-colors cursor-pointer flex-shrink-0"
          >
            <Maximize2 className="w-3 h-3" />
            <span>{lang === 'en' ? 'Expand Map' : 'Phóng To'}</span>
          </button>
        </div>

        {/* Smart 1-Line Walking Direction Cue */}
        {cues.length > 0 && (
          <div className="mb-2.5 space-y-1">
            {cues.map((cue, idx) => (
              <div
                key={idx}
                className="flex items-center gap-2 px-2.5 py-1.5 rounded-xl bg-crimson-950/80 border border-gold-400/50 text-gold-100 text-xs font-semibold"
              >
                <Navigation className="w-3.5 h-3.5 text-gold-400 flex-shrink-0" />
                <span className="leading-snug">
                  {cues.length > 1 && (
                    <strong className="text-gold-300 mr-1">Bàn {cue.tableNumber}:</strong>
                  )}
                  {cue.text}
                </span>
              </div>
            ))}
          </div>
        )}

        {/* Clickable Map Canvas (tap anywhere to expand) */}
        <div
          onClick={() => setExpanded(true)}
          className="cursor-pointer group relative"
          title={lang === 'en' ? 'Tap to expand fullscreen map' : 'Nhấn để phóng to sơ đồ'}
        >
          {renderMapCanvas(false)}
        </div>
      </div>

      {/* Fullscreen Guest-Facing Modal */}
      {expanded && (
        <div
          className="fixed inset-0 z-50 bg-black/92 backdrop-blur-md flex flex-col justify-between p-3 sm:p-6 animate-fade-in"
          onClick={() => setExpanded(false)}
        >
          <div
            className="max-w-4xl w-full mx-auto flex flex-col h-full justify-center gap-3"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="flex items-center justify-between gap-3 bg-stone-900/90 border border-gold-500/40 rounded-2xl px-4 py-3">
              <div className="min-w-0">
                <div className="text-[10px] uppercase tracking-wider font-bold text-gold-400">
                  {lang === 'en' ? 'Grand Harbor Ballroom • Table Locator' : 'Sảnh Tiệc Grand Harbor • Vị Trí Bàn'}
                </div>
                <div className="flex flex-wrap items-center gap-2 mt-0.5">
                  {partyName && (
                    <h3 className="text-base sm:text-xl font-serif font-bold text-white truncate">
                      {partyName}
                    </h3>
                  )}
                  {highlightedSpots.map(({ table }) => (
                    <span
                      key={table.id}
                      className="px-2.5 py-0.5 rounded-full bg-crimson-800 border border-gold-400 text-gold-200 text-xs sm:text-sm font-black"
                    >
                      Bàn {table.table_number} • {shortTableLabel(table.name)}
                    </span>
                  ))}
                </div>
              </div>

              <button
                type="button"
                onClick={() => setExpanded(false)}
                className="p-2 rounded-xl bg-stone-800 hover:bg-stone-700 text-stone-200 border border-stone-700 cursor-pointer flex-shrink-0"
                aria-label="Close fullscreen map"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Walking Cue Banner */}
            {cues.length > 0 && (
              <div className="space-y-1">
                {cues.map((cue, idx) => (
                  <div
                    key={idx}
                    className="flex items-center gap-2 px-4 py-2 rounded-xl bg-crimson-950/90 border border-gold-400/60 text-gold-100 text-xs sm:text-sm font-bold"
                  >
                    <Navigation className="w-4 h-4 text-gold-400 flex-shrink-0" />
                    <span>
                      {cues.length > 1 && (
                        <strong className="text-gold-300 mr-1">Bàn {cue.tableNumber}:</strong>
                      )}
                      {cue.text}
                    </span>
                  </div>
                ))}
              </div>
            )}

            {/* Large Crystal-Clear Map */}
            <div className="bg-stone-900/80 border border-gold-500/30 rounded-2xl p-2.5 sm:p-4">
              {renderMapCanvas(true)}
            </div>

            <button
              type="button"
              onClick={() => setExpanded(false)}
              className="w-full py-3 rounded-xl bg-gold-500 hover:bg-gold-400 text-stone-950 font-extrabold text-sm shadow-lg cursor-pointer"
            >
              {lang === 'en' ? 'Close Map & Return to Check-In' : 'Đóng Sơ Đồ & Quay Lại Check-In'}
            </button>
          </div>
        </div>
      )}
    </>
  );
};
