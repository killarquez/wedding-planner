import { NextRequest, NextResponse } from 'next/server';
import { WeddingDB } from '@/lib/db';

export async function GET() {
  try {
    const tables = await WeddingDB.getTablesWithGuests();
    const math = await WeddingDB.getBanquetTableMath();
    return NextResponse.json({ tables, math });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { action, name, hierarchy_tag, capacity, guest_id, table_id } = body;

    // Action: Auto Assign All
    if (action === 'auto_assign') {
      const result = await WeddingDB.autoAssignGuestsByHierarchy();
      const math = await WeddingDB.getBanquetTableMath();
      return NextResponse.json({ success: true, ...result, math });
    }

    // Action: Update 14-table venue layout placements (drag-and-drop floorplan)
    if (action === 'place_tables') {
      const { placements } = body;
      if (!Array.isArray(placements)) {
        return NextResponse.json({ error: 'placements array is required' }, { status: 400 });
      }
      await WeddingDB.updateTablePlacements(placements);
      const tables = await WeddingDB.getTablesWithGuests();
      const math = await WeddingDB.getBanquetTableMath();
      return NextResponse.json({ success: true, tables, math });
    }

    // Action: Unseat all guests (clear all tables to start fresh)
    if (action === 'unseat_all') {
      await WeddingDB.unseatAllGuests();
      const tables = await WeddingDB.getTablesWithGuests();
      const math = await WeddingDB.getBanquetTableMath();
      return NextResponse.json({ success: true, tables, math });
    }

    // Action: Assign single guest
    if (action === 'assign_guest') {
      if (!guest_id) {
        return NextResponse.json({ error: 'guest_id is required' }, { status: 400 });
      }
      await WeddingDB.assignGuestToTable(guest_id, table_id || null);
      const tables = await WeddingDB.getTablesWithGuests();
      const math = await WeddingDB.getBanquetTableMath();
      return NextResponse.json({ success: true, tables, math });
    }

    // Default Action: Create new Table
    const newTable = await WeddingDB.addTable(name, hierarchy_tag || 'general', capacity || 10);
    const tables = await WeddingDB.getTablesWithGuests();
    const math = await WeddingDB.getBanquetTableMath();

    return NextResponse.json({ success: true, table: newTable, tables, math });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const body = await req.json();
    const { id, name, table_number, hierarchy_tag, capacity } = body;
    if (!id) {
      return NextResponse.json({ error: 'Table ID is required' }, { status: 400 });
    }

    const updated = await WeddingDB.updateTable(id, {
      name,
      table_number: table_number !== undefined ? Number(table_number) : undefined,
      hierarchy_tag,
      capacity: capacity !== undefined ? Number(capacity) : undefined
    });
    const tables = await WeddingDB.getTablesWithGuests();
    const math = await WeddingDB.getBanquetTableMath();

    return NextResponse.json({ success: true, table: updated, tables, math });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const id = searchParams.get('id');
    if (!id) {
      return NextResponse.json({ error: 'Table ID is required' }, { status: 400 });
    }

    await WeddingDB.deleteTable(id);
    const tables = await WeddingDB.getTablesWithGuests();
    const math = await WeddingDB.getBanquetTableMath();

    return NextResponse.json({ success: true, tables, math });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
