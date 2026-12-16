'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { Language } from '@/lib/i18n';
import { Table } from '@/lib/types';
import { exportSeatingChartPdf } from '@/lib/seatingPdfExporter';
import {
  GripVertical,
  RotateCcw,
  CheckCircle2,
  Loader2,
  Users,
  Sparkles,
  X,
  ArrowLeftRight,
  MapPin,
  Eye,
  Pencil,
  Check,
  FileDown
} from 'lucide-react';

interface Props {
  lang: Language;
  tables: Table[];
  onRefresh: () => void;
}

interface VenueSpot {
  spotNumber: number;
  label: string;
  colLabel: string;
  isVip: boolean;
  xPercent: number;
  yPercent: number;
}

// Exact 3-3-4-4 staggered Grand Harbor 14-table layout matching 8-Grand-Harbor-Final-Floorplan-14Tables-20x20.pdf
const GRAND_HARBOR_SPOTS: VenueSpot[] = [
  // Col 1 (3) — Closest to Sweetheart & 20x20 Dance Floor
  { spotNumber: 1, label: '1 (VIP)', colLabel: 'Col 1', isVip: true, xPercent: 60.5, yPercent: 31.5 },
  { spotNumber: 2, label: '2 (VIP)', colLabel: 'Col 1', isVip: true, xPercent: 60.5, yPercent: 52.5 },
  { spotNumber: 3, label: 'Bàn 3', colLabel: 'Col 1', isVip: false, xPercent: 60.5, yPercent: 73.5 },

  // Col 2 (3) — Staggered behind Col 1, above Mobile Bar
  { spotNumber: 4, label: '4 (VIP)', colLabel: 'Col 2', isVip: true, xPercent: 46.5, yPercent: 22.5 },
  { spotNumber: 5, label: 'Bàn 5', colLabel: 'Col 2', isVip: false, xPercent: 46.5, yPercent: 43.5 },
  { spotNumber: 6, label: 'Bàn 6', colLabel: 'Col 2', isVip: false, xPercent: 46.5, yPercent: 64.5 },

  // Col 3 (4) — Clears North WC between TV 1 & TV 2
  { spotNumber: 7, label: 'Bàn 7', colLabel: 'Col 3', isVip: false, xPercent: 32.0, yPercent: 18.0 },
  { spotNumber: 8, label: 'Bàn 8', colLabel: 'Col 3', isVip: false, xPercent: 32.0, yPercent: 37.0 },
  { spotNumber: 9, label: 'Bàn 9', colLabel: 'Col 3', isVip: false, xPercent: 32.0, yPercent: 56.0 },
  { spotNumber: 10, label: 'Bàn 10', colLabel: 'Col 3', isVip: false, xPercent: 32.0, yPercent: 75.0 },

  // Col 4 (4) — Along 5 Live Fish Tanks, clears Kitchen Exits 1 & 2
  { spotNumber: 11, label: 'Bàn 11', colLabel: 'Col 4', isVip: false, xPercent: 17.5, yPercent: 24.0 },
  { spotNumber: 12, label: 'Bàn 12', colLabel: 'Col 4', isVip: false, xPercent: 17.5, yPercent: 43.0 },
  { spotNumber: 13, label: 'Bàn 13', colLabel: 'Col 4', isVip: false, xPercent: 17.5, yPercent: 62.0 },
  { spotNumber: 14, label: 'Bàn 14', colLabel: 'Col 4', isVip: false, xPercent: 17.5, yPercent: 81.0 }
];

function deriveInitialPlacementMap(tables: Table[]): Record<number, string> {
  const map: Record<number, string> = {};
  const usedTableIds = new Set<string>();

  // 1. Honor explicit stage_position === 'spot-N'
  for (const t of tables) {
    const match = typeof t.stage_position === 'string' ? t.stage_position.match(/^spot-(\d+)$/) : null;
    if (match) {
      const num = parseInt(match[1], 10);
      if (num >= 1 && num <= 14 && !map[num]) {
        map[num] = t.id;
        usedTableIds.add(t.id);
      }
    }
  }

  // 2. For tables not explicitly 'unplaced' and not yet placed, fall back to table_number (1..14)
  for (const t of tables) {
    if (usedTableIds.has(t.id) || t.stage_position === 'unplaced') continue;
    if (t.table_number >= 1 && t.table_number <= 14 && !map[t.table_number]) {
      map[t.table_number] = t.id;
      usedTableIds.add(t.id);
    }
  }

  return map;
}

