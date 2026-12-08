// Resolves a calendar date to the psalms and lessons appointed in the
// Daily Office Lectionary (1979 BCP, pp. 936–1001), using the tables in
// lectionary-data.ts. Returns citations and psalm numbers only — the words
// themselves stay in the book and the Bible.

import { adventOne, easterDay, type LiturgicalDay } from "./liturgical";
import {
  HOLY_DAYS,
  HOLY_EVES,
  PSALM_PAGES,
  YEAR_ONE_SPECIALS,
  YEAR_ONE_WEEKS,
  YEAR_TWO_SPECIALS,
  YEAR_TWO_WEEKS,
  type DayRow,
  type HolyRow,
} from "./lectionary-data";

export interface ResolvedReadings {
  morningPsalms: string;
  eveningPsalms: string;
  lessonOne: string;
  lessonTwo: string;
  /** The lesson read at Evening Prayer (the day's third lesson, or the
   *  eve's lessons when the evening belongs to a feast's eve). */
  eveningLesson: string;
  /** BCP page where the first morning psalm begins, in the Psalter. */
  morningPsalmPage: number | null;
  /** BCP page where the first evening psalm begins, in the Psalter. */
  eveningPsalmPage: number | null;
}

const DAY_MS = 86_400_000;

function atMidnight(y: number, m: number, d: number): Date {
  return new Date(y, m - 1, d);
}

function addDays(date: Date, n: number): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + n);
}

function diffDays(a: Date, b: Date): number {
  const ua = Date.UTC(a.getFullYear(), a.getMonth(), a.getDate());
  const ub = Date.UTC(b.getFullYear(), b.getMonth(), b.getDate());
  return Math.round((ua - ub) / DAY_MS);
}

function sameDay(a: Date, b: Date): boolean {
  return diffDays(a, b) === 0;
}

function sundayOnOrBefore(date: Date): Date {
  return addDays(date, -date.getDay());
}

/** The Sunday closest to a fixed date (the Proper anchor, May 11). */
function sundayClosestTo(y: number, m: number, d: number): Date {
  const base = atMidnight(y, m, d);
  const back = base.getDay();
  const forward = 7 - back;
  return back <= forward ? addDays(base, -back) : addDays(base, forward);
}

/** First Sunday after the Epiphany (Jan 6) in year y. */
function firstEpiphanySunday(y: number): Date {
  const jan6 = atMidnight(y, 1, 6);
  const delta = (7 - jan6.getDay()) % 7 || 7;
  return addDays(jan6, delta);
}

/** Thanksgiving Day in year y: the fourth Thursday of November. */
function thanksgivingDay(y: number): Date {
  const nov1 = atMidnight(y, 11, 1);
  const toThursday = (4 - nov1.getDay() + 7) % 7;
  return addDays(nov1, toThursday + 21);
}

/** BCP page where a psalm (the first number in the citation) begins. */
export function psalmPage(psalmRef: string): number | null {
  const m = psalmRef.match(/\d+/);
  if (!m) return null;
  return PSALM_PAGES[Number(m[0])] ?? null;
}

/** BCP start page of every psalm in a psalm list, in order, from the
 *  psalter table (never calculated). Portions ("119:1-24") and bracketed
 *  alternatives resolve to their psalm's page; a page shared by two
 *  psalms in a row is listed once. */
export function psalmPages(psalmRef: string): number[] {
  const primary = (psalmRef.split(" or ")[0] ?? "").replace(/[[\]]/g, "");
  const pages: number[] = [];
  for (const part of primary.split(",")) {
    const m = part.trim().match(/\d+/);
    if (!m) continue;
    const page = PSALM_PAGES[Number(m[0])];
    if (page !== undefined && pages[pages.length - 1] !== page) {
      pages.push(page);
    }
  }
  return pages;
}

