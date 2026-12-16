import { Table, Guest } from './types';

export interface SeatingPdfOptions {
  includeFloorplan: boolean;
  includeTableRosters: boolean;
  includeGreeterDirectory: boolean;
  includeChaoBanRoute: boolean;
  eventTitle?: string;
  eventDate?: string;
  venueName?: string;
}

interface VenueSpotCoord {
  spotNumber: number;
  label: string;
  isVip: boolean;
  x: number;
  y: number;
}

const GRAND_HARBOR_SPOTS: VenueSpotCoord[] = [
  { spotNumber: 1, label: '1 (VIP)', isVip: true, x: 60.5, y: 31.5 },
  { spotNumber: 2, label: '2 (VIP)', isVip: true, x: 60.5, y: 52.5 },
  { spotNumber: 3, label: 'Bàn 3', isVip: false, x: 60.5, y: 73.5 },
  { spotNumber: 4, label: '4 (VIP)', isVip: true, x: 46.5, y: 22.5 },
  { spotNumber: 5, label: 'Bàn 5', isVip: false, x: 46.5, y: 43.5 },
  { spotNumber: 6, label: 'Bàn 6', isVip: false, x: 46.5, y: 64.5 },
  { spotNumber: 7, label: 'Bàn 7', isVip: false, x: 32.0, y: 18.0 },
  { spotNumber: 8, label: 'Bàn 8', isVip: false, x: 32.0, y: 37.0 },
  { spotNumber: 9, label: 'Bàn 9', isVip: false, x: 32.0, y: 56.0 },
  { spotNumber: 10, label: 'Bàn 10', isVip: false, x: 32.0, y: 75.0 },
  { spotNumber: 11, label: 'Bàn 11', isVip: false, x: 17.5, y: 24.0 },
  { spotNumber: 12, label: 'Bàn 12', isVip: false, x: 17.5, y: 43.0 },
  { spotNumber: 13, label: 'Bàn 13', isVip: false, x: 17.5, y: 62.0 },
  { spotNumber: 14, label: 'Bàn 14', isVip: false, x: 17.5, y: 81.0 }
];

