import { UnreadableCalendarFeedError } from './errors/UnreadableCalendarFeedError';

/**
 * Lectura PURA de un calendario iCalendar (RFC 5545), p. ej. la «dirección
 * secreta en formato iCal» de Google Calendar.
 *
 * Contrato de privacidad: del texto solo se extrae CUÁNDO está ocupada la
 * persona. Títulos, lugares, asistentes y descripciones se descartan al
 * analizar y nunca salen de este módulo. No usa Node ni React.
 */

export interface BusyInterval {
  /** Milisegundos desde época (UTC). */
  start: number;
  end: number;
}

export interface PersonalCalendarReading {
  /** Intervalos ocupados dentro de la ventana, ordenados y sin solapes. */
  busy: BusyInterval[];
  /** Ocurrencias ocupadas encontradas en la ventana (antes de fusionar). */
  occurrences: number;
}

export interface PersonalCalendarFeedOptions {
  /** Zona de los eventos «flotantes» y de día completo (por defecto, la del equipo). */
  timeZone?: string;
  /** Sufijo de UID de los eventos que exportó esta app: no cuentan como ocupación ajena. */
  ownEventUidSuffix?: string;
}

const MAX_FEED_CHARACTERS = 5 * 1024 * 1024;
const MAX_EVENTS = 20_000;
const MAX_STEPS_PER_RULE = 40_000;
const MAX_OCCURRENCES = 10_000;
const DAY_MS = 86_400_000;
const WEEKDAYS = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];

interface WallTime {
  year: number;
  month: number; // 1–12
  day: number;
  hour: number;
  minute: number;
  second: number;
}

interface CalendarMoment {
  wall: WallTime;
  /** 'UTC' o una zona IANA. */
  zone: string;
  allDay: boolean;
}

interface RawEvent {
  uid: string;
  start: CalendarMoment | null;
  end: CalendarMoment | null;
  durationMs: number | null;
  rule: Map<string, string> | null;
  excluded: CalendarMoment[];
  recurrenceId: CalendarMoment | null;
  cancelled: boolean;
  transparent: boolean;
}

const formatters = new Map<string, Intl.DateTimeFormat | null>();

function formatterFor(zone: string): Intl.DateTimeFormat | null {
  if (!formatters.has(zone)) {
    try {
      formatters.set(
        zone,
        new Intl.DateTimeFormat('en-US', {
          timeZone: zone,
          hourCycle: 'h23',
          year: 'numeric',
          month: '2-digit',
          day: '2-digit',
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        }),
      );
    } catch {
      formatters.set(zone, null); // zona desconocida (p. ej. nombres de Windows)
    }
  }
  return formatters.get(zone) ?? null;
}

/** Desfase (ms) de la zona respecto a UTC en ese instante. */
function zoneOffset(epoch: number, zone: string): number {
  const formatter = formatterFor(zone);
  if (!formatter) return 0;
  const parts: Record<string, number> = {};
  for (const part of formatter.formatToParts(new Date(epoch))) {
    if (part.type !== 'literal') parts[part.type] = Number(part.value);
  }
  const asUtc = Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, parts.second);
  return asUtc - Math.floor(epoch / 1000) * 1000;
}

function wallToEpoch(wall: WallTime, zone: string): number {
  const guess = Date.UTC(wall.year, wall.month - 1, wall.day, wall.hour, wall.minute, wall.second);
  if (zone === 'UTC') return guess;
  const first = guess - zoneOffset(guess, zone);
  // Segundo paso: cerca de un cambio de hora el desfase del primer intento puede no valer.
  const second = guess - zoneOffset(first, zone);
  return second;
}

function momentToEpoch(moment: CalendarMoment): number {
  return wallToEpoch(moment.wall, moment.zone);
}

function parseMoment(value: string, parameters: Map<string, string>, fallbackZone: string): CalendarMoment | null {
  const match = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})(Z)?)?$/.exec(value.trim());
  if (!match) return null;
  const [, year, month, day, hour, minute, second, utc] = match;
  const wall: WallTime = {
    year: Number(year),
    month: Number(month),
    day: Number(day),
    hour: Number(hour ?? 0),
    minute: Number(minute ?? 0),
    second: Number(second ?? 0),
  };
  if (wall.month < 1 || wall.month > 12 || wall.day < 1 || wall.day > 31 || wall.hour > 23 || wall.minute > 59) {
    return null;
  }
  const allDay = hour === undefined;
  if (utc) return { wall, zone: 'UTC', allDay };
  const declared = parameters.get('TZID');
  const zone = declared && formatterFor(declared) ? declared : fallbackZone;
  return { wall, zone, allDay };
}