function fromRow(row: DayRow): ResolvedReadings {
  return {
    morningPsalms: row[0],
    eveningPsalms: row[1],
    lessonOne: row[2],
    lessonTwo: row[3],
    eveningLesson: row[4] || row[2],
    morningPsalmPage: psalmPage(row[0]),
    eveningPsalmPage: psalmPage(row[1]),
  };
}

function fromHoly(row: HolyRow): ResolvedReadings {
  const eveningLesson = [row[4], row[5]].filter(Boolean).join(" · ");
  return {
    morningPsalms: row[0],
    eveningPsalms: row[1],
    lessonOne: row[2],
    lessonTwo: row[3],
    eveningLesson: eveningLesson || row[2],
    morningPsalmPage: psalmPage(row[0]),
    eveningPsalmPage: psalmPage(row[1]),
  };
}

/** The evening psalms and lesson appointed for the eve of a feast, if the
 *  coming evening is one. Eve rows carry their psalms in index 1 and their
 *  lessons in the lesson slots. */
function eveOverlay(
  d: Date,
  specials: Record<string, DayRow>,
  easter: Date,
): { psalms: string; lesson: string } | null {
  const tomorrow = addDays(d, 1);
  const pentecost = addDays(easter, 49);
  const trinity = addDays(easter, 56);
  const ascension = addDays(easter, 39);
  const y = d.getFullYear();

  let row: DayRow | HolyRow | undefined;
  let holy = false;
  if (sameDay(tomorrow, atMidnight(y, 12, 25))) row = specials["christmas-eve"];
  else if (sameDay(tomorrow, atMidnight(y + 1, 1, 1)))
    row = specials["eve-holy-name"];
  else if (sameDay(tomorrow, atMidnight(y, 1, 6)))
    row = specials["eve-epiphany"];
  else if (sameDay(tomorrow, firstEpiphanySunday(y)))
    row = specials["eve-1-epiphany"];
  else if (sameDay(tomorrow, ascension)) row = specials["eve-ascension"];
  else if (sameDay(tomorrow, pentecost)) row = specials["eve-pentecost"];
  else if (sameDay(tomorrow, trinity)) row = specials["eve-trinity"];
  else {
    const h = HOLY_EVES[`${d.getMonth() + 1}-${d.getDate()}`];
    if (h) {
      row = h;
      holy = true;
    }
  }
  if (!row || !row[1]) return null;
  const lesson = holy
    ? [row[4], row[5]].filter(Boolean).join(" · ")
    : [row[2], row[3]].filter(Boolean).join(" · ");
  return { psalms: row[1], lesson };
}

/**
 * The readings appointed for a date, or null when the tables do not cover
 * it. `lit` supplies the lectionary year (One or Two) for the date.
 */