function escapeHtml(str: string): string {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function shortTableLabel(name: string): string {
  return name
    .replace(/\s*\(Bride VIP\)/i, '')
    .replace(/\s*\(Groom VIP\)/i, '')
    .replace(/^Bàn\s+\d+:\s*/i, '')
    .trim();
}

function getAttendingGuests(table: Table): Guest[] {
  return (table.guests || []).filter((g) => g.rsvp_status === 'attending');
}

function getTagColors(tag: string): { bg: string; border: string; text: string; label: string } {
  switch (tag) {
    case 'vip_family':
      return { bg: '#881337', border: '#d4af37', text: '#ffffff', label: 'VIP Family' };
    case 'extended_relatives':
      return { bg: '#b45309', border: '#fcd34d', text: '#ffffff', label: 'Family' };
    case 'friends_bar':
      return { bg: '#047857', border: '#6ee7b7', text: '#ffffff', label: 'Friends' };
    default:
      return { bg: '#44403c', border: '#d6d3d1', text: '#ffffff', label: 'General' };
  }
}

function resolveSpotMap(tables: Table[]): Map<number, Table> {
  const map = new Map<number, Table>();
  const used = new Set<string>();

  for (const t of tables) {
    const match = typeof t.stage_position === 'string' ? t.stage_position.match(/^spot-(\d+)$/) : null;
    if (match) {
      const spot = parseInt(match[1], 10);
      if (spot >= 1 && spot <= 14 && !map.has(spot)) {
        map.set(spot, t);
        used.add(t.id);
      }
    }
  }

  for (const t of tables) {
    if (used.has(t.id) || t.stage_position === 'unplaced') continue;
    if (t.table_number >= 1 && t.table_number <= 14 && !map.has(t.table_number)) {
      map.set(t.table_number, t);
      used.add(t.id);
    }
  }

  return map;
}

export function exportSeatingChartPdf(tables: Table[], options: SeatingPdfOptions): void {
  const eventTitle = options.eventTitle || 'Trang (Lindsie) & Alfredo Wedding Celebration';
  const eventDate = options.eventDate || 'Sunday, December 20, 2026';
  const venueName = options.venueName || 'Grand Harbor Restaurant • 5733 Rosemead Blvd, Temple City, CA';

  const activeTables = [...tables]
    .filter((t) => t.stage_position !== 'unplaced')
    .sort((a, b) => a.table_number - b.table_number);

  const totalAttending = activeTables.reduce((sum, t) => sum + getAttendingGuests(t).length, 0);
  const totalCapacity = activeTables.reduce((sum, t) => sum + (t.capacity || 10), 0);
  const spotMap = resolveSpotMap(tables);

  const sections: string[] = [];

  // =========================================================================
  // SECTION 1: GRAND HARBOR MASTER FLOORPLAN (TRUE 3-3-4-4 ARCHITECTURE)
  // =========================================================================
  if (options.includeFloorplan) {
    const circlesHtml = GRAND_HARBOR_SPOTS.map((spot) => {
      const t = spotMap.get(spot.spotNumber);
      const count = t ? getAttendingGuests(t).length : 0;
      const colors = t ? getTagColors(t.hierarchy_tag) : null;

      if (t && colors) {
        return `
          <div class="spot-circle placed" style="left:${spot.x}%;top:${spot.y}%;background:${colors.bg};border-color:${colors.border};color:${colors.text};">
            <span class="spot-pill">Bàn ${t.table_number}${spot.isVip ? ' ★' : ''}</span>
            <span class="spot-name">${escapeHtml(shortTableLabel(t.name))}</span>
            <span class="spot-count">${count}/${t.capacity || 10}</span>
          </div>
        `;
      }

      return `
        <div class="spot-circle empty ${spot.isVip ? 'vip-empty' : ''}" style="left:${spot.x}%;top:${spot.y}%;">
          <span class="spot-pill-empty">${escapeHtml(spot.label)}</span>
          <span class="spot-empty-txt">Open</span>
        </div>
      `;
    }).join('');

    sections.push(`
      <section class="pdf-page">
        <div class="page-header">
          <div>
            <div class="kicker">GRAND HARBOR MASTER FLOOR PLAN • 3-3-4-4 STAGGERED (14 TABLES)</div>
            <h1>${escapeHtml(eventTitle)}</h1>
            <div class="sub">${escapeHtml(eventDate)} • ${escapeHtml(venueName)}</div>
          </div>
          <div class="header-stats">
            <div class="stat-pill"><strong>${activeTables.length}</strong> Tables</div>
            <div class="stat-pill"><strong>${totalAttending}</strong> Confirmed Seated</div>
            <div class="stat-pill"><strong>${Math.max(0, totalCapacity - totalAttending)}</strong> Buffer Seats</div>
          </div>
        </div>

        <div class="legend-bar">
          <span><i class="dot" style="background:#881337"></i> VIP Family</span>
          <span><i class="dot" style="background:#b45309"></i> Extended Relatives</span>
          <span><i class="dot" style="background:#047857"></i> Friends</span>
          <span><i class="dot" style="background:#44403c"></i> General Banquet</span>
        </div>

        <div class="ballroom">
          <div class="door-d">DOOR D (Changing Rm)</div>
          <div class="kitchen-1"><strong>KITCHEN EXIT 1</strong><span>Waiter Lane</span></div>
          <div class="tv tv1">TV 1</div>
          <div class="wc">WC</div>
          <div class="tv tv2">TV 2</div>
          <div class="cake">CAKE</div>
          <div class="sweetheart-wrap">
            <div class="door-c">Door C (Covered)</div>
            <div class="sweetheart">SWEETHEART</div>
            <div class="drape-note">8'×10' Drape + Gold Swags</div>
          </div>

          <div class="fish-tanks"><span>5 LIVE FISH TANKS</span></div>
          <div class="kitchen-2"><strong>KITCHEN EXIT 2</strong><span>&amp; Waiter Prep</span></div>

          <div class="dj-booth"><strong>DJ ALLEN</strong><span>← Faces Crowd</span></div>
          <div class="dance-floor">
            <strong>20' × 20' ALL WHITE</strong>
            <div class="df-red">DANCE FLOOR</div>
            <span>(400 sq ft)</span>
            <div class="led-screen"><span>16' LED SCREEN</span></div>
          </div>
          <div class="door-e-note">Open Door E →</div>
          <div class="hall-e"><span>DINING HALL E (Open For Business)</span></div>

          <div class="mobile-bar-wrap">
            <div class="bar-box">
              <div class="spill">6'×8' Spill Mat ↑</div>
              <div class="bar-label">MOBILE BAR</div>
            </div>
            <div class="marble-wall">MARBLE WALL (TV / 囍)</div>
          </div>

          ${circlesHtml}
        </div>

        <div class="foyer-strip">
          <div class="room-box"><strong>PRIVATE ROOM A (Door A)</strong><span>Wine Wall Glass • Open Biz</span></div>
          <div class="foyer-box">
            <div class="entries"><span>↑ L-ENTRY</span><span>↑ R-ENTRY</span></div>
            <div class="foyer-items">
              <span class="fi-pink">1. Wine Backdrop + KRUU</span>
              <span class="fi-red">2. Welcome Desk</span>
              <span class="fi-white">3. 24"×36" Sign</span>
            </div>
            <div class="foyer-caption">↑ NARROW FOYER</div>
          </div>
          <div class="room-box"><strong>PRIVATE ROOM B (Door B)</strong><span>Next to Foyer Peony Wall • Open For Business</span></div>
        </div>
      </section>
    `);
  }

  // =========================================================================
  // SECTION 2: TABLE-BY-TABLE BANQUET ROSTER CARDS
  // =========================================================================
  if (options.includeTableRosters) {
    const cardsHtml = activeTables.map((table) => {
      const guests = getAttendingGuests(table);
      const colors = getTagColors(table.hierarchy_tag);
      const guestRows = guests.length > 0
        ? guests.map((g, idx) => {
            const fullName = `${g.first_name} ${g.last_name || ''}`.trim();
            const diet = [
              ...(g.dietary_restrictions || []),
              ...(g.dietary_notes ? [g.dietary_notes] : [])
            ].filter(Boolean);
            return `
              <li class="roster-row">
                <span class="seat-num">${idx + 1}.</span>
                <span class="guest-name">${escapeHtml(fullName)}</span>
                ${diet.length > 0 ? `<span class="diet-badge">⚠ ${escapeHtml(diet.join(', '))}</span>` : ''}
              </li>
            `;
          }).join('')
        : `<li class="roster-empty">No confirmed guests assigned</li>`;

      return `
        <div class="roster-card">
          <div class="roster-card-head" style="border-left: 4px solid ${colors.bg};">
            <div>
              <span class="ban-badge" style="background:${colors.bg};color:#fff;">Bàn ${table.table_number}</span>
              <span class="roster-title">${escapeHtml(table.name)}</span>
            </div>
            <span class="roster-cap">${guests.length}/${table.capacity || 10}</span>
          </div>
          <ol class="roster-list">${guestRows}</ol>
        </div>
      `;
    }).join('');

    sections.push(`
      <section class="pdf-page">
        <div class="page-header">
          <div>
            <div class="kicker">TABLE-BY-TABLE BANQUET ROSTER &amp; DIETARY CHECKLIST</div>
            <h1>Confirmed Seating Assignments (${totalAttending} Guests)</h1>
            <div class="sub">${escapeHtml(eventDate)} • Grand Harbor Restaurant (10-Top Round Tables)</div>
          </div>
          <div class="header-stats">
            <div class="stat-pill"><strong>${activeTables.length}</strong> Active Tables</div>
          </div>
        </div>
        <div class="roster-grid">${cardsHtml}</div>
      </section>
    `);
  }

  // =========================================================================
  // SECTION 3: ALPHABETICAL GREETER CHECK-IN DIRECTORY (A–Z)
  // =========================================================================
  if (options.includeGreeterDirectory) {
    const allSeated: Array<{ name: string; tableNumber: number; tableName: string; diet: string }> = [];
    for (const t of activeTables) {
      for (const g of getAttendingGuests(t)) {
        const name = `${g.first_name} ${g.last_name || ''}`.trim();
        const diet = [
          ...(g.dietary_restrictions || []),
          ...(g.dietary_notes ? [g.dietary_notes] : [])
        ].filter(Boolean).join(', ');
        allSeated.push({
          name,
          tableNumber: t.table_number,
          tableName: shortTableLabel(t.name),
          diet
        });
      }
    }

    allSeated.sort((a, b) => a.name.localeCompare(b.name, 'vi', { sensitivity: 'base' }));

    const rowsHtml = allSeated.map((row) => `
      <tr>
        <td class="col-name">${escapeHtml(row.name)}</td>
        <td class="col-ban"><strong>Bàn ${row.tableNumber}</strong></td>
        <td class="col-group">${escapeHtml(row.tableName)}</td>
        <td class="col-diet">${row.diet ? `<span class="diet-badge">⚠ ${escapeHtml(row.diet)}</span>` : '—'}</td>
      </tr>
    `).join('');

    sections.push(`
      <section class="pdf-page">
        <div class="page-header">
          <div>
            <div class="kicker">WELCOME DESK • ALPHABETICAL GREETER DIRECTORY (A–Z)</div>
            <h1>Guest Table Lookup Sheet</h1>
            <div class="sub">Print 2 copies for Welcome Desk Greeters at the Narrow Foyer • ${allSeated.length} Confirmed Guests</div>
          </div>
        </div>
        <div class="directory-columns">
          <table class="dir-table">
            <thead>
              <tr>
                <th>Guest Name</th>
                <th>Table</th>
                <th>Group</th>
                <th>Dietary</th>
              </tr>
            </thead>
            <tbody>${rowsHtml}</tbody>
          </table>
        </div>
      </section>
    `);
  }

  // =========================================================================
  // SECTION 4: CHÀO BÀN TOASTING ROUTE & HENNESSY XO PACING SHEET
  // =========================================================================
  if (options.includeChaoBanRoute) {
    const routeRows = activeTables.map((t, idx) => {
      const guests = getAttendingGuests(t);
      const preview = guests.map((g) => `${g.first_name} ${g.last_name || ''}`.trim()).slice(0, 5).join(', ')
        + (guests.length > 5 ? ` (+${guests.length - 5} more)` : '');
      const colors = getTagColors(t.hierarchy_tag);
      return `
        <tr>
          <td class="cb-step">#${idx + 1}</td>
          <td class="cb-ban"><span class="ban-badge" style="background:${colors.bg};color:#fff;">Bàn ${t.table_number}</span></td>
          <td class="cb-name"><strong>${escapeHtml(t.name)}</strong><div class="cb-preview">${escapeHtml(preview)}</div></td>
          <td class="cb-count">${guests.length} guests</td>
          <td class="cb-check">☐ Toast &nbsp; ☐ Photo</td>
        </tr>
      `;
    }).join('');

    sections.push(`
      <section class="pdf-page">
        <div class="page-header">
          <div>
            <div class="kicker">CHÀO BÀN (TABLE TOASTING) PROCESSION &amp; PACING SHEET</div>
            <h1>Walking Route &amp; Hennessy XO Allocation</h1>
            <div class="sub">Est. ~4–5 mins / table (~${activeTables.length * 4}–${activeTables.length * 5} mins total) • Entourage: Couple + Parents + Best Man (Cognac) + Maid of Honor (Red Envelope Pouch) + Photographer</div>
          </div>
        </div>
        <table class="cb-table">
          <thead>
            <tr>
              <th>Stop</th>
              <th>Table</th>
              <th>Group &amp; Key Guests</th>
              <th>Headcount</th>
              <th>Checklist</th>
            </tr>
          </thead>
          <tbody>${routeRows}</tbody>
        </table>
      </section>
    `);
  }

  if (sections.length === 0) return;

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>Grand Harbor Seating Chart — ${escapeHtml(eventTitle)}</title>
  <style>
    @page {
      size: letter landscape;
      margin: 0.35in;
    }
    * {
      box-sizing: border-box;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }
    body {
      margin: 0;
      padding: 0;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
      color: #1c1917;
      background: #f5f5f4;
    }
    .print-toolbar {
      position: sticky;
      top: 0;
      z-index: 100;
      background: #1c1917;
      color: #fef3c7;
      padding: 12px 24px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      border-bottom: 2px solid #d4af37;
    }
    .print-toolbar h2 {
      margin: 0;
      font-size: 14px;
      font-weight: 700;
    }
    .print-toolbar p {
      margin: 2px 0 0;
      font-size: 11px;
      color: #d6d3d1;
    }
    .tb-actions {
      display: flex;
      gap: 10px;
    }
    .tb-btn {
      padding: 8px 16px;
      border-radius: 8px;
      font-size: 12px;
      font-weight: 700;
      cursor: pointer;
      border: none;
    }
    .tb-primary {
      background: #9f1239;
      color: #ffffff;
      border: 1px solid #d4af37;
    }
    .tb-secondary {
      background: #44403c;
      color: #ffffff;
    }
    .pdf-page {
      width: 10.3in;
      margin: 18px auto;
      background: #ffffff;
      padding: 0.25in 0.3in;
      border-radius: 8px;
      box-shadow: 0 2px 10px rgba(0,0,0,0.08);
      page-break-after: always;
    }
    .pdf-page:last-child {
      page-break-after: auto;
    }
    @media print {
      body { background: #ffffff; }
      .print-toolbar { display: none !important; }
      .pdf-page {
        width: 100%;
        margin: 0;
        padding: 0;
        border-radius: 0;
        box-shadow: none;
      }
    }
    .page-header {
      display: flex;
      justify-content: space-between;
      align-items: flex-end;
      border-bottom: 2.5px solid #881337;
      padding-bottom: 8px;
      margin-bottom: 10px;
    }
    .kicker {
      font-size: 9px;
      font-weight: 800;
      letter-spacing: 0.08em;
      color: #881337;
      text-transform: uppercase;
    }
    .page-header h1 {
      margin: 2px 0;
      font-size: 18px;
      font-family: Georgia, serif;
      color: #1c1917;
    }
    .page-header .sub {
      font-size: 10px;
      color: #57534e;
    }
    .header-stats {
      display: flex;
      gap: 6px;
    }
    .stat-pill {
      padding: 4px 10px;
      border-radius: 999px;
      background: #fef3c7;
      border: 1px solid #f59e0b;
      font-size: 10px;
      color: #78350f;
    }
    .legend-bar {
      display: flex;
      gap: 16px;
      font-size: 10px;
      font-weight: 600;
      color: #44403c;
      margin-bottom: 8px;
    }
    .legend-bar .dot {
      display: inline-block;
      width: 9px;
      height: 9px;
      border-radius: 50%;
      margin-right: 4px;
      vertical-align: middle;
    }

    /* FLOORPLAN STYLES */
    .ballroom {
      position: relative;
      width: 100%;
      height: 5.15in;
      background: #fafaf9;
      border: 2px solid #1c1917;
      border-radius: 8px;
    }
    .door-d {
      position: absolute;
      top: -10px;
      left: 64%;
      padding: 2px 8px;
      background: #ffe4e6;
      border: 1px solid #e11d48;
      color: #881337;
      font-size: 8px;
      font-weight: 800;
      border-radius: 4px;
    }
    .kitchen-1 {
      position: absolute; top: 6px; left: 6px; width: 10.5%; height: 11%;
      background: #fffbeb; border: 1px solid #d97706; border-radius: 4px;
      display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center;
      font-size: 7.5px; color: #78350f;
    }
    .kitchen-2 {
      position: absolute; bottom: 6px; left: 6px; width: 10.5%; height: 12%;
      background: #fffbeb; border: 1px solid #d97706; border-radius: 4px;
      display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center;
      font-size: 7.5px; color: #78350f;
    }
    .tv {
      position: absolute; top: 4px; padding: 2px 8px;
      background: #1c1917; color: #fff; font-size: 8px; font-weight: 700; border-radius: 2px;
    }
    .tv1 { left: 13%; }
    .tv2 { left: 38%; }
    .wc {
      position: absolute; top: 4px; left: 20%; padding: 3px 10px;
      background: #e0f2fe; border: 1px solid #0284c7; color: #0c4a6e; font-size: 9px; font-weight: 800; border-radius: 2px;
    }
    .cake {
      position: absolute; top: 20px; left: 46%; padding: 3px 7px;
      background: #fde68a; border: 1px solid #b45309; color: #78350f; font-size: 8px; font-weight: 800; border-radius: 2px;
    }
    .sweetheart-wrap {
      position: absolute; top: 5px; left: 53%; width: 16%; text-align: center;
    }
    .door-c {
      display: inline-block; padding: 1px 6px; background: #ffe4e6; border: 1px solid #fda4af;
      color: #9f1239; font-size: 7px; font-weight: 700; border-radius: 3px 3px 0 0;
    }
    .sweetheart {
      padding: 5px 6px; background: #881337; border: 2px solid #d4af37; color: #fde68a;
      font-size: 9px; font-weight: 800; border-radius: 4px;
    }
    .drape-note { font-size: 7px; color: #881337; font-weight: 600; margin-top: 2px; }
    .fish-tanks {
      position: absolute; left: 6px; top: 20%; height: 50%; width: 5.2%;
      background: #e0f2fe; border: 1px solid #0284c7; border-radius: 4px;
      display: flex; align-items: center; justify-content: center;
    }
    .fish-tanks span {
      transform: rotate(-90deg); white-space: nowrap; font-size: 8px; font-weight: 800; color: #0c4a6e;
    }
    .dj-booth {
      position: absolute; top: 9%; right: 12%; width: 10%; padding: 6px 4px;
      background: #eef2ff; border: 1px solid #6366f1; border-radius: 4px; text-align: center;
      font-size: 8.5px; color: #312e81; display: flex; flex-direction: column;
    }
    .dj-booth span { font-size: 7px; color: #4338ca; }
    .dance-floor {
      position: absolute; top: 25%; right: 12.5%; width: 19.5%; height: 39%;
      background: #ffffff; border: 2px dashed #d97706; border-radius: 6px;
      display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center;
      font-size: 10px; color: #1c1917;
    }
    .df-red { color: #881337; font-weight: 800; margin-top: 2px; }
    .dance-floor span { font-size: 8px; color: #57534e; }
    .led-screen {
      position: absolute; right: -8px; top: 6px; bottom: 6px; width: 10px;
      background: #1c1917; border: 1px solid #f59e0b; border-radius: 2px;
      display: flex; align-items: center; justify-content: center;
    }
    .led-screen span {
      transform: rotate(-90deg); white-space: nowrap; font-size: 6.5px; font-weight: 700; color: #fcd34d;
    }
    .door-e-note {
      position: absolute; top: 68%; right: 12.5%; font-size: 8px; font-weight: 700; color: #065f46;
    }
    .hall-e {
      position: absolute; top: 10px; bottom: 42px; right: 6px; width: 8.2%;
      background: #d1fae5; border: 1px solid #059669; border-radius: 4px;
      display: flex; align-items: center; justify-content: center;
    }
    .hall-e span {
      transform: rotate(90deg); white-space: nowrap; font-size: 8px; font-weight: 800; color: #064e3b;
    }
    .mobile-bar-wrap {
      position: absolute; bottom: 4px; left: 36%; width: 15%; text-align: center;
    }
    .bar-box {
      padding: 4px; background: #f0fdfa; border: 1px solid #0d9488; border-radius: 4px;
    }
    .spill { font-size: 7px; color: #0f766e; font-weight: 600; }
    .bar-label {
      margin-top: 2px; padding: 2px; background: #115e59; color: #fff; font-size: 8px; font-weight: 800; border-radius: 2px;
    }
    .marble-wall {
      margin-top: 2px; padding: 2px 4px; background: #292524; color: #fde68a; font-size: 7px; font-weight: 700; border-radius: 2px;
    }
    .spot-circle {
      position: absolute;
      width: 82px;
      height: 82px;
      transform: translate(-50%, -50%);
      border-radius: 50%;
      border-width: 2.5px;
      border-style: solid;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      text-align: center;
      padding: 4px;
    }
    .spot-circle.empty {
      background: #fffbeb;
      border: 2px dashed #d97706;
      color: #57534e;
    }
    .spot-circle.vip-empty {
      background: #fff1f2;
      border-color: #be123c;
    }
    .spot-pill {
      padding: 1px 6px;
      border-radius: 999px;
      background: rgba(0,0,0,0.35);
      color: #fde68a;
      font-size: 8px;
      font-weight: 800;
      margin-bottom: 2px;
    }
    .spot-name {
      font-size: 8.5px;
      font-weight: 700;
      line-height: 1.1;
      max-height: 22px;
      overflow: hidden;
    }
    .spot-count {
      font-size: 8px;
      font-weight: 800;
      opacity: 0.92;
      margin-top: 1px;
    }
    .spot-pill-empty {
      padding: 1px 6px; border-radius: 999px; background: #44403c; color: #fff; font-size: 8px; font-weight: 800;
    }
    .spot-empty-txt { font-size: 8px; margin-top: 2px; }
    .foyer-strip {
      display: grid;
      grid-template-columns: 3fr 5fr 4fr;
      gap: 8px;
      margin-top: 8px;
      text-align: center;
    }
    .room-box {
      padding: 8px 6px; background: #ecfdf5; border: 1px solid #10b981; border-radius: 6px;
      display: flex; flex-direction: column; justify-content: center; font-size: 8.5px; color: #064e3b;
    }
    .room-box span { font-size: 7px; color: #047857; margin-top: 2px; }
    .foyer-box {
      padding: 6px; background: #fffbeb; border: 1px solid #f59e0b; border-radius: 6px;
    }
    .entries {
      display: flex; justify-content: space-around; font-size: 7.5px; font-weight: 800; color: #881337; margin-bottom: 4px;
    }
    .foyer-items { display: flex; justify-content: center; gap: 6px; font-size: 7.5px; font-weight: 700; }
    .fi-pink { padding: 2px 5px; background: #ffe4e6; border: 1px solid #fda4af; border-radius: 3px; }
    .fi-red { padding: 2px 5px; background: #881337; color: #fde68a; border-radius: 3px; }
    .fi-white { padding: 2px 5px; background: #fff; border: 1px solid #a8a29e; border-radius: 3px; }
    .foyer-caption { font-size: 7px; font-weight: 700; color: #92400e; margin-top: 3px; }

    /* ROSTER CARDS */
    .roster-grid {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 10px;
    }
    .roster-card {
      border: 1px solid #d6d3d1;
      border-radius: 8px;
      padding: 8px 10px;
      background: #ffffff;
      break-inside: avoid;
      page-break-inside: avoid;
    }
    .roster-card-head {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding-left: 8px;
      margin-bottom: 6px;
      padding-bottom: 5px;
      border-bottom: 1px solid #e7e5e4;
    }
    .ban-badge {
      display: inline-block;
      padding: 2px 6px;
      border-radius: 4px;
      font-size: 9px;
      font-weight: 800;
      margin-right: 5px;
    }
    .roster-title {
      font-size: 11px;
      font-weight: 700;
      font-family: Georgia, serif;
      color: #1c1917;
    }
    .roster-cap {
      font-size: 10px;
      font-weight: 800;
      color: #57534e;
    }
    .roster-list {
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .roster-row {
      display: flex;
      align-items: center;
      gap: 4px;
      font-size: 9.5px;
      padding: 2px 0;
      border-bottom: 1px dotted #f5f5f4;
    }
    .seat-num { color: #78716c; font-weight: 700; min-width: 16px; }
    .guest-name { font-weight: 600; color: #1c1917; flex: 1; }
    .diet-badge {
      font-size: 8px;
      font-weight: 700;
      padding: 1px 4px;
      border-radius: 4px;
      background: #fef3c7;
      border: 1px solid #f59e0b;
      color: #92400e;
    }
    .roster-empty { font-size: 9px; color: #a8a29e; font-style: italic; }

    /* ALPHABETICAL GREETER DIRECTORY */
    .directory-columns {
      column-count: 2;
      column-gap: 20px;
    }
    .dir-table {
      width: 100%;
      border-collapse: collapse;
      font-size: 9.5px;
    }
    .dir-table th {
      text-align: left;
      background: #f5f5f4;
      padding: 4px 6px;
      border-bottom: 1.5px solid #a8a29e;
      font-size: 8.5px;
      text-transform: uppercase;
      color: #57534e;
    }
    .dir-table td {
      padding: 3px 6px;
      border-bottom: 1px solid #e7e5e4;
    }
    .col-name { font-weight: 600; }
    .col-ban { color: #881337; white-space: nowrap; }
    .col-group { color: #57534e; }

    /* CHAO BAN ROUTE TABLE */
    .cb-table {
      width: 100%;
      border-collapse: collapse;
      font-size: 10.5px;
    }
    .cb-table th {
      text-align: left;
      background: #1c1917;
      color: #fde68a;
      padding: 7px 10px;
      font-size: 9.5px;
      text-transform: uppercase;
    }
    .cb-table td {
      padding: 7px 10px;
      border-bottom: 1px solid #e7e5e4;
      vertical-align: middle;
    }
    .cb-step { font-weight: 800; color: #78716c; width: 48px; }
    .cb-ban { width: 85px; }
    .cb-preview { font-size: 9px; color: #57534e; margin-top: 2px; }
    .cb-count { font-weight: 700; width: 85px; }
    .cb-check { font-weight: 600; color: #44403c; width: 130px; white-space: nowrap; }
  </style>
</head>
<body>
  <div class="print-toolbar">
    <div>
      <h2>Printable Seating Chart PDF — ${escapeHtml(eventTitle)}</h2>
      <p>In the print dialog, select <strong>Destination → Save as PDF</strong> (Landscape, Background graphics ON) to download your PDF file.</p>
    </div>
    <div class="tb-actions">
      <button class="tb-btn tb-primary" onclick="window.print()">Save as PDF / Print</button>
      <button class="tb-btn tb-secondary" onclick="window.close()">Close</button>
    </div>
  </div>
  ${sections.join('\n')}
  <script>
    window.addEventListener('load', function() {
      setTimeout(function() { window.print(); }, 350);
    });
  </script>
</body>
</html>`;

  const printWin = window.open('', '_blank', 'width=1200,height=860');
  if (!printWin) {
    alert('Pop-up blocked! Please allow pop-ups for wedding.au-tomato.com to open the PDF export preview.');
    return;
  }
  printWin.document.open();
  printWin.document.write(html);
  printWin.document.close();
}