function parseDuration(value: string): number | null {
  const match = /^([+-])?P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/.exec(value.trim());
  if (!match) return null;
  const [, sign, weeks, days, hours, minutes, seconds] = match;
  const total =
    Number(weeks ?? 0) * 7 * DAY_MS +
    Number(days ?? 0) * DAY_MS +
    Number(hours ?? 0) * 3_600_000 +
    Number(minutes ?? 0) * 60_000 +
    Number(seconds ?? 0) * 1000;
  return sign === '-' ? null : total;
}

/** Une las líneas plegadas (RFC 5545 §3.1) y separa nombre, parámetros y valor. */
function contentLines(text: string): Array<{ name: string; parameters: Map<string, string>; value: string }> {
  const unfolded = text.replace(/\r\n[ \t]/g, '').replace(/\n[ \t]/g, '');
  const lines: Array<{ name: string; parameters: Map<string, string>; value: string }> = [];
  for (const line of unfolded.split(/\r?\n/)) {
    const colon = line.indexOf(':');
    if (colon <= 0) continue;
    const head = line.slice(0, colon).split(';');
    const parameters = new Map<string, string>();
    for (const parameter of head.slice(1)) {
      const equals = parameter.indexOf('=');
      if (equals > 0) {
        parameters.set(parameter.slice(0, equals).toUpperCase(), parameter.slice(equals + 1).replace(/^"|"$/g, ''));
      }
    }
    lines.push({ name: head[0].toUpperCase(), parameters, value: line.slice(colon + 1) });
  }
  return lines;
}

function parseEvents(text: string, fallbackZone: string): RawEvent[] {
  const events: RawEvent[] = [];
  let current: RawEvent | null = null;
  let depth = 0; // componentes anidados dentro del evento (alarmas)
  for (const line of contentLines(text)) {
    if (line.name === 'BEGIN') {
      if (line.value.toUpperCase() === 'VEVENT' && !current) {
        current = {
          uid: '',
          start: null,
          end: null,
          durationMs: null,
          rule: null,
          excluded: [],
          recurrenceId: null,
          cancelled: false,
          transparent: false,
        };
      } else if (current) depth += 1;
      continue;
    }
    if (line.name === 'END') {
      if (current && depth > 0) depth -= 1;
      else if (current && line.value.toUpperCase() === 'VEVENT') {
        events.push(current);
        current = null;
        if (events.length > MAX_EVENTS) throw new UnreadableCalendarFeedError();
      }
      continue;
    }
    if (!current || depth > 0) continue;
    // Solo se conservan los campos de TIEMPO; el resto (título, lugar…) se ignora.
    switch (line.name) {
      case 'UID':
        current.uid = line.value.trim().slice(0, 512);
        break;
      case 'DTSTART':
        current.start = parseMoment(line.value, line.parameters, fallbackZone);
        break;
      case 'DTEND':
        current.end = parseMoment(line.value, line.parameters, fallbackZone);
        break;
      case 'DURATION':
        current.durationMs = parseDuration(line.value);
        break;
      case 'RRULE': {
        const rule = new Map<string, string>();
        for (const part of line.value.split(';')) {
          const equals = part.indexOf('=');
          if (equals > 0) rule.set(part.slice(0, equals).toUpperCase(), part.slice(equals + 1).toUpperCase());
        }
        current.rule = rule;
        break;
      }
      case 'EXDATE':
        for (const item of line.value.split(',')) {
          const moment = parseMoment(item, line.parameters, fallbackZone);
          if (moment) current.excluded.push(moment);
        }
        break;
      case 'RECURRENCE-ID':
        current.recurrenceId = parseMoment(line.value, line.parameters, fallbackZone);
        break;
      case 'STATUS':
        current.cancelled = line.value.trim().toUpperCase() === 'CANCELLED';
        break;
      case 'TRANSP':
        current.transparent = line.value.trim().toUpperCase() === 'TRANSPARENT';
        break;
      default:
        break;
    }
  }
  return events;
}

