// Liturgical calendar engine for the 1979 Book of Common Prayer.
// Pure date arithmetic: given a calendar date it names the day (season,
// week, Sunday), the Daily Office lectionary year, the collect to use, and
// the weekday's canticles from the table on BCP p. 144. It returns names
// and pointers only — no prayer text.

export interface LiturgicalDay {
  /** YYYY-MM-DD */
  dateKey: string;
  /** e.g. "Tuesday, December 8, 2026" */
  longDate: string;
  /** e.g. "Tuesday" */
  weekdayName: string;
  isSunday: boolean;
  /** Season name, e.g. "Advent", "Season after Pentecost". */
  season: string;
  /** Full day title, e.g. "Tuesday in the Week of the Second Sunday of Advent". */
  title: string;
  /** Name of the Sunday whose collect is used (or the feast name). */
  collectName: string;
  /** Compact day title for small surfaces, e.g. "Week of 2 Advent". */
  shortTitle: string;
  /** Compact collect name, e.g. "2 Advent". */
  shortCollect: string;
  /** BCP page of that collect in the Rite Two collects, when fixed. */
  collectPage: number | null;
  /** "Year One" | "Year Two" — Daily Office lectionary cycle. */
  lectionaryYear: "Year One" | "Year Two";
  /** Principal feast / holy day name, when the date is one. */
  feast: string | null;
  /** Morning Prayer canticle after the first lesson (table, p. 144). */
  canticleAfterFirst: CanticleRef;
  /** Morning Prayer canticle after the second lesson (table, p. 144). */
  canticleAfterSecond: CanticleRef;
  /** The day's liturgical color, which sets the companion's accent. */
  color: LiturgicalColor;
  /** Display name of that color, e.g. "Violet". */
  colorName: string;
  /** Seasonal invitatory antiphon name for Morning Prayer, in season. */
  invitatoryAntiphon: string | null;
}

export type LiturgicalColor = "violet" | "rose" | "gold" | "green" | "red";

export interface CanticleRef {
  /** Canticle number in the Rite Two series (8–21). */
  n: number;
  /** Rite Two title, e.g. "The First Song of Isaiah". */
  name: string;
  /** Latin incipit, e.g. "Ecce, Deus". */
  latin: string;
  /** BCP page where the canticle begins. */
  page: number;
}

/** The Rite Two canticles, BCP pp. 85–95: number → title, incipit, page. */
export const CANTICLES: Record<number, CanticleRef> = {
  8: { n: 8, name: "The Song of Moses", latin: "Cantemus Domino", page: 85 },
  9: { n: 9, name: "The First Song of Isaiah", latin: "Ecce, Deus", page: 86 },
  10: { n: 10, name: "The Second Song of Isaiah", latin: "Quaerite Dominum", page: 86 },
  11: { n: 11, name: "The Third Song of Isaiah", latin: "Surge, illuminare", page: 87 },
  12: { n: 12, name: "A Song of Creation", latin: "Benedicite", page: 88 },
  13: { n: 13, name: "A Song of Praise", latin: "Benedictus es, Domine", page: 90 },
  14: { n: 14, name: "A Song of Penitence", latin: "Kyrie Pantokrator", page: 90 },
  15: { n: 15, name: "The Song of Mary", latin: "Magnificat", page: 91 },
  16: { n: 16, name: "The Song of Zechariah", latin: "Benedictus", page: 92 },
  17: { n: 17, name: "The Song of Simeon", latin: "Nunc dimittis", page: 93 },
  18: { n: 18, name: "A Song to the Lamb", latin: "Dignus es", page: 93 },
  19: { n: 19, name: "The Song of the Redeemed", latin: "Magna et mirabilia", page: 94 },
  20: { n: 20, name: "Glory to God", latin: "Gloria in excelsis", page: 94 },
  21: { n: 21, name: "You are God", latin: "Te Deum laudamus", page: 95 },
};

const FALLBACK_CANTICLE: CanticleRef = {
  n: 16,
  name: "The Song of Zechariah",
  latin: "Benedictus",
  page: 92,
};

