export const isPastCampusWindow = (date: string, time: string, now: { date: string; time: string }) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date || '') || !/^([01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/.test(time || '')) return true;
  return date < now.date || (date === now.date && time.slice(0, 5) < now.time);
};

// PostgreSQL DATE values can arrive as local-midnight Date objects. Preserve
// the calendar date instead of converting it to UTC and shifting a day.
export const assignmentCalendarDate = (value: unknown) => {
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, '0')}-${String(value.getDate()).padStart(2, '0')}`;
  }
  const match = /^(\d{4}-\d{2}-\d{2})/.exec(String(value || '').trim());
  return match?.[1] || '';
};

export const allocationDatePredicates = (dialect: 'postgres' | 'sqlite') => dialect === 'postgres'
  ? { start: 'start_date IS NULL OR start_date <= ?', end: 'end_date IS NULL OR end_date >= ?' }
  : { start: "start_date IS NULL OR start_date = '' OR start_date <= ?", end: "end_date IS NULL OR end_date = '' OR end_date >= ?" };

export const getRecordedBusySlots = (rangeStart: string, rangeEnd: string, intervals: Array<{ start_time?: string | null; end_time?: string | null; type: string }>) => {
  const parse = (value?: string | null) => {
    const match = /^(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(value || '');
    if (!match || +match[1] > 23 || +match[2] > 59 || +(match[3] || 0) > 59) return null;
    return +match[1] * 3600 + +match[2] * 60 + +(match[3] || 0);
  };
  const format = (seconds: number) => `${String(Math.floor(seconds / 3600)).padStart(2, '0')}:${String(Math.floor(seconds % 3600 / 60)).padStart(2, '0')}${seconds % 60 ? `:${String(seconds % 60).padStart(2, '0')}` : ''}`;
  const rangeFrom = parse(rangeStart), rangeTo = parse(rangeEnd);
  if (rangeFrom == null || rangeTo == null || rangeFrom >= rangeTo) return null;
  const result: Array<{ startTime: string; endTime: string; type: string }> = [];
  for (const item of intervals) {
    const from = parse(item.start_time), to = parse(item.end_time);
    if (from == null || to == null || from >= to) return null;
    if (from < rangeTo && to > rangeFrom) result.push({ startTime: format(Math.max(from, rangeFrom)), endTime: format(Math.min(to, rangeTo)), type: item.type });
  }
  return result.sort((a, b) => a.startTime.localeCompare(b.startTime) || a.endTime.localeCompare(b.endTime) || a.type.localeCompare(b.type));
};

// Half-open intervals: an event ending at 10:00 does not block a slot starting at 10:00.
export const findRecordedFreeSlots = (rangeStart: string, rangeEnd: string, intervals: Array<{ start_time?: string | null; end_time?: string | null }>) => {
  const parse = (value: string | null | undefined) => {
    const match = /^(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(value || '');
    if (!match) return null;
    const [, h, m, s = '0'] = match;
    if (+h > 23 || +m > 59 || +s > 59) return null;
    return +h * 3600 + +m * 60 + +s;
  };
  const start = parse(rangeStart), end = parse(rangeEnd);
  if (start == null || end == null || start >= end) return [];
  const busy: Array<{ start: number; end: number }> = [];
  for (const item of intervals) {
    const from = parse(item.start_time), to = parse(item.end_time);
    // Unknown or cross-midnight records cannot safely be described as free.
    if (from == null || to == null || from >= to) return null;
    if (from < end && to > start) busy.push({ start: Math.max(start, from), end: Math.min(end, to) });
  }
  busy.sort((a, b) => a.start - b.start || a.end - b.end);
  const format = (value: number) => {
    const h = Math.floor(value / 3600), m = Math.floor(value % 3600 / 60), s = value % 60;
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}${s ? `:${String(s).padStart(2, '0')}` : ''}`;
  };
  const result: Array<{ startTime: string; endTime: string }> = [];
  let cursor = start;
  for (const item of busy) {
    if (item.start > cursor) result.push({ startTime: format(cursor), endTime: format(item.start) });
    cursor = Math.max(cursor, item.end);
  }
  if (cursor < end) result.push({ startTime: format(cursor), endTime: format(end) });
  return result;
};

export const findNextRecordedWindow = (startTime: string, endTime: string, intervals: Array<{ start_time?: string | null; end_time?: string | null }>) => {
  const toMinutes = (value: string) => { const [hours, minutes] = value.split(':').map(Number); return hours * 60 + minutes; };
  const duration = toMinutes(endTime) - toMinutes(startTime);
  if (!Number.isFinite(duration) || duration <= 0) return null;
  let candidate = toMinutes(startTime);
  const sorted = intervals.filter(item => item.start_time && item.end_time)
    .map(item => ({ start: toMinutes(item.start_time!), end: toMinutes(item.end_time!) }))
    .filter(item => Number.isFinite(item.start) && Number.isFinite(item.end) && item.end > item.start)
    .sort((a, b) => a.start - b.start);
  for (const interval of sorted) {
    if (interval.end <= candidate) continue;
    if (candidate + duration <= interval.start) break;
    candidate = Math.max(candidate, interval.end);
  }
  if (candidate + duration > 1440) return null;
  return `${String(Math.floor(candidate / 60)).padStart(2, '0')}:${String(candidate % 60).padStart(2, '0')}`;
};
