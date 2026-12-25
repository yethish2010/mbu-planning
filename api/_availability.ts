export const isPastCampusWindow = (date: string, time: string, now: { date: string; time: string }) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date || '') || !/^([01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/.test(time || '')) return true;
  return date < now.date || (date === now.date && time.slice(0, 5) < now.time);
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