function canticle(n: number): CanticleRef {
  return CANTICLES[n] ?? FALLBACK_CANTICLE;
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

function sundayOnOrBefore(date: Date): Date {
  return addDays(date, -date.getDay());
}

/** First Sunday of Advent for the Advent that begins in calendar year y:
 *  the Sunday nearest St Andrew's Day (Nov 30), Nov 27 – Dec 3. */
export function adventOne(y: number): Date {
  const nov30 = atMidnight(y, 11, 30);
  const back = nov30.getDay(); // days back to Sunday
  const forward = 7 - back;
  return back <= forward ? addDays(nov30, -back) : addDays(nov30, forward);
}

/** Gregorian computus: Easter Day of year y. */
export function easterDay(y: number): Date {
  const a = y % 19;
  const b = Math.floor(y / 100);
  const c = y % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31); // 3=March, 4=April
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return atMidnight(y, month, day);
}

const ORDINALS = [
  "First", "Second", "Third", "Fourth", "Fifth", "Sixth", "Seventh",
  "Eighth", "Ninth", "Tenth", "Eleventh", "Twelfth", "Thirteenth",
  "Fourteenth", "Fifteenth", "Sixteenth", "Seventeenth", "Eighteenth",
  "Nineteenth", "Twentieth", "Twenty-first", "Twenty-second",
  "Twenty-third", "Twenty-fourth", "Twenty-fifth", "Twenty-sixth",
  "Twenty-seventh",
];

function ordinal(n: number): string {
  return ORDINALS[n - 1] ?? `${n}th`;
}

interface SundayInfo {
  name: string;
  collectPage: number | null;
}

/** Name of a Sunday (the date must be a Sunday). Collect pages are the
 *  Rite Two collects (BCP pp. 211–231); Sundays of Advent share p. 211. */
function sundayInfo(sunday: Date): SundayInfo {
  const y = sunday.getFullYear();
  const adv = adventOne(y);
  const christmas = atMidnight(y, 12, 25);
  const epiphany = atMidnight(y, 1, 6);
  const easter = easterDay(y);
  const ashWed = addDays(easter, -46);
  const pentecost = addDays(easter, 49);

  // Advent (late November until Christmas Eve).
  if (sunday >= adv && sunday < christmas) {
    const n = Math.floor(diffDays(sunday, adv) / 7) + 1;
    return { name: `${ordinal(n)} Sunday of Advent`, collectPage: 211 };
  }
  // Christmas Day itself, when it falls on a Sunday.
  if (diffDays(sunday, christmas) === 0) {
    return { name: "Christmas Day", collectPage: null };
  }
  // The Sunday after Christmas Day (Dec 26 – Jan 1).
  if (sunday > christmas || (sunday.getMonth() === 0 && sunday.getDate() === 1)) {
    if (sunday.getFullYear() === y && sunday > christmas) {
      return { name: "First Sunday after Christmas Day", collectPage: null };
    }
  }
  if (sunday.getMonth() === 0 && sunday < epiphany) {
    // Jan 1 (when a Sunday) is the First Sunday after Christmas Day;
    // Jan 2–5 is the Second.
    if (sunday.getDate() === 1) {
      return { name: "First Sunday after Christmas Day", collectPage: null };
    }
    return { name: "Second Sunday after Christmas Day", collectPage: null };
  }
  // Sundays after the Epiphany, until Lent.
  if (sunday >= epiphany && sunday < ashWed) {
    const firstSunday =
      epiphany.getDay() === 0
        ? epiphany
        : addDays(sundayOnOrBefore(epiphany), 7);
    const n = Math.floor(diffDays(sunday, firstSunday) / 7) + 1;
    if (addDays(sunday, 7) >= ashWed) {
      return { name: "Last Sunday after the Epiphany", collectPage: null };
    }
    return { name: `${ordinal(n)} Sunday after the Epiphany`, collectPage: null };
  }
  // Lent.
  if (sunday >= ashWed && sunday < easter) {
    if (diffDays(sunday, addDays(easter, -7)) === 0) {
      return { name: "Sunday of the Passion: Palm Sunday", collectPage: null };
    }
    const firstLent = addDays(ashWed, 4); // the Sunday after Ash Wednesday
    const n = Math.floor(diffDays(sunday, firstLent) / 7) + 1;
    return { name: `${ordinal(n)} Sunday in Lent`, collectPage: null };
  }
  // Easter season, through the Day of Pentecost.
  if (sunday >= easter && sunday <= pentecost) {
    if (diffDays(sunday, easter) === 0) {
      return { name: "Easter Day", collectPage: null };
    }
    if (diffDays(sunday, pentecost) === 0) {
      return { name: "The Day of Pentecost", collectPage: null };
    }
    const n = Math.floor(diffDays(sunday, easter) / 7) + 1;
    return { name: `${ordinal(n)} Sunday of Easter`, collectPage: null };
  }
  // Season after Pentecost.
  if (sunday > pentecost) {
    if (diffDays(sunday, addDays(pentecost, 7)) === 0) {
      return { name: "Trinity Sunday", collectPage: null };
    }
    const n = Math.floor(diffDays(sunday, pentecost) / 7); // Trinity Sunday = First after Pentecost
    if (addDays(sunday, 7) >= adv) {
      return { name: "Last Sunday after Pentecost", collectPage: null };
    }
    return { name: `${ordinal(n)} Sunday after Pentecost`, collectPage: null };
  }
  return { name: "Sunday", collectPage: null };
}

