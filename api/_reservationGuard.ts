import type { DatabaseClient } from './_db.ts';

// Confirmed bookings and active temporary allocations share a room and date.
// A temporary allocation may mirror its own booking, but no other confirmed
// reservation may overlap. Pending requests intentionally do not reserve.
export const sqliteReservationGuardSql = `
  CREATE INDEX IF NOT EXISTS idx_booking_reservation_guard ON bookings (room_id, date, status, start_time, end_time);
  CREATE INDEX IF NOT EXISTS idx_temporary_reservation_guard ON temporary_room_allocations (room_id, approved_date, status, start_time, end_time);
  CREATE TRIGGER IF NOT EXISTS guard_booking_reservation_insert
  BEFORE INSERT ON bookings WHEN NEW.status = 'Approved' AND NEW.room_id IS NOT NULL
  BEGIN
    SELECT CASE WHEN NEW.date IS NULL OR NEW.start_time IS NULL OR NEW.end_time IS NULL OR NEW.start_time >= NEW.end_time THEN RAISE(ABORT, 'A confirmed reservation requires a valid date and time window.') END;
    SELECT CASE WHEN EXISTS (SELECT 1 FROM bookings b WHERE b.status = 'Approved' AND b.room_id = NEW.room_id AND b.date = NEW.date AND b.start_time < NEW.end_time AND b.end_time > NEW.start_time)
      OR EXISTS (SELECT 1 FROM temporary_room_allocations t WHERE t.status IN ('Upcoming', 'Active') AND t.room_id = NEW.room_id AND t.approved_date = NEW.date AND t.start_time < NEW.end_time AND t.end_time > NEW.start_time AND t.booking_id != NEW.id)
      THEN RAISE(ABORT, 'Room already has a confirmed reservation for this time.') END;
  END;
  CREATE TRIGGER IF NOT EXISTS guard_booking_reservation_update
  BEFORE UPDATE OF status, room_id, date, start_time, end_time ON bookings WHEN NEW.status = 'Approved' AND NEW.room_id IS NOT NULL
  BEGIN
    SELECT CASE WHEN NEW.date IS NULL OR NEW.start_time IS NULL OR NEW.end_time IS NULL OR NEW.start_time >= NEW.end_time THEN RAISE(ABORT, 'A confirmed reservation requires a valid date and time window.') END;
    SELECT CASE WHEN EXISTS (SELECT 1 FROM bookings b WHERE b.id != NEW.id AND b.status = 'Approved' AND b.room_id = NEW.room_id AND b.date = NEW.date AND b.start_time < NEW.end_time AND b.end_time > NEW.start_time)
      OR EXISTS (SELECT 1 FROM temporary_room_allocations t WHERE t.status IN ('Upcoming', 'Active') AND t.room_id = NEW.room_id AND t.approved_date = NEW.date AND t.start_time < NEW.end_time AND t.end_time > NEW.start_time AND t.booking_id != NEW.id)
      THEN RAISE(ABORT, 'Room already has a confirmed reservation for this time.') END;
  END;
  CREATE TRIGGER IF NOT EXISTS guard_temporary_reservation_insert
  BEFORE INSERT ON temporary_room_allocations WHEN NEW.status IN ('Upcoming', 'Active')
  BEGIN
    SELECT CASE WHEN NEW.approved_date IS NULL OR NEW.start_time IS NULL OR NEW.end_time IS NULL OR NEW.start_time >= NEW.end_time THEN RAISE(ABORT, 'A confirmed reservation requires a valid date and time window.') END;
    SELECT CASE WHEN EXISTS (SELECT 1 FROM bookings b WHERE b.id != NEW.booking_id AND b.status = 'Approved' AND b.room_id = NEW.room_id AND b.date = NEW.approved_date AND b.start_time < NEW.end_time AND b.end_time > NEW.start_time)
      OR EXISTS (SELECT 1 FROM temporary_room_allocations t WHERE t.status IN ('Upcoming', 'Active') AND t.room_id = NEW.room_id AND t.approved_date = NEW.approved_date AND t.start_time < NEW.end_time AND t.end_time > NEW.start_time AND t.booking_id != NEW.booking_id)
      THEN RAISE(ABORT, 'Room already has a confirmed reservation for this time.') END;
  END;
  CREATE TRIGGER IF NOT EXISTS guard_temporary_reservation_update
  BEFORE UPDATE OF status, room_id, approved_date, start_time, end_time, booking_id ON temporary_room_allocations WHEN NEW.status IN ('Upcoming', 'Active') AND NOT (COALESCE(OLD.status, '') IN ('Upcoming', 'Active') AND OLD.room_id IS NEW.room_id AND OLD.approved_date IS NEW.approved_date AND OLD.start_time IS NEW.start_time AND OLD.end_time IS NEW.end_time AND OLD.booking_id IS NEW.booking_id)
  BEGIN
    SELECT CASE WHEN NEW.approved_date IS NULL OR NEW.start_time IS NULL OR NEW.end_time IS NULL OR NEW.start_time >= NEW.end_time THEN RAISE(ABORT, 'A confirmed reservation requires a valid date and time window.') END;
    SELECT CASE WHEN EXISTS (SELECT 1 FROM bookings b WHERE b.id != NEW.booking_id AND b.status = 'Approved' AND b.room_id = NEW.room_id AND b.date = NEW.approved_date AND b.start_time < NEW.end_time AND b.end_time > NEW.start_time)
      OR EXISTS (SELECT 1 FROM temporary_room_allocations t WHERE t.id != NEW.id AND t.status IN ('Upcoming', 'Active') AND t.room_id = NEW.room_id AND t.approved_date = NEW.approved_date AND t.start_time < NEW.end_time AND t.end_time > NEW.start_time AND t.booking_id != NEW.booking_id)
      THEN RAISE(ABORT, 'Room already has a confirmed reservation for this time.') END;
  END;
`;