export function lectionaryReadings(
  date: Date,
  lit: LiturgicalDay,
): ResolvedReadings | null {
  const yearOne = lit.lectionaryYear === "Year One";
  const weeks = yearOne ? YEAR_ONE_WEEKS : YEAR_TWO_WEEKS;
  const specials = yearOne ? YEAR_ONE_SPECIALS : YEAR_TWO_SPECIALS;

  const d = atMidnight(date.getFullYear(), date.getMonth() + 1, date.getDate());
  const y = d.getFullYear();
  const month = d.getMonth() + 1;
  const day = d.getDate();
  const weekday = d.getDay();
  const isSunday = weekday === 0;

  const easter = easterDay(y);
  const pentecost = addDays(easter, 49);
  const trinity = addDays(easter, 56);
  const ascension = addDays(easter, 39);
  const ashWed = addDays(easter, -46);
  const palmSunday = addDays(easter, -7);
  const advent = adventOne(y);
  const firstEpi = firstEpiphanySunday(y);
  const sunday = sundayOnOrBefore(d);

  let base: ResolvedReadings | null = null;
  const weekRow = (key: string): ResolvedReadings | null => {
    const w = weeks[key];
    const row = w?.[weekday];
    return row && (row[0] || row[2]) ? fromRow(row) : null;
  };
  const specialRow = (key: string): ResolvedReadings | null => {
    const row = specials[key];
    return row ? fromRow(row) : null;
  };

  // Thanksgiving Day (fourth Thursday of November).
  if (sameDay(d, thanksgivingDay(y)) && HOLY_DAYS["thanksgiving"]) {
    base = fromHoly(HOLY_DAYS["thanksgiving"]);
  }

  // Holy days from the calendar, on days that are not Sundays.
  if (!base && !isSunday) {
    const h = HOLY_DAYS[`${month}-${day}`];
    if (h) base = fromHoly(h);
  }

  // The dated days of Christmas and Epiphany seasons.
  if (!base && month === 12 && day === 25) base = specialRow("christmas-day");
  if (!base && month === 12 && day === 24) base = specialRow("dec-24");
  if (!base && month === 12 && day >= 29) base = specialRow(`dec-${day}`);
  if (!base && month === 1 && day === 1) base = specialRow("jan-1");
  if (!base && month === 1 && day >= 2 && day <= 5 && !isSunday)
    base = specialRow(`jan-${day}`);
  if (!base && month === 1 && day === 6) base = specialRow("epiphany");
  if (!base && isSunday && month === 12 && day >= 26)
    base = specialRow("christmas-sunday-1");
  if (!base && isSunday && month === 1 && day >= 2 && day <= 5)
    base = specialRow("christmas-sunday-2");
  if (!base && isSunday && month === 1 && day === 1)
    base = specialRow("christmas-sunday-1");
  if (!base && month === 1 && day >= 7 && day <= 12 && d < firstEpi)
    base = specialRow(`jan-${day}`);

  // Principal movable feasts with their own tables.
  if (!base && sameDay(d, pentecost)) base = specialRow("pentecost");
  if (!base && sameDay(d, trinity)) base = specialRow("trinity");
  if (!base && sameDay(d, ascension)) base = specialRow("ascension");

  // Advent, until Christmas Eve.
  if (!base && d >= advent && d < atMidnight(y, 12, 24)) {
    const n = Math.floor(diffDays(sunday, advent) / 7) + 1;
    base = weekRow(`advent-${n}`);
  }

  // Weeks after the Epiphany, until Lent.
  if (!base && d > atMidnight(y, 1, 6) && d < ashWed) {
    if (addDays(sunday, 7) >= ashWed) base = weekRow("epiphany-last");
    else {
      const n = Math.floor(diffDays(sunday, firstEpi) / 7) + 1;
      base = weekRow(`epiphany-${n}`);
    }
  }

  // Lent: the week of Ash Wednesday rides in the Last Epiphany table.
  if (!base && d >= ashWed && d < palmSunday) {
    if (sunday < ashWed) base = weekRow("epiphany-last");
    else {
      const firstLent = addDays(ashWed, 4);
      const n = Math.floor(diffDays(sunday, firstLent) / 7) + 1;
      base = weekRow(`lent-${n}`);
    }
  }
  if (!base && d >= palmSunday && d < easter) base = weekRow("holy-week");

  // Easter season.
  if (!base && d >= easter && d <= pentecost) {
    const n = Math.floor(diffDays(sunday, easter) / 7);
    base = weekRow(n === 0 ? "easter-week" : `easter-${n + 1}`);
  }

  // The Season after Pentecost, by Proper.
  if (!base && d > pentecost && d < advent) {
    const anchor = sundayClosestTo(y, 5, 11);
    const proper = Math.round(diffDays(sunday, anchor) / 7) + 1;
    if (proper >= 1 && proper <= 29) base = weekRow(`proper-${proper}`);
  }

  if (!base) return null;

  // The evening may belong to the eve of tomorrow's feast.
  const eve = eveOverlay(d, specials, easter);
  if (eve) {
    base = {
      ...base,
      eveningPsalms: eve.psalms,
      eveningPsalmPage: psalmPage(eve.psalms),
      eveningLesson: eve.lesson || base.eveningLesson,
    };
  }
  return base;
}