/** Fixed principal feasts and holy days the companion names outright. */
function fixedFeast(date: Date): string | null {
  const m = date.getMonth() + 1;
  const d = date.getDate();
  const key = `${m}-${d}`;
  const feasts: Record<string, string> = {
    "1-1": "The Holy Name of Our Lord Jesus Christ",
    "1-6": "The Epiphany of Our Lord Jesus Christ",
    "2-2": "The Presentation of Our Lord",
    "3-25": "The Annunciation of Our Lord",
    "8-6": "The Transfiguration of Our Lord",
    "11-1": "All Saints’ Day",
    "12-25": "Christmas Day",
    "12-26": "Saint Stephen’s Day",
    "12-27": "Saint John the Evangelist",
    "12-28": "The Holy Innocents",
  };
  return feasts[key] ?? null;
}

function movableFeast(date: Date): string | null {
  const y = date.getFullYear();
  const easter = easterDay(y);
  const checks: Array<[Date, string]> = [
    [addDays(easter, -46), "Ash Wednesday"],
    [addDays(easter, -7), "Sunday of the Passion: Palm Sunday"],
    [addDays(easter, -3), "Maundy Thursday"],
    [addDays(easter, -2), "Good Friday"],
    [addDays(easter, -1), "Holy Saturday"],
    [easter, "Easter Day"],
    [addDays(easter, 39), "Ascension Day"],
    [addDays(easter, 49), "The Day of Pentecost"],
    [addDays(easter, 56), "Trinity Sunday"],
  ];
  for (const [d, name] of checks) {
    if (diffDays(date, d) === 0) return name;
  }
  return null;
}

function seasonOf(date: Date): string {
  const y = date.getFullYear();
  const easter = easterDay(y);
  const ashWed = addDays(easter, -46);
  const pentecost = addDays(easter, 49);
  const adv = adventOne(y);
  const christmas = atMidnight(y, 12, 25);
  const epiphany = atMidnight(y, 1, 6);

  if (date >= adv && date < christmas) return "Advent";
  if (date >= christmas) return "Christmastide";
  if (date >= pentecost) return "Season after Pentecost";
  if (date >= easter) return "Easter Season";
  if (date >= ashWed) {
    if (date >= addDays(easter, -7)) return "Holy Week";
    return "Lent";
  }
  if (date >= epiphany) return "Season after the Epiphany";
  return "Christmastide";
}

function shortFeast(name: string): string {
  return name
    .replace(" of Our Lord Jesus Christ", "")
    .replace(" of Our Lord", "")
    .replace(/^The /, "");
}