export const VenueFloorplanBuilder: React.FC<Props> = ({ lang, tables, onRefresh }) => {
  const [spotToTableId, setSpotToTableId] = useState<Record<number, string>>(() =>
    deriveInitialPlacementMap(tables)
  );
  const [draggingTableId, setDraggingTableId] = useState<string | null>(null);
  const [dragOverSpot, setDragOverSpot] = useState<number | null>(null);
  const [dragOverBank, setDragOverBank] = useState(false);
  const [selectedTableId, setSelectedTableId] = useState<string | null>(null);
  const [inspectedTableId, setInspectedTableId] = useState<string | null>(null);
  const [editingTableId, setEditingTableId] = useState<string | null>(null);
  const [editTableNumber, setEditTableNumber] = useState<string>('');
  const [editTableName, setEditTableName] = useState<string>('');
  const [saving, setSaving] = useState(false);
  const [saveStatus, setSaveStatus] = useState<'idle' | 'saved' | 'error'>('idle');

  // Re-sync when upstream tables list changes
  useEffect(() => {
    setSpotToTableId(deriveInitialPlacementMap(tables));
  }, [tables]);

  const tableById = useMemo(() => {
    const m = new Map<string, Table>();
    for (const t of tables) m.set(t.id, t);
    return m;
  }, [tables]);

  const placedTableIds = useMemo(() => new Set(Object.values(spotToTableId)), [spotToTableId]);
  const bankTables = useMemo(
    () => tables.filter((t) => !placedTableIds.has(t.id)),
    [tables, placedTableIds]
  );

  const placedCount = Object.keys(spotToTableId).length;
  const inspectedTable = inspectedTableId ? tableById.get(inspectedTableId) || null : null;

  const getAttendingGuests = (table: Table) =>
    (table.guests || []).filter((g) => g.rsvp_status === 'attending');

  const getTagColor = (tag: string) => {
    switch (tag) {
      case 'vip_family':
        return {
          circle: 'bg-crimson-800 border-gold-400 text-white',
          pill: 'bg-crimson-100 text-crimson-900 border-crimson-300',
          short: 'VIP'
        };
      case 'extended_relatives':
        return {
          circle: 'bg-amber-700 border-amber-300 text-white',
          pill: 'bg-amber-100 text-amber-900 border-amber-300',
          short: 'Family'
        };
      case 'friends_bar':
        return {
          circle: 'bg-emerald-700 border-emerald-300 text-white',
          pill: 'bg-emerald-100 text-emerald-900 border-emerald-300',
          short: 'Friends'
        };
      default:
        return {
          circle: 'bg-stone-700 border-stone-300 text-white',
          pill: 'bg-stone-100 text-stone-800 border-stone-300',
          short: 'General'
        };
    }
  };

  // Persist layout to Supabase
  const persistPlacements = async (nextMap: Record<number, string>) => {
    setSaving(true);
    setSaveStatus('idle');
    try {
      const tableToSpot = new Map<string, number>();
      for (const [spotStr, tId] of Object.entries(nextMap)) {
        tableToSpot.set(tId, Number(spotStr));
      }

      const placements = tables.map((t) => ({
        table_id: t.id,
        spot_number: tableToSpot.get(t.id) ?? null
      }));

      const res = await fetch('/api/tables', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'place_tables', placements })
      });

      if (!res.ok) {
        throw new Error('Failed to save venue table layout');
      }

      setSaveStatus('saved');
      onRefresh();
      setTimeout(() => setSaveStatus('idle'), 2500);
    } catch (err) {
      console.error(err);
      setSaveStatus('error');
    } finally {
      setSaving(false);
    }
  };

  // Place or swap a table into targetSpot (1..14)
  const assignTableToSpot = (tableId: string, targetSpot: number) => {
    setSpotToTableId((prev) => {
      const next = { ...prev };

      // Find if tableId was already on another spot
      let sourceSpot: number | null = null;
      for (const [spotStr, existingId] of Object.entries(next)) {
        if (existingId === tableId) {
          sourceSpot = Number(spotStr);
          break;
        }
      }

      if (sourceSpot === targetSpot) return prev;

      const occupantId = next[targetSpot];

      // Place incoming table into targetSpot
      next[targetSpot] = tableId;

      if (sourceSpot !== null) {
        if (occupantId) {
          // Swap!
          next[sourceSpot] = occupantId;
        } else {
          delete next[sourceSpot];
        }
      }
      // If sourceSpot === null (from bank) and occupantId existed, occupantId automatically returns to bank!

      persistPlacements(next);
      return next;
    });

    setSelectedTableId(null);
    setInspectedTableId(tableId);
  };

  // Return a single table to the Bank
  const returnTableToBank = (tableId: string) => {
    setSpotToTableId((prev) => {
      const next = { ...prev };
      let changed = false;
      for (const [spotStr, existingId] of Object.entries(next)) {
        if (existingId === tableId) {
          delete next[Number(spotStr)];
          changed = true;
        }
      }
      if (!changed) return prev;
      persistPlacements(next);
      return next;
    });
    if (selectedTableId === tableId) setSelectedTableId(null);
  };

  // Start inline editing a table's number & name
  const startEditingTable = (table: Table) => {
    setInspectedTableId(table.id);
    setEditingTableId(table.id);
    setEditTableNumber(String(table.table_number >= 100 ? '' : table.table_number));
    setEditTableName(table.name);
  };

  // Save renamed table number & name to Supabase
  const handleSaveTableRename = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingTableId) return;
    setSaving(true);
    setSaveStatus('idle');
    try {
      const parsedNum = editTableNumber.trim() ? parseInt(editTableNumber.trim(), 10) : undefined;
      const res = await fetch('/api/tables', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: editingTableId,
          name: editTableName.trim() || undefined,
          table_number: parsedNum && parsedNum > 0 ? parsedNum : undefined
        })
      });
      if (!res.ok) throw new Error('Failed to rename table');
      setEditingTableId(null);
      setSaveStatus('saved');
      onRefresh();
      setTimeout(() => setSaveStatus('idle'), 2500);
    } catch (err) {
      console.error(err);
      setSaveStatus('error');
    } finally {
      setSaving(false);
    }
  };

  // Return ALL tables to the Bank so user can drag & place from scratch
  const handleReturnAllToBank = () => {
    if (placedCount === 0) return;
    if (
      !confirm(
        lang === 'en'
          ? 'Pull all 14 grouped tables back into the Table Bank so you can drag them onto the Grand Harbor floorplan fresh? (Your guest groupings stay intact!)'
          : 'Đưa tất cả 14 nhóm bàn về Kho Bàn để tự kéo thả xếp lại vị trí? (Danh sách khách trong mỗi bàn vẫn giữ nguyên!)'
      )
    ) {
      return;
    }
    const emptyMap: Record<number, string> = {};
    setSpotToTableId(emptyMap);
    setSelectedTableId(null);
    persistPlacements(emptyMap);
  };

  // Compact short name for round table circles on the map
  const shortTableLabel = (name: string) =>
    name
      .replace(/\s*\(Bride VIP\)/i, '')
      .replace(/\s*\(Groom VIP\)/i, '')
      .replace(/^Bàn\s+\d+:\s*/i, '')
      .trim();

  return (
    <div className="space-y-5 animate-fade-in">
      {/* Top Action & Status Bar */}
      <div className="bg-white rounded-2xl p-4 border border-stone-200 shadow-xs flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-0.5 rounded-full bg-crimson-800 text-gold-300 text-[10px] font-bold uppercase tracking-wider">
              Grand Harbor True Architecture
            </span>
            <span className="text-xs font-bold text-stone-700">
              {placedCount} / 14 {lang === 'en' ? 'Tables Placed' : 'Bàn Đã Xếp Vị Trí'}
            </span>
          </div>
          <p className="text-xs text-stone-500 mt-1">
            {lang === 'en'
              ? 'Drag grouped tables from the Bank onto any Bàn 1–14 spot (or click a table, then click a spot). Drag one placed table onto another to swap!'
              : 'Kéo nhóm bàn từ Kho Bàn thả vào vị trí Bàn 1–14 (hoặc nhấn chọn bàn rồi nhấn vị trí). Kéo bàn này đè lên bàn khác để đổi chỗ!'}
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          {saving && (
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs font-semibold">
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              <span>{lang === 'en' ? 'Saving layout...' : 'Đang lưu...'}</span>
            </span>
          )}
          {!saving && saveStatus === 'saved' && (
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold">
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>{lang === 'en' ? 'Saved to Live DB' : 'Đã lưu'}</span>
            </span>
          )}
          {!saving && saveStatus === 'error' && (
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-semibold">
              {lang === 'en' ? 'Save failed — retry' : 'Lỗi lưu'}
            </span>
          )}

          <button
            type="button"
            onClick={() =>
              exportSeatingChartPdf(tables, {
                includeFloorplan: true,
                includeTableRosters: true,
                includeGreeterDirectory: true,
                includeChaoBanRoute: true
              })
            }
            className="px-3.5 py-2 rounded-xl bg-stone-900 hover:bg-stone-800 text-gold-300 text-xs font-bold flex items-center gap-1.5 shadow-2xs transition-all cursor-pointer"
            title={lang === 'en' ? 'Export full printable seating packet as PDF' : 'Xuất toàn bộ sơ đồ bàn dạng PDF'}
          >
            <FileDown className="w-3.5 h-3.5" />
            <span>{lang === 'en' ? 'Export PDF Packet' : 'Xuất PDF'}</span>
          </button>

          <button
            type="button"
            onClick={handleReturnAllToBank}
            disabled={saving || placedCount === 0}
            className="px-3.5 py-2 rounded-xl bg-stone-100 hover:bg-rose-50 border border-stone-300 hover:border-rose-300 text-stone-700 hover:text-rose-800 text-xs font-bold flex items-center gap-1.5 transition-all disabled:opacity-40 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>{lang === 'en' ? 'Pull All to Bank' : 'Đưa Tất Cả Về Kho'}</span>
          </button>
        </div>
      </div>

      {/* Selected Table Helper Banner */}
      {selectedTableId && tableById.get(selectedTableId) && (
        <div className="p-3.5 rounded-2xl bg-crimson-50 border-2 border-crimson-300 flex flex-wrap items-center justify-between gap-3 shadow-xs animate-fade-in">
          <div className="flex items-center gap-2 text-xs text-crimson-950">
            <ArrowLeftRight className="w-4 h-4 text-crimson-700" />
            <span>
              <strong>{tableById.get(selectedTableId)!.name}</strong>{' '}
              ({getAttendingGuests(tableById.get(selectedTableId)!).length} guests) —{' '}
              {lang === 'en'
                ? 'Click any Bàn 1–14 circle on the Grand Harbor floorplan to place or swap it.'
                : 'Nhấn vào bất kỳ vị trí Bàn 1–14 nào trên sơ đồ để đặt hoặc đổi chỗ.'}
            </span>
          </div>
          <div className="flex items-center gap-2">
            {placedTableIds.has(selectedTableId) && (
              <button
                type="button"
                onClick={() => returnTableToBank(selectedTableId)}
                className="px-3 py-1 rounded-lg bg-white border border-stone-300 text-stone-700 hover:bg-stone-100 text-xs font-bold cursor-pointer"
              >
                {lang === 'en' ? 'Return to Bank' : 'Về Kho Bàn'}
              </button>
            )}
            <button
              type="button"
              onClick={() => setSelectedTableId(null)}
              className="px-2.5 py-1 text-xs text-stone-500 hover:text-stone-900 cursor-pointer"
            >
              {lang === 'en' ? 'Cancel' : 'Huỷ'}
            </button>
          </div>
        </div>
      )}

      {/* Main Split: Venue Architectural Blueprint (Left) + Grouped Table Bank (Right) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* LEFT (8 cols): True-Architecture Grand Harbor 14-Table Floorplan */}
        <div className="xl:col-span-8 bg-white rounded-3xl p-4 sm:p-5 border-2 border-stone-200 shadow-xs overflow-x-auto">
          <div className="min-w-[740px] select-none">
            {/* Blueprint Title Strip */}
            <div className="flex items-center justify-between border-b-2 border-crimson-800 pb-2 mb-3">
              <div>
                <h3 className="text-sm font-serif font-extrabold text-crimson-900 tracking-tight uppercase">
                  Grand Harbor Master Floor Plan — 3-3-4-4 Staggered (14 Tables)
                </h3>
                <p className="text-[10px] text-stone-500">
                  Sweetheart at Door C (8&apos;×10&apos; Drape) • 20&apos;×20&apos; White Dance Floor • DJ Allen • Mobile Bar • WC Between N-TVs
                </p>
              </div>
              <div className="flex items-center gap-2 text-[10px] font-semibold">
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-crimson-800 text-gold-200">VIP</span>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-700 text-white">Family</span>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-700 text-white">Friends</span>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-stone-700 text-white">General</span>
              </div>
            </div>

            {/* MAIN BALLROOM ARCHITECTURAL CANVAS */}
            <div className="relative w-full h-[530px] bg-stone-50/70 border-2 border-stone-800 rounded-xl">
              {/* Top Wall: DOOR D (Changing Rm) */}
              <div className="absolute -top-3 left-[64%] px-2.5 py-0.5 rounded bg-rose-100 border border-rose-500 text-rose-900 text-[9px] font-bold shadow-2xs z-10">
                DOOR D (Changing Rm)
              </div>

              {/* Top-Left: KITCHEN EXIT 1 */}
              <div className="absolute top-1.5 left-1.5 w-[10.5%] h-[11%] bg-amber-50 border border-amber-500 rounded flex flex-col items-center justify-center text-center p-1">
                <span className="text-[8px] font-extrabold text-amber-900 leading-tight">KITCHEN EXIT 1</span>
                <span className="text-[7px] text-amber-700">Waiter Lane</span>
              </div>

              {/* North Wall: TV 1, WC, TV 2 */}
              <div className="absolute top-1 left-[13%] px-2.5 py-0.5 bg-stone-900 text-white text-[8px] font-bold rounded-xs">
                TV 1
              </div>
              <div className="absolute top-1 left-[20%] px-3 py-1 bg-sky-100 border border-sky-400 text-sky-900 text-[9px] font-extrabold rounded-xs">
                WC
              </div>
              <div className="absolute top-1 left-[38%] px-2.5 py-0.5 bg-stone-900 text-white text-[8px] font-bold rounded-xs">
                TV 2
              </div>

              {/* CAKE & SWEETHEART TABLE (Door C) */}
              <div className="absolute top-5 left-[46%] px-2 py-1 bg-amber-200 border border-amber-600 text-amber-950 text-[8px] font-extrabold rounded-xs">
                CAKE
              </div>
              <div className="absolute top-1.5 left-[53%] w-[16%] flex flex-col items-center">
                <span className="text-[7px] font-bold text-crimson-700 bg-rose-100 border border-rose-300 px-1.5 rounded-t">
                  Door C (Covered)
                </span>
                <div className="w-full py-1.5 px-2 bg-crimson-800 border-2 border-gold-400 text-gold-200 text-center rounded shadow-xs">
                  <div className="text-[9px] font-extrabold tracking-wide">SWEETHEART</div>
                </div>
                <span className="text-[7px] text-crimson-700 font-semibold mt-0.5">
                  8&apos;×10&apos; Drape + Gold Swags
                </span>
              </div>

              {/* West Wall: 5 LIVE FISH TANKS */}
              <div className="absolute left-1.5 top-[20%] h-[50%] w-[5.5%] bg-sky-100/90 border border-sky-500 rounded flex items-center justify-center">
                <span className="text-[8px] font-extrabold text-sky-900 tracking-wider whitespace-nowrap -rotate-90">
                  5 LIVE FISH TANKS
                </span>
              </div>

              {/* Bottom-Left: KITCHEN EXIT 2 */}
              <div className="absolute bottom-1.5 left-1.5 w-[10.5%] h-[13%] bg-amber-50 border border-amber-500 rounded flex flex-col items-center justify-center text-center p-1">
                <span className="text-[8px] font-extrabold text-amber-900 leading-tight">KITCHEN EXIT 2</span>
                <span className="text-[7px] text-amber-700">&amp; Waiter Prep</span>
              </div>

              {/* East Side: DJ ALLEN */}
              <div className="absolute top-[9%] right-[12%] w-[10%] py-2 bg-indigo-50 border border-indigo-400 rounded text-center">
                <div className="text-[9px] font-extrabold text-indigo-900">DJ ALLEN</div>
                <div className="text-[7px] text-indigo-700">← Faces Crowd</div>
              </div>

              {/* East Side: 20' x 20' ALL WHITE DANCE FLOOR + 16' LED SCREEN */}
              <div className="absolute top-[25%] right-[12.5%] w-[19.5%] h-[39%] bg-white border-2 border-dashed border-amber-600 rounded-md flex flex-col items-center justify-center text-center p-2 shadow-inner">
                <span className="text-[10px] font-extrabold text-stone-800 leading-snug">
                  20&apos; × 20&apos; ALL WHITE
                </span>
                <span className="text-[9px] font-extrabold text-crimson-800 mt-0.5">
                  DANCE FLOOR
                </span>
                <span className="text-[8px] text-stone-500">(400 sq ft)</span>
                {/* 16' LED SCREEN strip on east edge */}
                <div className="absolute -right-2 top-2 bottom-2 w-2.5 bg-stone-900 border border-amber-400 rounded-xs flex items-center justify-center">
                  <span className="text-[6px] font-bold text-amber-300 whitespace-nowrap -rotate-90">
                    16&apos; LED SCREEN
                  </span>
                </div>
              </div>

              <div className="absolute top-[69%] right-[12.5%] text-[8px] font-bold text-emerald-800">
                Open Door E →
              </div>

              {/* Far East Wall: DINING HALL E */}
              <div className="absolute top-3 bottom-12 right-1.5 w-[8.5%] bg-emerald-100/80 border border-emerald-600 rounded flex items-center justify-center">
                <span className="text-[8px] font-extrabold text-emerald-900 whitespace-nowrap rotate-90">
                  DINING HALL E (Open For Business)
                </span>
              </div>

              {/* South Inside: MOBILE BAR + MARBLE WALL */}
              <div className="absolute bottom-1 left-[36%] w-[15%] flex flex-col items-center">
                <div className="w-full py-1.5 bg-teal-50 border border-teal-500 rounded text-center">
                  <div className="text-[7px] text-teal-700 font-semibold">6&apos;×8&apos; Spill Mat ↑</div>
                  <div className="mx-2 my-0.5 py-0.5 bg-teal-800 text-white text-[8px] font-extrabold rounded-xs">
                    MOBILE BAR
                  </div>
                </div>
                <div className="mt-0.5 px-2 py-0.5 bg-stone-800 text-gold-200 text-[7px] font-bold rounded-xs">
                  MARBLE WALL (TV / 囍)
                </div>
              </div>

              {/* Column Headers for 3-3-4-4 orientation */}
              <span className="absolute top-[13%] left-[14.5%] text-[8px] font-bold text-stone-400">Col 4 (4)</span>
              <span className="absolute top-[7%] left-[29%] text-[8px] font-bold text-stone-400">Col 3 (4)</span>
              <span className="absolute top-[11%] left-[43.5%] text-[8px] font-bold text-stone-400">Col 2 (3)</span>
              <span className="absolute top-[20%] left-[57.5%] text-[8px] font-bold text-stone-400">Col 1 (3)</span>

              {/* 14 INTERACTIVE DROP-ZONE ROUND TABLES */}
              {GRAND_HARBOR_SPOTS.map((spot) => {
                const assignedTableId = spotToTableId[spot.spotNumber];
                const assignedTable = assignedTableId ? tableById.get(assignedTableId) : undefined;
                const attendingCount = assignedTable ? getAttendingGuests(assignedTable).length : 0;
                const tagStyle = assignedTable ? getTagColor(assignedTable.hierarchy_tag) : null;
                const isDragOver = dragOverSpot === spot.spotNumber;
                const isSelected = Boolean(assignedTableId && selectedTableId === assignedTableId);
                const isInspected = Boolean(assignedTableId && inspectedTableId === assignedTableId);
                const canClickPlace = Boolean(selectedTableId && selectedTableId !== assignedTableId);

                return (
                  <div
                    key={spot.spotNumber}
                    style={{
                      left: `${spot.xPercent}%`,
                      top: `${spot.yPercent}%`,
                      transform: 'translate(-50%, -50%)'
                    }}
                    draggable={Boolean(assignedTable)}
                    onDragStart={(e) => {
                      if (!assignedTable) return;
                      setDraggingTableId(assignedTable.id);
                      e.dataTransfer.setData('text/plain', assignedTable.id);
                      e.dataTransfer.effectAllowed = 'move';
                    }}
                    onDragEnd={() => {
                      setDraggingTableId(null);
                      setDragOverSpot(null);
                      setDragOverBank(false);
                    }}
                    onDragOver={(e) => {
                      e.preventDefault();
                      e.dataTransfer.dropEffect = 'move';
                      if (dragOverSpot !== spot.spotNumber) setDragOverSpot(spot.spotNumber);
                    }}
                    onDragLeave={() => {
                      if (dragOverSpot === spot.spotNumber) setDragOverSpot(null);
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      const droppedId = e.dataTransfer.getData('text/plain') || draggingTableId;
                      setDragOverSpot(null);
                      setDraggingTableId(null);
                      if (droppedId) {
                        assignTableToSpot(droppedId, spot.spotNumber);
                      }
                    }}
                    onClick={() => {
                      if (selectedTableId) {
                        if (selectedTableId === assignedTableId) {
                          setSelectedTableId(null);
                        } else {
                          assignTableToSpot(selectedTableId, spot.spotNumber);
                        }
                      } else if (assignedTable) {
                        setSelectedTableId(assignedTable.id);
                        setInspectedTableId(assignedTable.id);
                      }
                    }}
                    onMouseEnter={() => {
                      if (assignedTable) setInspectedTableId(assignedTable.id);
                    }}
                    title={
                      assignedTable
                        ? `${spot.label}: ${assignedTable.name} (${attendingCount}/10) — Drag to swap or click to move`
                        : `${spot.label}: Empty drop zone — Drag a grouped table here`
                    }
                    className={`absolute w-[88px] h-[88px] rounded-full flex flex-col items-center justify-center text-center p-1.5 transition-all select-none ${
                      assignedTable
                        ? `${tagStyle!.circle} border-[3px] shadow-md cursor-grab active:cursor-grabbing hover:scale-105`
                        : spot.isVip
                        ? 'bg-rose-50/90 border-2 border-dashed border-crimson-500 text-crimson-900 hover:bg-rose-100/80'
                        : 'bg-amber-50/80 border-2 border-dashed border-amber-500 text-stone-700 hover:bg-amber-100/70'
                    } ${
                      isDragOver
                        ? 'scale-110 ring-4 ring-gold-400 border-gold-300 z-30'
                        : isSelected
                        ? 'scale-105 ring-4 ring-crimson-400 z-20'
                        : canClickPlace
                        ? 'ring-2 ring-gold-400/80 cursor-pointer hover:scale-105 z-10'
                        : isInspected
                        ? 'ring-2 ring-stone-900/40 z-10'
                        : ''
                    }`}
                  >
                    {/* Top Spot Number Pill */}
                    <span
                      className={`px-1.5 py-0.5 rounded-full text-[8px] font-extrabold leading-none mb-0.5 ${
                        assignedTable
                          ? 'bg-black/35 text-gold-200'
                          : spot.isVip
                          ? 'bg-crimson-700 text-white'
                          : 'bg-stone-700 text-white'
                      }`}
                    >
                      {assignedTable
                        ? `Bàn ${assignedTable.table_number}${spot.isVip ? ' ★' : ''}`
                        : spot.label}
                    </span>

                    {assignedTable ? (
                      <>
                        <span className="text-[9px] font-bold leading-tight line-clamp-2 px-0.5">
                          {shortTableLabel(assignedTable.name)}
                        </span>
                        <span className="text-[8px] font-extrabold opacity-90 mt-0.5">
                          {attendingCount}/10
                        </span>

                        {/* Quick unplace button back to Bank */}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            returnTableToBank(assignedTable.id);
                          }}
                          className="absolute -top-1 -right-1 w-5 h-5 rounded-full bg-white text-stone-700 hover:bg-red-600 hover:text-white border border-stone-300 shadow-xs flex items-center justify-center transition-colors cursor-pointer"
                          title={lang === 'en' ? 'Pull back to Table Bank' : 'Đưa về Kho Bàn'}
                        >
                          <X className="w-3 h-3" />
                        </button>

                        {/* Quick rename Table # / Name button */}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            startEditingTable(assignedTable);
                          }}
                          className="absolute -bottom-1 -right-1 w-5 h-5 rounded-full bg-white text-stone-700 hover:bg-gold-500 hover:text-white border border-stone-300 shadow-xs flex items-center justify-center transition-colors cursor-pointer"
                          title={lang === 'en' ? 'Rename table # or name' : 'Đổi số bàn / tên bàn'}
                        >
                          <Pencil className="w-2.5 h-2.5" />
                        </button>
                      </>
                    ) : (
                      <span className="text-[8px] font-semibold opacity-75 leading-tight mt-0.5">
                        {canClickPlace ? 'Click to place' : 'Drop table'}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>

            {/* SOUTH FOYER & PRIVATE ROOMS STRIP */}
            <div className="grid grid-cols-12 gap-2 mt-2 text-center">
              <div className="col-span-3 py-3 px-2 bg-emerald-50 border border-emerald-500 rounded-lg flex flex-col justify-center">
                <span className="text-[9px] font-extrabold text-emerald-900">PRIVATE ROOM A (Door A)</span>
                <span className="text-[7px] text-emerald-700">Wine Wall Glass • Open Biz</span>
              </div>
              <div className="col-span-5 py-2 px-2 bg-amber-50/70 border border-amber-400 rounded-lg flex flex-col justify-center">
                <div className="flex justify-around text-[7px] font-bold text-crimson-800 mb-1">
                  <span>↑ L-ENTRY</span>
                  <span>↑ R-ENTRY</span>
                </div>
                <div className="flex items-center justify-center gap-1.5 text-[8px] font-bold text-stone-800">
                  <span className="px-1.5 py-0.5 bg-rose-100 border border-rose-300 rounded">1. Wine Backdrop + KRUU</span>
                  <span className="px-1.5 py-0.5 bg-crimson-800 text-gold-200 rounded">2. Welcome Desk</span>
                  <span className="px-1.5 py-0.5 bg-white border border-stone-400 rounded">3. Sign</span>
                </div>
                <span className="text-[7px] text-amber-800 font-semibold mt-1">↑ NARROW FOYER</span>
              </div>
              <div className="col-span-4 py-3 px-2 bg-emerald-50 border border-emerald-500 rounded-lg flex flex-col justify-center">
                <span className="text-[9px] font-extrabold text-emerald-900">PRIVATE ROOM B (Door B)</span>
                <span className="text-[7px] text-emerald-700">Next to Foyer Peony Wall • Open For Business</span>
              </div>
            </div>
          </div>
        </div>

        {/* RIGHT (4 cols): Grouped Table Bank + Guest Roster Inspector */}
        <div className="xl:col-span-4 space-y-4">
          {/* TABLE BANK DROP ZONE */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragOverBank(true);
            }}
            onDragLeave={() => setDragOverBank(false)}
            onDrop={(e) => {
              e.preventDefault();
              const droppedId = e.dataTransfer.getData('text/plain') || draggingTableId;
              setDragOverBank(false);
              setDraggingTableId(null);
              if (droppedId) {
                returnTableToBank(droppedId);
              }
            }}
            className={`bg-white rounded-3xl p-4 border-2 transition-all shadow-xs space-y-3 ${
              dragOverBank
                ? 'border-crimson-600 bg-rose-50/40 ring-4 ring-rose-200'
                : 'border-stone-200'
            }`}
          >
            <div className="flex items-center justify-between border-b border-stone-100 pb-2.5">
              <div className="flex items-center gap-2">
                <MapPin className="w-4 h-4 text-crimson-800" />
                <h3 className="font-serif font-bold text-stone-900 text-sm">
                  {lang === 'en' ? 'Grouped Table Bank' : 'Kho Nhóm Bàn'}
                </h3>
              </div>
              <span className="px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-900 font-bold text-xs">
                {bankTables.length} {lang === 'en' ? 'unplaced' : 'chờ xếp'}
              </span>
            </div>

            {bankTables.length === 0 ? (
              <div className="py-6 px-3 text-center border-2 border-dashed border-emerald-200 bg-emerald-50/40 rounded-2xl space-y-1.5">
                <Sparkles className="w-5 h-5 text-emerald-600 mx-auto" />
                <p className="text-xs font-bold text-emerald-900">
                  {lang === 'en' ? 'All 14 tables are placed on the floorplan!' : 'Tất cả 14 bàn đã được xếp vị trí!'}
                </p>
                <p className="text-[11px] text-stone-500">
                  {lang === 'en'
                    ? 'Drag any table from the map back here, or drag two tables onto each other to swap.'
                    : 'Kéo bàn từ sơ đồ về đây để gỡ, hoặc kéo 2 bàn đè lên nhau để đổi chỗ.'}
                </p>
              </div>
            ) : (
              <div className="space-y-2 max-h-[360px] overflow-y-auto pr-1">
                {bankTables.map((table) => {
                  const attending = getAttendingGuests(table);
                  const style = getTagColor(table.hierarchy_tag);
                  const isSelected = selectedTableId === table.id;

                  return (
                    <div
                      key={table.id}
                      draggable
                      onDragStart={(e) => {
                        setDraggingTableId(table.id);
                        e.dataTransfer.setData('text/plain', table.id);
                        e.dataTransfer.effectAllowed = 'move';
                      }}
                      onDragEnd={() => {
                        setDraggingTableId(null);
                        setDragOverSpot(null);
                        setDragOverBank(false);
                      }}
                      onClick={() => {
                        setSelectedTableId(isSelected ? null : table.id);
                        setInspectedTableId(table.id);
                      }}
                      onMouseEnter={() => setInspectedTableId(table.id)}
                      className={`p-3 rounded-2xl border-2 transition-all cursor-grab active:cursor-grabbing flex items-start gap-2.5 ${
                        isSelected
                          ? 'border-crimson-700 bg-crimson-50/70 ring-2 ring-crimson-200'
                          : 'border-stone-200 hover:border-gold-400 bg-stone-50/60 hover:bg-white'
                      }`}
                    >
                      <GripVertical className="w-4 h-4 text-stone-400 shrink-0 mt-0.5" />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-stone-900 truncate">
                            {table.name}
                          </span>
                          <span className="px-2 py-0.5 rounded-full bg-stone-900 text-gold-300 text-[10px] font-bold shrink-0">
                            {attending.length}/10
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5 mt-1">
                          <span className={`px-1.5 py-0.5 rounded text-[9px] font-bold border ${style.pill}`}>
                            {style.short}
                          </span>
                          <span className="text-[10px] text-stone-500 truncate">
                            {attending.map((g) => g.first_name).slice(0, 4).join(', ')}
                            {attending.length > 4 ? ` +${attending.length - 4}` : ''}
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* LIVE TABLE ROSTER INSPECTOR */}
          <div className="bg-white rounded-3xl p-4 border border-stone-200 shadow-xs space-y-3">
            <div className="flex items-center justify-between border-b border-stone-100 pb-2">
              <div className="flex items-center gap-1.5">
                <Eye className="w-4 h-4 text-gold-600" />
                <h4 className="font-serif font-bold text-stone-900 text-xs uppercase tracking-wider">
                  {lang === 'en' ? 'Table Guest Inspector' : 'Xem Danh Sách Bàn'}
                </h4>
              </div>
              {inspectedTable && (
                <span className="text-[11px] font-bold text-crimson-800">
                  {getAttendingGuests(inspectedTable).length} / 10
                </span>
              )}
            </div>

            {inspectedTable ? (
              <div className="space-y-3">
                {editingTableId === inspectedTable.id ? (
                  <form
                    onSubmit={handleSaveTableRename}
                    className="p-3 rounded-2xl bg-amber-50/70 border border-amber-300 space-y-2.5"
                  >
                    <div className="grid grid-cols-3 gap-2">
                      <div>
                        <label className="block text-[10px] font-bold text-stone-600 mb-0.5">
                          {lang === 'en' ? 'Table #' : 'Số Bàn'}
                        </label>
                        <input
                          type="number"
                          min={1}
                          max={99}
                          value={editTableNumber}
                          onChange={(e) => setEditTableNumber(e.target.value)}
                          placeholder="1-14"
                          className="w-full px-2.5 py-1.5 rounded-lg border border-stone-300 bg-white text-xs font-bold text-stone-900 focus:outline-none focus:ring-2 focus:ring-crimson-700"
                        />
                      </div>
                      <div className="col-span-2">
                        <label className="block text-[10px] font-bold text-stone-600 mb-0.5">
                          {lang === 'en' ? 'Table Name' : 'Tên Bàn'}
                        </label>
                        <input
                          type="text"
                          required
                          value={editTableName}
                          onChange={(e) => setEditTableName(e.target.value)}
                          className="w-full px-2.5 py-1.5 rounded-lg border border-stone-300 bg-white text-xs font-semibold text-stone-900 focus:outline-none focus:ring-2 focus:ring-crimson-700"
                        />
                      </div>
                    </div>
                    <div className="flex items-center justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => setEditingTableId(null)}
                        className="px-2.5 py-1 rounded-lg text-[11px] font-semibold text-stone-600 hover:bg-stone-200/70 cursor-pointer"
                      >
                        {lang === 'en' ? 'Cancel' : 'Huỷ'}
                      </button>
                      <button
                        type="submit"
                        disabled={saving}
                        className="px-3 py-1 rounded-lg bg-crimson-800 hover:bg-crimson-900 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer disabled:opacity-50"
                      >
                        <Check className="w-3 h-3" />
                        <span>{lang === 'en' ? 'Save' : 'Lưu'}</span>
                      </button>
                    </div>
                  </form>
                ) : (
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-serif font-bold text-stone-900 truncate">
                      {inspectedTable.name}
                    </p>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {(() => {
                        const spotEntry = Object.entries(spotToTableId).find(([, id]) => id === inspectedTable.id);
                        return spotEntry ? (
                          <span className="px-2 py-0.5 rounded-full bg-crimson-100 text-crimson-900 text-[10px] font-bold">
                            Bàn {inspectedTable.table_number}
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-full bg-stone-100 text-stone-600 text-[10px] font-bold">
                            In Bank
                          </span>
                        );
                      })()}
                      <button
                        type="button"
                        onClick={() => startEditingTable(inspectedTable)}
                        className="p-1 rounded-lg border border-stone-200 hover:border-gold-400 hover:bg-amber-50 text-stone-600 hover:text-crimson-800 transition-colors cursor-pointer"
                        title={lang === 'en' ? 'Rename Table # or Name' : 'Đổi số bàn / tên bàn'}
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-1.5">
                  {getAttendingGuests(inspectedTable).map((g, idx) => (
                    <div
                      key={g.id}
                      className="px-2 py-1 rounded-lg bg-stone-50 border border-stone-100 text-[11px] text-stone-800 truncate flex items-center gap-1"
                    >
                      <span className="text-stone-400 font-bold text-[10px]">{idx + 1}.</span>
                      <span className="truncate">{`${g.first_name} ${g.last_name}`.trim()}</span>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div className="py-5 text-center text-xs text-stone-400 flex flex-col items-center gap-1">
                <Users className="w-5 h-5 text-stone-300" />
                <span>
                  {lang === 'en'
                    ? 'Hover or click any table to inspect its guest roster.'
                    : 'Di chuột hoặc nhấn vào bất kỳ bàn nào để xem danh sách khách.'}
                </span>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