function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

function weekdayOf(year: number, month: number, day: number): number {
  return new Date(Date.UTC(year, month - 1, day)).getUTCDay();
}

function addDays(wall: WallTime, days: number): WallTime {
  const date = new Date(Date.UTC(wall.year, wall.month - 1, wall.day + days));
  return { ...wall, year: date.getUTCFullYear(), month: date.getUTCMonth() + 1, day: date.getUTCDate() };
}

const SUPPORTED_RULE_PARTS = new Set(['FREQ', 'INTERVAL', 'COUNT', 'UNTIL', 'BYDAY', 'BYMONTHDAY', 'WKST', 'BYMONTH']);

/**
 * Fechas (en hora de pared) de una serie, en orden. Cubre lo que generan los
 * calendarios habituales: diaria, semanal por días, mensual por día del mes o
 * por «n-ésimo día de la semana» y anual. Una regla con partes no admitidas se
 * reduce a su primera ocurrencia: mejor un aviso de menos que uno falso.
 */
function* seriesDates(start: WallTime, rule: Map<string, string>): Generator<WallTime> {
  const frequency = rule.get('FREQ');
  const interval = Math.max(1, Number(rule.get('INTERVAL') ?? 1) || 1);
  const supported =
    [...rule.keys()].every((part) => SUPPORTED_RULE_PARTS.has(part)) &&
    (!rule.has('BYMONTH') || frequency === 'YEARLY');
  if (!supported || !frequency) {
    yield start;
    return;
  }
  const byDay = (rule.get('BYDAY') ?? '').split(',').filter(Boolean);

  if (frequency === 'DAILY') {
    for (let step = 0; ; step += 1) yield addDays(start, step * interval);
  }

  if (frequency === 'WEEKLY') {
    const wanted = byDay.length > 0 ? byDay.map((day) => WEEKDAYS.indexOf(day.slice(-2))) : [weekdayOf(start.year, start.month, start.day)];
    if (wanted.some((day) => day < 0)) {
      yield start;
      return;
    }
    const weekStart = Math.max(0, WEEKDAYS.indexOf(rule.get('WKST') ?? 'MO'));
    const offset = (weekdayOf(start.year, start.month, start.day) - weekStart + 7) % 7;
    const firstWeek = addDays(start, -offset);
    const ordered = wanted.map((day) => (day - weekStart + 7) % 7).sort((a, b) => a - b);
    for (let week = 0; ; week += 1) {
      for (const day of ordered) {
        if (week === 0 && day < offset) continue; // antes del inicio de la serie
        yield addDays(firstWeek, week * interval * 7 + day);
      }
    }
  }

  if (frequency === 'MONTHLY') {
    const monthDays = (rule.get('BYMONTHDAY') ?? '').split(',').filter(Boolean).map(Number);
    for (let step = 0; ; step += 1) {
      const index = start.year * 12 + (start.month - 1) + step * interval;
      const year = Math.floor(index / 12);
      const month = (index % 12) + 1;
      const length = daysInMonth(year, month);
      const days = new Set<number>();
      if (byDay.length > 0) {
        for (const entry of byDay) {
          const match = /^([+-]?\d{1,2})?(SU|MO|TU|WE|TH|FR|SA)$/.exec(entry);
          if (!match) continue;
          const weekday = WEEKDAYS.indexOf(match[2]);
          const matching: number[] = [];
          for (let day = 1; day <= length; day += 1) if (weekdayOf(year, month, day) === weekday) matching.push(day);
          const ordinal = match[1] ? Number(match[1]) : 0;
          if (ordinal === 0) matching.forEach((day) => days.add(day));
          else {
            const chosen = ordinal > 0 ? matching[ordinal - 1] : matching[matching.length + ordinal];
            if (chosen) days.add(chosen);
          }
        }
      } else if (monthDays.length > 0) {
        for (const value of monthDays) {
          const day = value > 0 ? value : length + value + 1;
          if (day >= 1 && day <= length) days.add(day);
        }
      } else if (start.day <= length) days.add(start.day);
      for (const day of [...days].sort((a, b) => a - b)) {
        if (step === 0 && day < start.day) continue;
        yield { ...start, year, month, day };
      }
    }
  }

  if (frequency === 'YEARLY') {
    const months = (rule.get('BYMONTH') ?? '').split(',').filter(Boolean).map(Number);
    const wantedMonths = months.length > 0 ? months.filter((month) => month >= 1 && month <= 12).sort((a, b) => a - b) : [start.month];
    if (byDay.length > 0 || rule.has('BYMONTHDAY')) {
      yield start;
      return;
    }
    for (let step = 0; ; step += 1) {
      const year = start.year + step * interval;
      for (const month of wantedMonths) {
        if (step === 0 && month < start.month) continue;
        if (start.day <= daysInMonth(year, month)) yield { ...start, year, month };
      }
    }
  }

  yield start;
}