/** Compact form of a Sunday name: "Second Sunday of Advent" → "2 Advent". */
function shortSunday(name: string): string {
  if (name === "Trinity Sunday") return "Trinity";
  if (name === "Easter Day") return "Easter Day";
  if (name.includes("Palm Sunday")) return "Palm Sunday";
  if (name === "Christmas Day") return "Christmas Day";
  const seasonWord = name.includes("Advent")
    ? "Advent"
    : name.includes("Epiphany")
      ? "Epiphany"
      : name.includes("Lent")
        ? "Lent"
        : name.includes("Easter")
          ? "Easter"
          : name.includes("Pentecost")
            ? "Pentecost"
            : "Christmas";
  if (name.startsWith("Last")) return `Last ${seasonWord}`;
  const first = name.split(" ")[0] ?? "";
  const n = ORDINALS.indexOf(first) + 1;
  return n > 0 ? `${n} ${seasonWord}` : name;
}

const WEEKDAYS = [
  "Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday",
];
const MONTHS = [
  "January", "February", "March", "April", "May", "June", "July",
  "August", "September", "October", "November", "December",
];

export function toKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function fromKey(key: string): Date {
  const [y = 1970, m = 1, d = 1] = key.split("-").map(Number);
  return atMidnight(y, m, d);
}

/** Today in the user's timezone (America/Los_Angeles), as a local Date. */
export function todayLocal(now = new Date()): Date {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Los_Angeles",
    year: "numeric",
    month: "numeric",
    day: "numeric",
  }).formatToParts(now);
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value ?? "1");
  return atMidnight(get("year"), get("month"), get("day"));
}

