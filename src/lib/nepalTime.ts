import { DayHours } from '../types';

let activeCurrencySymbol = 'Rs.';
let activeTimezone = 'Asia/Kathmandu';
let activeTimeFormat: '12h' | '24h' = '12h';

export function setActiveCurrency(currency?: string) {
  if (currency && currency.trim()) {
    activeCurrencySymbol = currency.trim();
  } else {
    activeCurrencySymbol = 'Rs.';
  }
}

export function getActiveCurrency(): string {
  return activeCurrencySymbol;
}

export function setActiveTimeConfig(timezone?: string, timeFormat?: '12h' | '24h') {
  if (timezone && timezone.trim()) {
    try {
      // Validate IANA timezone string
      Intl.DateTimeFormat(undefined, { timeZone: timezone.trim() });
      activeTimezone = timezone.trim();
    } catch {
      activeTimezone = 'Asia/Kathmandu';
    }
  } else {
    activeTimezone = 'Asia/Kathmandu';
  }
  activeTimeFormat = timeFormat === '24h' ? '24h' : '12h';
}

export function getActiveTimezone(): string {
  return activeTimezone;
}

export function getActiveTimeFormat(): '12h' | '24h' {
  return activeTimeFormat;
}

/**
 * Returns current date/time in the configured restaurant timezone (default Asia/Kathmandu)
 */
export function getNepalCurrentDate(timezoneOverride?: string): Date {
  const tz = timezoneOverride?.trim() || activeTimezone || 'Asia/Kathmandu';
  const now = new Date();
  try {
    const localizedString = now.toLocaleString('en-US', { timeZone: tz });
    return new Date(localizedString);
  } catch {
    const fallbackString = now.toLocaleString('en-US', { timeZone: 'Asia/Kathmandu' });
    return new Date(fallbackString);
  }
}

/**
 * Returns YYYY-MM-DD string in configured restaurant timezone
 */
export function getRestaurantDateISO(offsetDays = 0, timezoneOverride?: string): string {
  const d = getNepalCurrentDate(timezoneOverride);
  if (offsetDays !== 0) {
    d.setDate(d.getDate() + offsetDays);
  }
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

/**
 * Formats amount using active currency symbol (default "Rs.")
 */
export function formatNPR(amount: number, currencyOverride?: string): string {
  const symbol = currencyOverride?.trim() || activeCurrencySymbol || 'Rs.';
  if (isNaN(amount)) return `${symbol} 0`;
  return `${symbol} ${Math.round(amount).toLocaleString('en-IN')}`;
}

/**
 * Parses either "HH:MM" or "08:00 AM" into { hours24, minutes }
 */
export function parseTimeToMinutes(value: string): number | null {
  if (!value) return null;
  const trimmed = value.trim().toUpperCase();
  const ampmMatch = trimmed.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/);
  if (ampmMatch) {
    let h = Number(ampmMatch[1]);
    const m = Number(ampmMatch[2]);
    const period = ampmMatch[3];
    if (Number.isNaN(h) || Number.isNaN(m) || h > 12 || m > 59) return null;
    if (period === 'AM' && h === 12) h = 0;
    if (period === 'PM' && h < 12) h += 12;
    return h * 60 + m;
  }

  const match24 = trimmed.match(/^(\d{1,2}):(\d{2})$/);
  if (match24) {
    const h = Number(match24[1]);
    const m = Number(match24[2]);
    if (Number.isNaN(h) || Number.isNaN(m) || h > 23 || m > 59) return null;
    return h * 60 + m;
  }
  return null;
}

/**
 * Formats a time string ("HH:MM" or "08:00 AM") into active format ("12h" or "24h")
 */
export function formatTimeDisplay(
  timeStr: string,
  formatOverride?: '12h' | '24h'
): string {
  if (!timeStr) return '';
  const mins = parseTimeToMinutes(timeStr);
  if (mins === null) return timeStr;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  const fmt = formatOverride || activeTimeFormat;
  if (fmt === '24h') {
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  }
  const period = h >= 12 ? 'PM' : 'AM';
  const hour12 = h % 12 === 0 ? 12 : h % 12;
  return `${String(hour12).padStart(2, '0')}:${String(m).padStart(2, '0')} ${period}`;
}