export const postgresReservationGuardSql = `
  CREATE INDEX IF NOT EXISTS idx_booking_reservation_guard ON bookings (room_id, date, status, start_time, end_time);
  CREATE INDEX IF NOT EXISTS idx_temporary_reservation_guard ON temporary_room_allocations (room_id, approved_date, status, start_time, end_time);
  CREATE OR REPLACE FUNCTION smart_campus_guard_reservation() RETURNS trigger LANGUAGE plpgsql AS $$
  DECLARE target_date text; owner_booking_id integer;
  BEGIN
    IF TG_TABLE_NAME = 'bookings' THEN
      IF NEW.status IS DISTINCT FROM 'Approved' OR NEW.room_id IS NULL THEN RETURN NEW; END IF;
      target_date := NEW.date::text;
      owner_booking_id := NEW.id;
    ELSE
      IF NEW.status NOT IN ('Upcoming', 'Active') OR NEW.status IS NULL THEN RETURN NEW; END IF;
      IF TG_OP = 'UPDATE' AND OLD.status IN ('Upcoming', 'Active') AND OLD.room_id IS NOT DISTINCT FROM NEW.room_id AND OLD.approved_date IS NOT DISTINCT FROM NEW.approved_date AND OLD.start_time IS NOT DISTINCT FROM NEW.start_time AND OLD.end_time IS NOT DISTINCT FROM NEW.end_time AND OLD.booking_id IS NOT DISTINCT FROM NEW.booking_id THEN RETURN NEW; END IF;
      target_date := NEW.approved_date::text;
      owner_booking_id := NEW.booking_id;
    END IF;
    IF target_date IS NULL OR NEW.start_time IS NULL OR NEW.end_time IS NULL OR NEW.start_time >= NEW.end_time THEN
      RAISE EXCEPTION 'A confirmed reservation requires a valid date and time window.' USING ERRCODE = '23514';
    END IF;
    PERFORM id FROM rooms WHERE id = NEW.room_id FOR UPDATE;
    IF EXISTS (SELECT 1 FROM bookings b WHERE b.status = 'Approved' AND b.room_id = NEW.room_id AND b.date::text = target_date AND b.id IS DISTINCT FROM owner_booking_id AND b.start_time < NEW.end_time AND b.end_time > NEW.start_time)
      OR EXISTS (SELECT 1 FROM temporary_room_allocations t WHERE t.status IN ('Upcoming', 'Active') AND t.room_id = NEW.room_id AND t.approved_date::text = target_date AND t.booking_id IS DISTINCT FROM owner_booking_id AND t.start_time < NEW.end_time AND t.end_time > NEW.start_time) THEN
      RAISE EXCEPTION 'Room already has a confirmed reservation for this time.' USING ERRCODE = '23514';
    END IF;
    RETURN NEW;
  END;
  $$;
  DROP TRIGGER IF EXISTS smart_campus_booking_guard ON bookings;
  CREATE TRIGGER smart_campus_booking_guard BEFORE INSERT OR UPDATE OF status, room_id, date, start_time, end_time ON bookings FOR EACH ROW EXECUTE FUNCTION smart_campus_guard_reservation();
  DROP TRIGGER IF EXISTS smart_campus_temporary_guard ON temporary_room_allocations;
  CREATE TRIGGER smart_campus_temporary_guard BEFORE INSERT OR UPDATE OF status, room_id, approved_date, start_time, end_time, booking_id ON temporary_room_allocations FOR EACH ROW EXECUTE FUNCTION smart_campus_guard_reservation();
`;

export const ensureReservationGuard = async (db: DatabaseClient) => {
  if (db.dialect === 'sqlite') {
    await db.exec(sqliteReservationGuardSql);
    return;
  }
  const isInstalled = async (client: DatabaseClient) => {
    const row = await client.prepare(`SELECT COUNT(*) AS count FROM pg_trigger WHERE NOT tgisinternal AND (
      (tgname = 'smart_campus_booking_guard' AND tgrelid = 'bookings'::regclass) OR
      (tgname = 'smart_campus_temporary_guard' AND tgrelid = 'temporary_room_allocations'::regclass)
    )`).get();
    return Number(row?.count) === 2;
  };
  if (await isInstalled(db)) return;
  await db.transaction(async tx => {
    // Serializes installation across concurrently starting serverless instances.
    await tx.exec('SELECT pg_advisory_xact_lock(714215403)');
    if (await isInstalled(tx)) return;
    await tx.exec(postgresReservationGuardSql);
  });
};