export function liturgicalDay(input: Date): LiturgicalDay {
  const date = atMidnight(input.getFullYear(), input.getMonth() + 1, input.getDate());
  const weekday = WEEKDAYS[date.getDay()] ?? "";
  const isSunday = date.getDay() === 0;
  const sunday = sundayOnOrBefore(date);
  const sInfo = sundayInfo(sunday);
  const feast = fixedFeast(date) ?? movableFeast(date);
  const season = seasonOf(date);

  // Lectionary year: the cycle that begins at Advent. Year One begins on
  // the First Sunday of Advent preceding an odd-numbered year.
  const advThisYear = adventOne(date.getFullYear());
  const cycleStartYear = date >= advThisYear ? date.getFullYear() : date.getFullYear() - 1;
  const lectionaryYear: LiturgicalDay["lectionaryYear"] =
    (cycleStartYear + 1) % 2 === 1 ? "Year One" : "Year Two";

  let title: string;
  if (isSunday) {
    title = sInfo.name;
  } else if (feast) {
    title = feast;
  } else if (date >= addDays(easterDay(date.getFullYear()), -6) && date < easterDay(date.getFullYear())) {
    title = `${weekday} in Holy Week`;
  } else if (diffDays(date, addDays(easterDay(date.getFullYear()), -46)) >= 0 && diffDays(date, addDays(easterDay(date.getFullYear()), -46)) <= 3 && date < addDays(easterDay(date.getFullYear()), -42)) {
    title = `${weekday} after Ash Wednesday`;
  } else {
    title = `${weekday} in the Week of the ${sInfo.name}`;
  }

  const collectName = isSunday ? sInfo.name : (feast ?? sInfo.name);
  const collectPage = !feast || isSunday ? sInfo.collectPage : null;

  const shortCollect =
    !isSunday && feast ? shortFeast(feast) : shortSunday(sInfo.name);
  let shortTitle: string;
  if (isSunday) {
    shortTitle = shortSunday(sInfo.name);
  } else if (feast) {
    shortTitle = shortFeast(feast);
  } else if (title.includes("Holy Week")) {
    shortTitle = "Holy Week";
  } else if (title.includes("after Ash Wednesday")) {
    shortTitle = "After Ash Wednesday";
  } else {
    shortTitle = `Week of ${shortSunday(sInfo.name)}`;
  }

  // Canticles from the Table of Suggested Canticles, BCP p. 144, taking
  // the Rite Two number where the table gives a pair. Seasonal variants
  // are the table's own: on Sundays the first canticle is 11 in Advent,
  // 14 in Lent, 8 in Eastertide, else 16; the second is 16 in Advent and
  // Lent, else the Te Deum (21) — never in Advent or Lent. Thursdays
  // likewise exchange the Gloria (20) for 19 in Advent and Lent, and
  // Wednesdays and Fridays exchange their first canticle for 14 in Lent.
  const inAdvent = season === "Advent";
  const inLent = season === "Lent" || season === "Holy Week";
  const inEaster = season === "Easter Season";
  const dow = date.getDay();
  let firstN: number;
  let secondN: number;
  if (isSunday || feast) {
    firstN = inAdvent ? 11 : inLent ? 14 : inEaster ? 8 : 16;
    secondN = inAdvent || inLent ? 16 : 21;
  } else if (dow === 1) {
    firstN = 9;
    secondN = 19;
  } else if (dow === 2) {
    firstN = 13;
    secondN = 18;
  } else if (dow === 3) {
    firstN = inLent ? 14 : 11;
    secondN = 16;
  } else if (dow === 4) {
    firstN = 8;
    secondN = inAdvent || inLent ? 19 : 20;
  } else if (dow === 5) {
    firstN = inLent ? 14 : 10;
    secondN = 18;
  } else {
    firstN = 12;
    secondN = 19;
  }

  // The day's liturgical color. Rose on Gaudete Sunday (Advent 3) and
  // Laetare Sunday (Lent 4); red on Pentecost and the martyrs' days the
  // companion names; white/gold in Christmastide and Eastertide and on
  // feasts of our Lord; violet in Advent and Lent; green otherwise.
  const easterThisYear = easterDay(date.getFullYear());
  const ashWedThisYear = addDays(easterThisYear, -46);
  const isGaudete =
    isSunday &&
    inAdvent &&
    Math.floor(diffDays(date, adventOne(date.getFullYear())) / 7) === 2;
  const isLaetare =
    isSunday &&
    season === "Lent" &&
    Math.floor(diffDays(date, addDays(ashWedThisYear, 4)) / 7) === 3;
  const goldFeasts = new Set([
    "The Holy Name of Our Lord Jesus Christ",
    "The Epiphany of Our Lord Jesus Christ",
    "The Presentation of Our Lord",
    "The Annunciation of Our Lord",
    "The Transfiguration of Our Lord",
    "Christmas Day",
    "Ascension Day",
    "Trinity Sunday",
    "All Saints’ Day",
  ]);
  let color: LiturgicalColor;
  if (isGaudete || isLaetare) color = "rose";
  else if (
    feast === "The Day of Pentecost" ||
    feast === "Saint Stephen’s Day" ||
    feast === "The Holy Innocents"
  )
    color = "red";
  else if (
    season === "Christmastide" ||
    season === "Easter Season" ||
    (feast !== null && goldFeasts.has(feast))
  )
    color = "gold";
  else if (inAdvent || inLent) color = "violet";
  else color = "green";
  const colorName = {
    violet: "Violet",
    rose: "Rose",
    gold: "White",
    green: "Green",
    red: "Red",
  }[color];

  const antiphons: Record<string, string> = {
    Advent: "Our King and Savior now draws near: Come, let us adore him.",
    Christmastide: "Alleluia. To us a child is born: Come, let us adore him. Alleluia.",
    Lent: "The Lord is full of compassion and mercy: Come, let us adore him.",
    "Holy Week": "The Lord is full of compassion and mercy: Come, let us adore him.",
    "Easter Season": "Alleluia. The Lord is risen indeed: Come, let us adore him. Alleluia.",
  };

  return {
    dateKey: toKey(date),
    longDate: `${weekday}, ${MONTHS[date.getMonth()]} ${date.getDate()}, ${date.getFullYear()}`,
    weekdayName: weekday,
    isSunday,
    season,
    title,
    collectName,
    shortTitle,
    shortCollect,
    collectPage,
    lectionaryYear,
    feast,
    canticleAfterFirst: canticle(firstN),
    canticleAfterSecond: canticle(secondN),
    color,
    colorName,
    invitatoryAntiphon: antiphons[season] ?? null,
  };
}