/**
 * Backward-compatible alias for formatTimeDisplay
 */
export function formatTime12h(hhmm: string): string {
  return formatTimeDisplay(hhmm);
}

/**
 * Formats an ISO timestamp using the configured restaurant timezone & 12h/24h preference
 */
export function formatDateTimeInTimezone(
  isoOrDate: string | Date,
  options: { includeDate?: boolean; timezone?: string; timeFormat?: '12h' | '24h' } = {}
): string {
  if (!isoOrDate) return '';
  const date = typeof isoOrDate === 'string' ? new Date(isoOrDate) : isoOrDate;
  if (isNaN(date.getTime())) return String(isoOrDate);

  const tz = options.timezone?.trim() || activeTimezone || 'Asia/Kathmandu';
  const fmt = options.timeFormat || activeTimeFormat;
  const hour12 = fmt === '12h';
  const includeDate = options.includeDate ?? true;

  try {
    if (includeDate) {
      return date.toLocaleString('en-US', {
        timeZone: tz,
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        hour12,
      });
    }
    return date.toLocaleTimeString('en-US', {
      timeZone: tz,
      hour: '2-digit',
      minute: '2-digit',
      hour12,
    });
  } catch {
    return date.toLocaleString();
  }
}

export function formatDateOnlyInTimezone(isoOrDate: string | Date, timezone?: string): string {
  if (!isoOrDate) return '';
  const date = typeof isoOrDate === 'string' ? new Date(isoOrDate) : isoOrDate;
  if (isNaN(date.getTime())) return String(isoOrDate);
  const tz = timezone?.trim() || activeTimezone || 'Asia/Kathmandu';
  try {
    return date.toLocaleDateString('en-US', {
      timeZone: tz,
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  } catch {
    return date.toLocaleDateString();
  }
}

/**
 * Groups consecutive days with identical open/close/closed hours into readable lines.
 */
export function summarizeOpeningHours(
  openingHours?: DayHours[],
  formatOverride?: '12h' | '24h'
): { label: string; value: string; isClosed: boolean }[] {
  if (!openingHours || openingHours.length === 0) {
    return [
      {
        label: 'Sun – Thu',
        value: `${formatTimeDisplay('07:30', formatOverride)} – ${formatTimeDisplay('22:30', formatOverride)}`,
        isClosed: false,
      },
      {
        label: 'Fri – Sat',
        value: `${formatTimeDisplay('07:00', formatOverride)} – ${formatTimeDisplay('23:00', formatOverride)}`,
        isClosed: false,
      },
    ];
  }

  const shortDay = (day: string) => day.slice(0, 3);
  const groups: { days: string[]; value: string; isClosed: boolean }[] = [];

  openingHours.forEach((h) => {
    const val = h.isClosed
      ? 'Closed'
      : `${formatTimeDisplay(h.open, formatOverride)} – ${formatTimeDisplay(h.close, formatOverride)}`;
    const last = groups[groups.length - 1];
    if (last && last.value === val && last.isClosed === h.isClosed) {
      last.days.push(shortDay(h.day));
    } else {
      groups.push({ days: [shortDay(h.day)], value: val, isClosed: h.isClosed });
    }
  });

  return groups.map((g) => ({
    label:
      g.days.length === 1
        ? g.days[0]
        : `${g.days[0]} – ${g.days[g.days.length - 1]}`,
    value: g.value,
    isClosed: g.isClosed,
  }));
}

/**
 * Checks if restaurant is currently open in configured timezone (supports overnight closing hours)
 */
export function isRestaurantOpenNow(
  openingHours?: DayHours[],
  timezoneOverride?: string,
  formatOverride?: '12h' | '24h'
): {
  isOpen: boolean;
  message: string;
  todaySchedule?: DayHours;
} {
  if (!openingHours || openingHours.length === 0) {
    return { isOpen: true, message: 'Open Today' };
  }

  const now = getNepalCurrentDate(timezoneOverride);
  const dayNames: DayHours['day'][] = [
    'Sunday',
    'Monday',
    'Tuesday',
    'Wednesday',
    'Thursday',
    'Friday',
    'Saturday',
  ];
  const dayIdx = now.getDay();
  const currentDayName = dayNames[dayIdx];
  const prevDayName = dayNames[(dayIdx + 6) % 7];

  const todaySchedule = openingHours.find((h) => h.day === currentDayName);
  const prevSchedule = openingHours.find((h) => h.day === prevDayName);
  const currentMinutes = now.getHours() * 60 + now.getMinutes();

  // Check if yesterday had an overnight schedule that carries into today's early hours
  if (prevSchedule && !prevSchedule.isClosed) {
    const prevOpen = parseTimeToMinutes(prevSchedule.open);
    const prevClose = parseTimeToMinutes(prevSchedule.close);
    if (prevOpen !== null && prevClose !== null && prevClose < prevOpen) {
      if (currentMinutes <= prevClose) {
        return {
          isOpen: true,
          message: `Open until ${formatTimeDisplay(prevSchedule.close, formatOverride)}`,
          todaySchedule: prevSchedule,
        };
      }
    }
  }

  if (!todaySchedule || todaySchedule.isClosed) {
    return {
      isOpen: false,
      message: 'Closed Today',
      todaySchedule,
    };
  }

  const openMinutes = parseTimeToMinutes(todaySchedule.open) ?? 0;
  const closeMinutes = parseTimeToMinutes(todaySchedule.close) ?? 0;

  // Normal same-day hours
  if (closeMinutes >= openMinutes) {
    if (currentMinutes >= openMinutes && currentMinutes <= closeMinutes) {
      return {
        isOpen: true,
        message: `Open until ${formatTimeDisplay(todaySchedule.close, formatOverride)}`,
        todaySchedule,
      };
    } else if (currentMinutes < openMinutes) {
      return {
        isOpen: false,
        message: `Opens today at ${formatTimeDisplay(todaySchedule.open, formatOverride)}`,
        todaySchedule,
      };
    } else {
      return {
        isOpen: false,
        message: `Closed for today (closed at ${formatTimeDisplay(todaySchedule.close, formatOverride)})`,
        todaySchedule,
      };
    }
  }

  // Overnight hours (e.g. 10:00 -> 01:00 next day)
  if (currentMinutes >= openMinutes) {
    return {
      isOpen: true,
      message: `Open until ${formatTimeDisplay(todaySchedule.close, formatOverride)}`,
      todaySchedule,
    };
  }

  return {
    isOpen: false,
    message: `Opens today at ${formatTimeDisplay(todaySchedule.open, formatOverride)}`,
    todaySchedule,
  };
}

/**
 * Generates HH:MM time slots between start and end with stepMinutes interval
 */
export function generateTimeSlots(
  startHHMM: string,
  endHHMM: string,
  stepMinutes = 60
): string[] {
  const startMins = parseTimeToMinutes(startHHMM);
  const endMins = parseTimeToMinutes(endHHMM);
  if (startMins === null || endMins === null || stepMinutes < 15) return [];

  const result: string[] = [];
  const limit = endMins >= startMins ? endMins : endMins + 24 * 60;
  for (let m = startMins; m <= limit && result.length < 36; m += stepMinutes) {
    const wrapped = m % (24 * 60);
    const hh = String(Math.floor(wrapped / 60)).padStart(2, '0');
    const mm = String(wrapped % 60).padStart(2, '0');
    result.push(`${hh}:${mm}`);
  }
  return result;
}

/**
 * Validates Nepali phone numbers (10 digits starting with 98 or 97)
 */
export function isValidNepaliPhone(phone: string): boolean {
  const cleaned = phone.replace(/[\s\-\+\(\)]/g, '');
  const regex = /^(977)?(98\d{8}|97\d{8}|061\d{6}|[1-9]\d{6,9})$/;
  return regex.test(cleaned);
}