function untilOf(rule: Map<string, string>, zone: string): number | null {
  const raw = rule.get('UNTIL');
  if (!raw) return null;
  const moment = parseMoment(raw, new Map(), zone);
  if (!moment) return null;
  // UNTIL de solo fecha incluye ese día completo.
  return momentToEpoch(moment) + (moment.allDay ? DAY_MS - 1 : 0);
}

function mergeIntervals(intervals: BusyInterval[]): BusyInterval[] {
  const sorted = [...intervals].sort((a, b) => a.start - b.start);
  const merged: BusyInterval[] = [];
  for (const interval of sorted) {
    const last = merged[merged.length - 1];
    if (last && interval.start <= last.end) last.end = Math.max(last.end, interval.end);
    else merged.push({ ...interval });
  }
  return merged;
}

/**
 * Intervalos ocupados de un calendario iCalendar dentro de la ventana dada.
 * Ignora eventos cancelados, los marcados como «disponible» y los que exportó
 * esta misma app.
 */
export function readPersonalCalendarFeed(
  text: string,
  window: BusyInterval,
  options: PersonalCalendarFeedOptions = {},
): PersonalCalendarReading {
  if (text.length > MAX_FEED_CHARACTERS || !/BEGIN:VCALENDAR/i.test(text.slice(0, 4096))) {
    throw new UnreadableCalendarFeedError();
  }
  const fallbackZone =
    options.timeZone && formatterFor(options.timeZone)
      ? options.timeZone
      : Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  const events = parseEvents(text, fallbackZone);

  // Una ocurrencia modificada (RECURRENCE-ID) sustituye a la de la serie original.
  const overridden = new Map<string, Set<number>>();
  for (const event of events) {
    if (!event.recurrenceId || !event.uid) continue;
    const set = overridden.get(event.uid) ?? new Set<number>();
    set.add(momentToEpoch(event.recurrenceId));
    overridden.set(event.uid, set);
  }

  const found: BusyInterval[] = [];
  for (const event of events) {
    if (!event.start || event.cancelled || event.transparent) continue;
    if (options.ownEventUidSuffix && event.uid.endsWith(options.ownEventUidSuffix)) continue;
    const firstStart = momentToEpoch(event.start);
    const firstEnd = event.end
      ? momentToEpoch(event.end)
      : firstStart + (event.durationMs ?? (event.start.allDay ? DAY_MS : 0));
    const duration = firstEnd - firstStart;
    if (!(duration > 0)) continue;

    const consider = (start: number): void => {
      const end = start + duration;
      if (end <= window.start || start >= window.end) return;
      found.push({ start: Math.max(start, window.start), end: Math.min(end, window.end) });
    };

    if (!event.rule || event.recurrenceId) {
      consider(firstStart);
      continue;
    }
    const until = untilOf(event.rule, event.start.zone);
    const count = event.rule.has('COUNT') ? Math.max(0, Number(event.rule.get('COUNT')) || 0) : null;
    const excluded = new Set(event.excluded.map(momentToEpoch));
    const replaced = overridden.get(event.uid);
    let produced = 0;
    let steps = 0;
    for (const wall of seriesDates(event.start.wall, event.rule)) {
      steps += 1;
      if (steps > MAX_STEPS_PER_RULE) break;
      const start = wallToEpoch(wall, event.start.zone);
      if (start >= window.end) break;
      if (until !== null && start > until) break;
      produced += 1;
      if (count !== null && produced > count) break;
      if (excluded.has(start) || replaced?.has(start)) continue;
      consider(start);
      if (found.length > MAX_OCCURRENCES) throw new UnreadableCalendarFeedError();
    }
  }
  return { busy: mergeIntervals(found), occurrences: found.length };
}
