import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  CANTICLES,
  easterDay,
  fromKey,
  liturgicalDay,
  toKey,
  todayLocal,
  type CanticleRef,
  type LiturgicalDay,
} from "./liturgical";
import { lectionaryReadings, psalmPages } from "./lectionary";

/* ------------------------------ text shaping ------------------------------ */

const BOOK_NAMES: Record<string, string> = {
  "Gen.": "Genesis",
  "Exod.": "Exodus",
  "Deut.": "Deuteronomy",
  "1 Chron.": "1 Chronicles",
  "2 Chron.": "2 Chronicles",
  "Neh.": "Nehemiah",
  "Isa.": "Isaiah",
  "Jer.": "Jeremiah",
  "Lam.": "Lamentations",
  "Ezek.": "Ezekiel",
  "Dan.": "Daniel",
  "Hab.": "Habakkuk",
  "Zeph.": "Zephaniah",
  "Zech.": "Zechariah",
  "Mal.": "Malachi",
  "Ecclus.": "Ecclesiasticus",
  "1 Macc.": "1 Maccabees",
  "2 Macc.": "2 Maccabees",
  "Matt.": "Matthew",
  "Rom.": "Romans",
  "1 Cor.": "1 Corinthians",
  "2 Cor.": "2 Corinthians",
  "Gal.": "Galatians",
  "Eph.": "Ephesians",
  "Phil.": "Philippians",
  "Col.": "Colossians",
  "1 Thess.": "1 Thessalonians",
  "2 Thess.": "2 Thessalonians",
  "1 Tim.": "1 Timothy",
  "2 Tim.": "2 Timothy",
  "1 Pet.": "1 Peter",
  "2 Pet.": "2 Peter",
  "Rev.": "Revelation",
};

/** Ranges take en dashes; commas take a following space. */
function shapeRef(s: string): string {
  return s
    .replace(/(\d)\s*-\s*(\d)/g, "$1–$2")
    .replace(/,(?=\S)/g, ", ");
}

function formatOneCitation(part: string): string {
  const m = part.trim().match(/^((?:[1-3]\s)?[A-Za-z]+\.?)\s*:?\s*(.*)$/);
  if (!m) return shapeRef(part.trim());
  const rawBook = (m[1] ?? "").trim();
  const book =
    BOOK_NAMES[rawBook] ?? BOOK_NAMES[`${rawBook}.`] ?? rawBook.replace(/\.$/, "");
  const rest = shapeRef(m[2] ?? "");
  // The space between book and chapter is a non-breaking space.
  return rest ? `${book}\u00A0${rest}` : book;
}

/** "1 Thess. 5:12-28" → "1 Thessalonians 5:12–28", book names spelled
 *  out, en dashes in ranges, a space after commas. */
export function formatCitation(raw: string): string {
  return raw.split(" · ").map(formatOneCitation).join(" · ");
}

export function formatPsalms(raw: string): string {
  return shapeRef(raw.trim());
}

/** How many psalms a psalm list names (portions and alternatives aside). */
function countPsalms(raw: string): number {
  const primary = (raw.split(" or ")[0] ?? "").replace(/[[\]]/g, "");
  return primary
    .split(",")
    .map((x) => x.trim())
    .filter(Boolean).length;
}

function psalmHeadline(raw: string): string {
  const list = formatPsalms(raw);
  return `${countPsalms(raw) === 1 ? "Psalm" : "Psalms"} ${list}`;
}

/** The passage on Bible Gateway (NRSV), in a new tab. */
function bibleHref(formattedCitation: string): string {
  const search = formattedCitation.replace(/\u00A0/g, " ").replace(/–/g, "-");
  return `https://www.biblegateway.com/passage/?search=${encodeURIComponent(
    search,
  )}&version=NRSV`;
}

/** "p. 75" / "pp. 80–82" / "pp. 593, 599", with a non-breaking space
 *  after the abbreviation. */
function pageText(page: string): string {
  return page.includes("–") || page.includes(",")
    ? `pp.\u00A0${page}`
    : `p.\u00A0${page}`;
}

function pageAria(page: string): string {
  if (page.includes(",")) {
    return `pages ${page.split(", ").join(" and ")}`;
  }
  return page.includes("–")
    ? `pages ${page.replace("–", " to ")}`
    : `page ${page}`;
}

function hourLA(): number {
  return Number(
    new Intl.DateTimeFormat("en-US", {
      timeZone: "America/Los_Angeles",
      hour: "numeric",
      hourCycle: "h23",
    }).format(new Date()),
  );
}

/* ---------------------------------- bits ---------------------------------- */

function Chevron({ dir }: { dir: "left" | "right" | "down" | "up" }) {
  const d =
    dir === "left"
      ? "M10 3 5 8l5 5"
      : dir === "right"
        ? "M6 3l5 5-5 5"
        : dir === "down"
          ? "M3 6l5 5 5-5"
          : "M3 10l5-5 5 5";
  return (
    <svg viewBox="0 0 16 16" className="h-5 w-5" fill="none" aria-hidden="true">
      <path
        d={d}
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** Text whose opening quotation mark hangs outside the margin. */
function HangingText({ text }: { text: string }) {
  if (!text.startsWith("“")) return <>{text}</>;
  return (
    <>
      <span className="hang-q" aria-hidden="true">
        “
      </span>
      {text.slice(1)}
    </>
  );
}

/* ------------------------------- flow steps ------------------------------- */

/** One spoken exchange inside a step's sub-sequence: who says it, and
 *  the words themselves, shown in full. */
interface SeqPart {
  speaker?: "Officiant" | "People" | "All" | "Reader";
  text: string;
  /** An italic segment set right after the text (the Dismissal's
   *  "Amen."). */
  em?: string;
  /** A plain segment after the italic one (a scripture reference). */
  after?: string;
}

/** One numbered item of a step's spoken sub-sequence. */
interface SeqItem {
  /** Speaker label for a lone refrain (the antiphon), whose words are
   *  set as verse lines below the label. */
  speaker?: "Antiphon";
  /** This item is the Gloria Patri: it carries the GLORIA PATRI label
   *  above its words instead of a speaker. */
  gloria?: boolean;
  /** The exchanges of this item, in order. */
  parts?: SeqPart[];
  /** Verse lines (the antiphon), set as verse with a hanging quote. */
  verseLines?: string[];
  /** BCP page of this item, shown muted at the right. */
  page?: string;
}

/** A liturgical term explained at its first appearance on the page. */
type TermKey =
  | "antiphon"
  | "invitatory"
  | "canticle"
  | "suffrages"
  | "collect"
  | "gloria"
  | "lectionary year";

interface Step {
  /** Generic label, set as a small sans eyebrow above the title. Never
   *  repeats the name of the group the step sits in. */
  label?: string;
  /** The specific item itself: a citation, psalm list, canticle name. */
  headline: string;
  /** The headline is a lesson citation: link it to the passage. */
  link?: boolean;
  /** A canticle's Latin opening words: italic, on the line below the
   *  English title, its words joined by non-breaking spaces. */
  latin?: string;
  /** A second line of words to be said, in serif roman at body size. */
  detail?: string;
  /** Hang the detail's opening quotation mark into the margin. */
  hangDetail?: boolean;
  /** The detail's source, set small and muted after it (a scripture
   *  reference for the opening sentence). */
  detailRef?: string;
  /** The Gloria Patri, shown in full under the psalms' rubric with
   *  its GLORIA PATRI label above it. */
  gloriaText?: string;
  /** This step carries the page's first Gloria Patri label, which
   *  bears the term's dotted-underline definition. */
  gloriaFirst?: boolean;
  /** A numbered spoken sub-sequence inside the step: the invitatory,
   *  the salutation and suffrages. Every text a rubric once named is
   *  shown here in full. */
  sequence?: SeqItem[];
  /** A direction, set as a rubric: serif italic in rubric red. */
  rubric?: string;
  /** BCP page, or a range "80–82". Absent for lessons (read in a Bible). */
  page?: string;
  /** The step's label carries this term's first appearance. */
  labelTerm?: TermKey;
  /** The step's headline carries this term's first appearance. */
  headlineTerm?: TermKey;
  /** The step's sub-sequence carries this term's first appearance. */
  seqTerm?: TermKey;
}

interface StepGroup {
  name: string;
  steps: Step[];
}

/** A saved override entry for one date, as the Space version's server
 *  returned it. The static site has no server and no saved entries, so
 *  this is always null and the lectionary's appointments stand. */
interface SavedDayEntry {
  morningPsalms: string;
  eveningPsalms: string;
  lessonOne: string;
  lessonTwo: string;
  lessonThree: string;
  collectPage: number | null;
}

function savedEntry(): SavedDayEntry | null {
  return null;
}

/** The day's readings as displayed: the lectionary's appointments, with
 *  any readings already recorded for the date in their place. */
interface DisplayDay {
  morningPsalms: string;
  eveningPsalms: string;
  lessonOne: string;
  lessonTwo: string;
  eveningLesson: string;
}

function canticleStep(c: CanticleRef): Step {
  return {
    label: `Canticle ${c.n}`,
    headline: c.name,
    // Non-breaking spaces throughout: the Latin words never split.
    latin: c.latin.replace(/ /g, "\u00A0"),
    page: String(c.page),
  };
}

/** The invitatory antiphon as two verse lines, breaking at the colon. */
function antiphonLines(antiphon: string): string[] {
  const i = antiphon.indexOf(": ");
  if (i < 0) return [antiphon];
  return [antiphon.slice(0, i + 1), antiphon.slice(i + 2)];
}

const MP_MISSION =
  "“O God, you have made of one blood all the peoples of the earth…”";
const EP_MISSION = "“O God and Father of all, whom the whole heavens adore…”";

/* ------------------------- spoken texts, in full -------------------------- */
/* A rubric never names a text without showing it or giving its page.
 * These are the short fixed texts the offices refer to, transcribed from
 * the BCP e-text (Society of Archbishop Justus): the invitatory Gloria
 * (pp. 80, 117), the Gloria Patri after the psalms (p. 84), the
 * salutation and Suffrages A (pp. 97, 121), and one opening sentence per
 * season (MP pp. 75–78; EP p. 115, with the Lent sentence from p. 76,
 * which Evening Prayer expressly allows). */

const GLORIA_PATRI =
  "Glory to the Father, and to the Son, and to the Holy Spirit: as it was in the beginning, is now, and will be for ever. Amen.";

/** The invitatory Gloria: the same words, with the Alleluia the book
 *  adds except in Lent. The season is worked out here; no rubric about
 *  it is shown. */
function invitatoryGloria(lit: LiturgicalDay): string {
  const inLent = lit.season === "Lent" || lit.season === "Holy Week";
  return inLent ? GLORIA_PATRI : `${GLORIA_PATRI} Alleluia.`;
}

/** Morning Prayer's invitatory as it is actually said: the opening
 *  versicle, the Gloria, the antiphon, Psalm 95, the antiphon again —
 *  each in full, never "the antiphon" or "repeat". */
function morningInvitatory(lit: LiturgicalDay): SeqItem[] {
  const items: SeqItem[] = [
    {
      parts: [
        { speaker: "Officiant", text: "Lord, open our lips." },
        { speaker: "People", text: "And our mouth shall proclaim your praise." },
      ],
      page: "80",
    },
    { gloria: true, parts: [{ text: invitatoryGloria(lit) }], page: "80" },
  ];
  if (lit.invitatoryAntiphon) {
    const lines = antiphonLines(lit.invitatoryAntiphon);
    items.push(
      { speaker: "Antiphon", verseLines: lines },
      { parts: [{ text: "Psalm 95" }], page: "82" },
      { speaker: "Antiphon", verseLines: lines },
    );
  } else {
    items.push({ parts: [{ text: "Psalm 95" }], page: "82" });
  }
  return items;
}

/** Evening Prayer's invitatory: "O God, make speed to save us" (p. 117),
 *  the Gloria, then the Phos hilaron itself (p. 118). */
function eveningInvitatory(lit: LiturgicalDay): SeqItem[] {
  return [
    {
      parts: [
        { speaker: "Officiant", text: "O God, make speed to save us." },
        { speaker: "People", text: "O Lord, make haste to help us." },
      ],
      page: "117",
    },
    { gloria: true, parts: [{ text: invitatoryGloria(lit) }], page: "117" },
    { parts: [{ text: "O Gracious Light" }], page: "118" },
  ];
}

/** Suffrages A, the same set in both offices (MP p. 97, EP p. 121). */
const SUFFRAGES_A: Array<[string, string]> = [
  ["Show us your mercy, O Lord;", "And grant us your salvation."],
  ["Clothe your ministers with righteousness;", "Let your people sing with joy."],
  ["Give peace, O Lord, in all the world;", "For only in you can we live in safety."],
  ["Lord, keep this nation under your care;", "And guide us in the way of justice and truth."],
  ["Let your way be known upon earth;", "Your saving health among all nations."],
  ["Let not the needy, O Lord, be forgotten;", "Nor the hope of the poor be taken away."],
  ["Create in us clean hearts, O God;", "And sustain us with your Holy Spirit."],
];

/** The salutation, the Lord's Prayer by its opening words, and
 *  Suffrages A, as one spoken sequence. `page` is the page the whole
 *  sequence stands on (97 in the morning, 121 in the evening). */
function salutationSequence(page: string): SeqItem[] {
  return [
    {
      parts: [
        { speaker: "Officiant", text: "The Lord be with you." },
        { speaker: "People", text: "And also with you." },
        { speaker: "Officiant", text: "Let us pray." },
      ],
      page,
    },
    {
      parts: [
        {
          speaker: "All",
          text: "Our Father, who art in heaven, hallowed be thy Name, thy kingdom come, thy will be done, on earth as it is in heaven…",
        },
      ],
    },
    ...SUFFRAGES_A.map(
      ([v, r]): SeqItem => ({
        parts: [
          { speaker: "Officiant", text: v },
          { speaker: "People", text: r },
        ],
      }),
    ),
  ];
}

/** The Dismissal, prescribed the same in both offices: the exchange,
 *  then the one closing sentence from 2 Corinthians 13:14 — never the
 *  other two the book offers. From Easter Day through the Day of
 *  Pentecost, "Alleluia, alleluia" is added to both lines of the
 *  exchange; the season is worked out here, with no rubric about it. */
function dismissalSequence(lit: LiturgicalDay): SeqItem[] {
  const date = fromKey(lit.dateKey);
  const easter = easterDay(date.getFullYear());
  const pentecost = new Date(
    easter.getFullYear(),
    easter.getMonth(),
    easter.getDate() + 49,
  );
  const a =
    date >= easter && date <= pentecost ? " Alleluia, alleluia." : "";
  return [
    {
      parts: [
        { speaker: "Officiant", text: `Let us bless the Lord.${a}` },
        { speaker: "People", text: `Thanks be to God.${a}` },
      ],
    },
    {
      parts: [
        {
          speaker: "Officiant",
          text: "The grace of our Lord Jesus Christ, and the love of God, and the fellowship of the Holy Spirit, be with us all evermore. ",
          em: "Amen.",
          after: " (2 Corinthians 13:14)",
        },
      ],
    },
  ];
}

/** The conclusion of every lesson, in both offices: the reader's
 *  declaration and the people's answer, shown inside the lesson step
 *  after its citation. */
function lessonConclusion(): SeqItem[] {
  return [
    {
      parts: [
        { speaker: "Reader", text: "The Word of the Lord." },
        { speaker: "People", text: "Thanks be to God." },
      ],
    },
  ];
}

/** The one prescribed opening sentence for the season, with its
 *  scripture reference: Morning Prayer pp. 75–78, Evening Prayer p. 115
 *  (in Lent, the sentence from p. 76 that Evening Prayer allows). */
function openingSentence(
  office: "morning" | "evening",
  lit: LiturgicalDay,
): { text: string; ref?: string } {
  if (office === "evening") {
    if (lit.season === "Lent" || lit.season === "Holy Week") {
      return {
        text: "“Rend your hearts and not your garments. Return to the Lord your God, for he is gracious and merciful, slow to anger and abounding in steadfast love, and repents of evil.”",
        ref: "Joel 2:13",
      };
    }
    return {
      text: "“Let my prayer be set forth in your sight as incense, the lifting up of my hands as the evening sacrifice.”",
      ref: "Psalm 141:2",
    };
  }
  switch (lit.season) {
    case "Advent":
      return {
        text: "“Watch, for you do not know when the master of the house will come, in the evening, or at midnight, or at cockcrow, or in the morning, lest he come suddenly and find you asleep.”",
        ref: "Mark 13:35, 36",
      };
    case "Christmastide":
      return {
        text: "“Behold, I bring you good news of a great joy which will come to all the people; for to you is born this day in the city of David, a Savior, who is Christ the Lord.”",
        ref: "Luke 2:10, 11",
      };
    case "Season after the Epiphany":
      return {
        text: "“Nations shall come to your light, and kings to the brightness of your rising.”",
        ref: "Isaiah 60:3",
      };
    case "Lent":
      return {
        text: "“Rend your hearts and not your garments. Return to the Lord your God, for he is gracious and merciful, slow to anger and abounding in steadfast love, and repents of evil.”",
        ref: "Joel 2:13",
      };
    case "Holy Week":
      return {
        text: "“All we like sheep have gone astray; we have turned every one to his own way; and the Lord has laid on him the iniquity of us all.”",
        ref: "Isaiah 53:6",
      };
    case "Easter Season":
      return {
        text: "“Alleluia! Christ is risen. The Lord is risen indeed. Alleluia!”",
      };
    default:
      return {
        text: "“Send out your light and your truth, that they may lead me, and bring me to your holy hill and to your dwelling.”",
        ref: "Psalm 43:3",
      };
  }
}

/** Marks the first appearance of each liturgical term in an office's
 *  steps, so it can carry its one-sentence explanation. Terms already
 *  seen (in the office that led the page) are left plain. */
function markTerms(groups: StepGroup[], seen: Set<TermKey>): StepGroup[] {
  const order: TermKey[] = ["invitatory", "antiphon", "canticle", "suffrages", "collect"];
  return groups.map((g) => ({
    ...g,
    steps: g.steps.map((s) => {
      const out = { ...s };
      for (const t of order) {
        if (seen.has(t)) continue;
        if (out.label && new RegExp(t, "i").test(out.label)) {
          out.labelTerm = t;
          seen.add(t);
        } else if (new RegExp(t, "i").test(out.headline)) {
          out.headlineTerm = t;
          seen.add(t);
        } else if (
          out.sequence?.some((it) => it.speaker?.toLowerCase() === t)
        ) {
          out.seqTerm = t;
          seen.add(t);
        }
      }
      return out;
    }),
  }));
}

/** The second collect in Morning Prayer: the BCP names one for Sundays,
 *  Fridays, and Saturdays (pp. 98, 99, 99); other days take Peace (p. 99). */
function morningDayCollect(dow: number): Step {
  if (dow === 0) return { headline: "A Collect for Sundays", page: "98" };
  if (dow === 5) return { headline: "A Collect for Fridays", page: "99" };
  if (dow === 6) return { headline: "A Collect for Saturdays", page: "99" };
  return { headline: "A Collect for Peace", page: "99" };
}

/** The same in Evening Prayer: Sundays, Fridays, and Saturdays are all
 *  named on p. 123, as is the Collect for Peace. */
function eveningDayCollect(dow: number): Step {
  if (dow === 0) return { headline: "A Collect for Sundays", page: "123" };
  if (dow === 5) return { headline: "A Collect for Fridays", page: "123" };
  if (dow === 6) return { headline: "A Collect for Saturdays", page: "123" };
  return { headline: "A Collect for Peace", page: "123" };
}

function morningGroups(
  lit: LiturgicalDay,
  day: DisplayDay,
  collectPage: number | null,
  dow: number,
): StepGroup[] {
  const psalms = day.morningPsalms.trim();
  const psalmPg = psalmPages(psalms).join(", ");
  const gloria =
    countPsalms(psalms) === 1
      ? "Sit. Say the Gloria Patri after the psalm."
      : "Sit. Say the Gloria Patri after each psalm.";
  const sentence = openingSentence("morning", lit);
  return [
    {
      name: "Opening",
      steps: [
        {
          headline: "Opening Sentence",
          detail: sentence.text,
          hangDetail: true,
          detailRef: sentence.ref,
          rubric: "Stand.",
          page: "75",
        },
        { headline: "Confession of Sin", rubric: "Kneel.", page: "79" },
        {
          label: "Invitatory",
          headline: "Psalm 95",
          latin: "Venite,\u00A0exultemus",
          sequence: morningInvitatory(lit),
          rubric: "Stand.",
          page: "80–82",
        },
      ],
    },
    {
      name: "Psalter",
      steps: [
        {
          headline: psalms ? psalmHeadline(psalms) : "The Psalms",
          rubric: gloria,
          gloriaText: GLORIA_PATRI,
          page: psalmPg || "585",
        },
      ],
    },
    {
      name: "The Word",
      steps: [
        {
          label: "The First Lesson",
          headline: formatCitation(day.lessonOne.trim()),
          link: true,
          rubric: "Sit.",
          sequence: lessonConclusion(),
        },
        { ...canticleStep(lit.canticleAfterFirst), rubric: "Stand." },
        {
          label: "The Second Lesson",
          headline: formatCitation(day.lessonTwo.trim()),
          link: true,
          rubric: "Sit.",
          sequence: lessonConclusion(),
        },
        { ...canticleStep(lit.canticleAfterSecond), rubric: "Stand." },
        { headline: "The Apostles’ Creed", rubric: "Stand.", page: "96" },
      ],
    },
    {
      name: "The Prayers",
      steps: [
        {
          label: "Salutation & Lord’s Prayer",
          headline: "Suffrages A",
          sequence: salutationSequence("97"),
          rubric: "Kneel.",
          page: "97",
        },
        {
          label: "The Collect of the Day",
          headline: lit.collectName,
          page: collectPage ? String(collectPage) : "211",
        },
        morningDayCollect(dow),
        {
          headline: "Prayer for Mission",
          detail: MP_MISSION,
          hangDetail: true,
          page: "100",
        },
        {
          headline: "Intercessions",
          rubric:
            "Pray in your own words for the Church, the world, those in need, and the departed.",
          page: "101",
        },
        { headline: "The General Thanksgiving", page: "101" },
        { headline: "A Prayer of St. Chrysostom", page: "102" },
        {
          headline: "The Dismissal",
          sequence: dismissalSequence(lit),
          page: "102",
        },
      ],
    },
  ];
}

function eveningGroups(
  lit: LiturgicalDay,
  day: DisplayDay,
  collectPage: number | null,
  dow: number,
): StepGroup[] {
  const psalms = day.eveningPsalms.trim();
  const psalmPg = psalmPages(psalms).join(", ");
  const gloria =
    countPsalms(psalms) === 1
      ? "Sit. Say the Gloria Patri after the psalm."
      : "Sit. Say the Gloria Patri after each psalm.";
  // The evening's readings: usually one (in Year One, the Gospel). With
  // one reading, the one canticle is the Magnificat (p. 145, note). Only
  // when two readings are used does the Magnificat follow the first and
  // the Nunc dimittis the second.
  const sentence = openingSentence("evening", lit);
  const lessons = day.eveningLesson
    .split(" · ")
    .map((s) => s.trim())
    .filter(Boolean);
  const magnificat = CANTICLES[15] ?? lit.canticleAfterFirst;
  const nuncDimittis = CANTICLES[17] ?? lit.canticleAfterSecond;
  const wordSteps: Step[] =
    lessons.length >= 2
      ? [
          {
            label: "The First Lesson",
            headline: formatCitation(lessons[0] ?? ""),
            link: true,
            rubric: "Sit.",
            sequence: lessonConclusion(),
          },
          // In Evening Prayer the canticles are printed in the office
          // itself: Magnificat p. 119, Nunc dimittis p. 120.
          { ...canticleStep(magnificat), rubric: "Stand.", page: "119" },
          {
            label: "The Second Lesson",
            headline: formatCitation(lessons.slice(1).join(" · ")),
            link: true,
            rubric: "Sit.",
            sequence: lessonConclusion(),
          },
          { ...canticleStep(nuncDimittis), rubric: "Stand.", page: "120" },
        ]
      : [
          {
            label: "The Lesson",
            headline: formatCitation(lessons[0] ?? ""),
            link: true,
            rubric: "Sit.",
            sequence: lessonConclusion(),
          },
          { ...canticleStep(magnificat), rubric: "Stand.", page: "119" },
        ];
  return [
    {
      name: "Opening",
      steps: [
        {
          headline: "Opening Sentence",
          detail: sentence.text,
          hangDetail: true,
          detailRef: sentence.ref,
          rubric: "Stand.",
          page: "115",
        },
        { headline: "Confession of Sin", rubric: "Kneel.", page: "116" },
        {
          label: "Invitatory",
          headline: "O Gracious Light",
          latin: "Phos\u00A0hilaron",
          sequence: eveningInvitatory(lit),
          rubric: "Stand.",
          page: "117–118",
        },
      ],
    },
    {
      name: "Psalter",
      steps: [
        {
          headline: psalms ? psalmHeadline(psalms) : "The Psalms",
          rubric: gloria,
          gloriaText: GLORIA_PATRI,
          page: psalmPg || "585",
        },
      ],
    },
    {
      name: "The Word",
      steps: [
        ...wordSteps,
        { headline: "The Apostles’ Creed", rubric: "Stand.", page: "120" },
      ],
    },
    {
      name: "The Prayers",
      steps: [
        {
          label: "Salutation & Lord’s Prayer",
          headline: "Suffrages A",
          sequence: salutationSequence("121"),
          rubric: "Kneel.",
          page: "121",
        },
        {
          label: "The Collect of the Day",
          headline: lit.collectName,
          page: collectPage ? String(collectPage) : "211",
        },
        eveningDayCollect(dow),
        { headline: "A Collect for Aid against Perils", page: "124" },
        {
          headline: "Prayer for Mission",
          detail: EP_MISSION,
          hangDetail: true,
          page: "124",
        },
        {
          headline: "Intercessions",
          rubric:
            "Pray in your own words for the Church, the world, those in need, and the departed.",
          page: "125",
        },
        { headline: "The General Thanksgiving", page: "125" },
        { headline: "A Prayer of St. Chrysostom", page: "126" },
        {
          headline: "The Dismissal",
          sequence: dismissalSequence(lit),
          page: "126",
        },
      ],
    },
  ];
}

/* ------------------------------ office section ----------------------------- */

/** Responsive tier, measured on the main column in em so a large system
 *  text size moves the layout to a denser tier by itself. */
type Tier = "wide" | "phone" | "compact" | "watch";

/* --------------------------- glossary terms ------------------------------- */

const TERM_DEFS: Record<TermKey, string> = {
  gloria:
    "A short hymn of praise to the Trinity, said at the end of psalms and canticles.",
  antiphon:
    "A short refrain said before and after a psalm, setting its theme for the season.",
  invitatory:
    "The opening call to worship — “Lord, open our lips” and Psalm 95 — that begins the office.",
  canticle:
    "A song from Scripture, other than a psalm, said after a lesson in response to it.",
  suffrages:
    "A series of short petitions for the Church and the world, begun by the officiant and answered by the people.",
  collect:
    "A short prayer that gathers the theme of the day into a single petition, ending through Jesus Christ.",
  "lectionary year":
    "The Daily Office has its own two-year cycle — Year One and Year Two — for the daily readings (pp. 936–1001). The Years A, B, and C on p. 888 belong to the Sunday and holy day Lectionary, a separate three-year cycle.",
};

/** A liturgical term at its first appearance: dotted underline in muted
 *  ink; tapping it opens a one-sentence definition. */
function Term({ term, children }: { term: TermKey; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const name =
    term === "gloria"
      ? "Gloria Patri"
      : term.charAt(0).toUpperCase() + term.slice(1);
  return (
    <span className="term-wrap">
      <button
        type="button"
        className="term"
        aria-expanded={open}
        aria-label={`${name}: definition`}
        onClick={(e) => {
          e.stopPropagation();
          setOpen((v) => !v);
        }}
      >
        {children}
      </button>
      {open ? (
        <span className="term-pop" role="note">
          <strong className="font-semibold">{name}: </strong>
          {TERM_DEFS[term]}
        </span>
      ) : null}
    </span>
  );
}

/** Text with the term word inside it wrapped as a tappable Term. */
function TermText({ text, term }: { text: string; term: TermKey }) {
  const i = text.toLowerCase().indexOf(term);
  if (i < 0) return <>{text}</>;
  return (
    <>
      {text.slice(0, i)}
      <Term term={term}>{text.slice(i, i + term.length)}</Term>
      {text.slice(i + term.length)}
    </>
  );
}

/* ------------------------- Latin and Greek glosses ----------------------- */

/** A literal English gloss for every Latin or Greek title the offices
 *  use, keyed by the title's opening words. Greek titles are tagged so
 *  they are not taken for Latin. */
const LATIN_GLOSSES: Record<string, { gloss: string; greek?: boolean }> = {
  "Venite, exultemus": { gloss: "Come, let us rejoice" },
  Jubilate: { gloss: "Be joyful" },
  "Phos hilaron": { gloss: "Joyous light", greek: true },
  Magnificat: { gloss: "My soul magnifies" },
  "Nunc dimittis": { gloss: "Now you dismiss" },
  Benedictus: { gloss: "Blessed be the Lord God" },
  "Benedictus Dominus Deus": { gloss: "Blessed be the Lord God" },
  "Benedictus es, Domine": { gloss: "Blessed are you, Lord" },
  Benedicite: { gloss: "Bless the Lord, all you works of the Lord" },
  "Benedicite, omnia opera Domini": {
    gloss: "Bless the Lord, all you works of the Lord",
  },
  "Ecce, Deus": { gloss: "Behold, God" },
  "Surge, illuminare": { gloss: "Arise, shine" },
  "Quaerite Dominum": { gloss: "Seek the Lord" },
  "Cantemus Domino": { gloss: "Let us sing to the Lord" },
  "Dignus es": { gloss: "You are worthy" },
  "Magna et mirabilia": { gloss: "Great and wonderful" },
  "Gloria in excelsis": { gloss: "Glory in the highest" },
  "Te Deum laudamus": { gloss: "We praise you, O God" },
  "Kyrie Pantokrator": { gloss: "Lord Almighty", greek: true },
  "Pascha nostrum": { gloss: "Our Passover" },
  "Gloria Patri": { gloss: "Glory to the Father" },
};

/** A Latin or Greek title with its gloss: the italic original (its
 *  words joined by non-breaking spaces, so it never breaks inside),
 *  a thin em dash, then the gloss in roman, muted ink, in curly
 *  quotes — on the same line where it fits, wrapping whole below it
 *  where it does not. Greek titles carry a small "Greek" tag. */
function LatinLine({ latin }: { latin: string }) {
  const g = LATIN_GLOSSES[latin.replace(/\u00A0/g, " ")];
  return (
    <p className="t-body mt-0.5 font-book">
      <span className="italic">{latin}</span>
      {g ? <span className="latin-gloss"> — “{g.gloss}”</span> : null}
      {g?.greek ? <span className="greek-tag">Greek</span> : null}
    </p>
  );
}

/** The GLORIA PATRI label set above the Gloria's words wherever they
 *  appear, in the speaker-label style, with its gloss. The page's
 *  first label carries the term's definition. */
function GloriaLabel({ withTerm }: { withTerm?: boolean }) {
  return (
    <span className="speaker">
      {withTerm ? (
        <Term term="gloria">Gloria Patri</Term>
      ) : (
        "Gloria Patri"
      )}
      {" · "}
      <span className="gloss-in-label">“Glory to the Father”</span>
    </span>
  );
}

/** The Gloria Patri under the psalms: its label, then the full text
 *  in roman serif directly below. */
function GloriaBlock({
  text,
  withTerm,
  large,
}: {
  text: string;
  withTerm?: boolean;
  large?: boolean;
}) {
  return (
    <div className="mt-1">
      <p>
        <GloriaLabel withTerm={withTerm} />
      </p>
      <p
        className={`gloria-text mt-0.5 font-book leading-relaxed ${
          large ? "" : "text-[0.8125rem]"
        }`}
      >
        {text}
      </p>
    </div>
  );
}

/** Flags the first Gloria-bearing step in page order, so its label —
 *  and only its label — carries the term's definition. The shared
 *  state object carries the "already flagged" bit across offices. */
function markGloriaFirst(
  groups: StepGroup[],
  state: { done: boolean },
): StepGroup[] {
  return groups.map((g) => ({
    ...g,
    steps: g.steps.map((s) => {
      if (state.done) return s;
      const inSequence = Boolean(s.sequence?.some((it) => it.gloria));
      if (!s.gloriaText && !inSequence) return s;
      state.done = true;
      return { ...s, gloriaFirst: true };
    }),
  }));
}

/* --------------------------- spoken sub-sequence -------------------------- */

/** A step's numbered spoken sub-sequence: speaker labels in sans small
 *  caps, the words in roman serif, page numbers muted at the right. At
 *  compact width the speaker labels take their own line (theme.css). */
function Sequence({
  items,
  markAntiphon,
  gloriaTerm,
}: {
  items: SeqItem[];
  markAntiphon?: boolean;
  gloriaTerm?: boolean;
}) {
  return (
    <ol className="seq font-book">
      {items.map((it, i) => (
        <li key={i} className="seq-item">
          <span className="seq-num" aria-hidden="true">
            {i + 1}
          </span>
          <div className="min-w-0">
            {it.speaker ? (
              <p className="seq-part">
                <span className="speaker">
                  {markAntiphon && it.speaker === "Antiphon" ? (
                    <Term term="antiphon">Antiphon</Term>
                  ) : (
                    it.speaker
                  )}
                </span>
              </p>
            ) : null}
            {it.gloria ? (
              <p className="seq-part">
                <GloriaLabel withTerm={gloriaTerm} />
              </p>
            ) : null}
            {it.verseLines
              ? it.verseLines.map((ln, j) => (
                  <p key={`${ln}-${j}`} className="verse-line">
                    {j === 0 ? <HangingText text={`“${ln}`} /> : ln}
                    {j === (it.verseLines?.length ?? 0) - 1 ? "”" : null}
                  </p>
                ))
              : null}
            {it.parts?.map((p, j) => (
              <p key={j} className="seq-part">
                {p.speaker ? (
                  <span className="speaker">{p.speaker}</span>
                ) : null}
                <span>
                  {p.text}
                  {p.em ? <em>{p.em}</em> : null}
                  {p.after ?? null}
                </span>
              </p>
            ))}
          </div>
          {it.page ? (
            <span className="seq-page lnum" aria-label={pageAria(it.page)}>
              {pageText(it.page)}
            </span>
          ) : null}
        </li>
      ))}
    </ol>
  );
}

function Headline({ step, plain }: { step: Step; plain?: boolean }) {
  if (!step.link || plain) {
    return step.headlineTerm && !plain ? (
      <TermText text={step.headline} term={step.headlineTerm} />
    ) : (
      <>{step.headline}</>
    );
  }
  const parts = step.headline.split(" · ");
  return (
    <>
      {parts.map((p, i) => (
        <span key={`${p}-${i}`}>
          {i > 0 ? " · " : null}
          <a
            href={bibleHref(p)}
            target="_blank"
            rel="noreferrer"
            onClick={(e) => e.stopPropagation()}
            className="cite-link"
          >
            {p}
            {/* An inline SVG in currentColor, not the ↗ character: iOS
                draws U+2197 as a color emoji even with the text-style
                selector in some stacks, and the SVG never can be. */}
            <span aria-hidden="true" className="cite-arrow">
              {"\u2009"}
              <svg
                viewBox="0 0 16 16"
                fill="none"
                focusable="false"
                className="cite-arrow-svg"
              >
                <path
                  d="M4.5 11.5 11.5 4.5M6.2 4.5h5.3v5.3"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </span>
            <span className="sr-only">(opens passage)</span>
          </a>
        </span>
      ))}
    </>
  );
}

function OfficeSection({
  office,
  heading,
  groups,
  tier,
  registerGroup,
}: {
  office: "morning" | "evening";
  heading: string;
  groups: StepGroup[];
  tier: Tier;
  registerGroup: (key: string) => (el: HTMLElement | null) => void;
}) {
  if (tier === "watch") {
    // Watch: each step is a card, page number first and largest; step
    // labels fold into the title; lessons are plain citations.
    let wOffset = 0;
    return (
      <section aria-label={heading}>
        {groups.map((g) => {
          const start = wOffset;
          wOffset += g.steps.length;
          return (
            <div key={g.name}>
              <div className="watch-group" aria-hidden="true">
                <span className="rule" />
                <span className="watch-group-label">{g.name}</span>
                <span className="rule" />
              </div>
              {g.steps.map((s, i) => {
                const idx = start + i;
                const title =
                  s.label && s.label !== g.name
                    ? `${s.label} · ${s.headline}`
                    : s.headline;
                return (
                  <div key={`${s.headline}-${idx}`}>
                    <div className="watch-card">
                      {s.page ? (
                        <p className="watch-page lnum font-book">{pageText(s.page)}</p>
                      ) : null}
                      <p className="t-step mt-1 font-book font-semibold">
                        <Headline step={{ ...s, headline: title }} plain />
                      </p>
                      {s.latin ? <LatinLine latin={s.latin} /> : null}
                      {s.detail ? (
                        <p className="t-body mt-0.5 font-book">
                          {s.hangDetail ? (
                            <HangingText text={s.detail} />
                          ) : (
                            s.detail
                          )}
                          {s.detailRef ? (
                            <span className="text-[var(--dim)]">
                              {" "}
                              {s.detailRef}
                            </span>
                          ) : null}
                        </p>
                      ) : null}
                      {s.rubric ? (
                        <p className="rubric mt-1 text-[0.8125rem]">{s.rubric}</p>
                      ) : null}
                      {s.gloriaText ? (
                        <GloriaBlock
                          text={s.gloriaText}
                          withTerm={s.gloriaFirst}
                          large
                        />
                      ) : null}
                    </div>
                    {/* A step's spoken sub-sequence: each item is its
                        own card, its page the largest thing on it. */}
                    {s.sequence?.map((it, j) => (
                      <div key={j} className="watch-card">
                        {it.page ? (
                          <p className="watch-page lnum font-book">
                            {pageText(it.page)}
                          </p>
                        ) : null}
                        {it.speaker ? (
                          <p className="speaker mt-1">{it.speaker}</p>
                        ) : null}
                        {it.gloria ? (
                          <p className="mt-1">
                            <GloriaLabel withTerm={s.gloriaFirst} />
                          </p>
                        ) : null}
                        {it.verseLines
                          ? it.verseLines.map((ln, k) => (
                              <p
                                key={`${ln}-${k}`}
                                className="verse-line t-body font-book"
                              >
                                {k === 0 ? (
                                  <HangingText text={`“${ln}`} />
                                ) : (
                                  ln
                                )}
                                {k === (it.verseLines?.length ?? 0) - 1
                                  ? "”"
                                  : null}
                              </p>
                            ))
                          : null}
                        {it.parts?.map((p, k) => (
                          <p key={k} className="t-body spoken mt-0.5 font-book">
                            {p.speaker ? (
                              <span className="speaker">{p.speaker} </span>
                            ) : null}
                            {p.text}
                            {p.em ? <em>{p.em}</em> : null}
                            {p.after ?? null}
                          </p>
                        ))}
                      </div>
                    ))}
                  </div>
                );
              })}
            </div>
          );
        })}
      </section>
    );
  }

  let offset = 0;
  return (
    <section aria-label={heading} className="mt-10">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="t-office font-book font-semibold">{heading}</h2>
        <span className="text-sm text-[var(--dim)]">Rite Two</span>
      </div>
      <p className="rubric t-body mt-1">
        Praying alone? Say every part, Officiant and People.
      </p>
      {groups.map((g) => {
        const start = offset;
        offset += g.steps.length;
        return (
          <div
            key={g.name}
            ref={registerGroup(`${office}:${g.name}`)}
            className={start === 0 ? "mt-4" : "mt-7"}
          >
            <div className="group-head">
              <h3 className="group-label font-book">{g.name}</h3>
              <span className="group-rule" aria-hidden="true" />
            </div>
            <ol className="mt-1">
              {g.steps.map((s, i) => {
                const idx = start + i;
                const pageLead = tier === "compact" && s.page;
                return (
                  <li key={`${s.headline}-${idx}`}>
                    <div className={`step ${s.label ? "has-label" : ""}`}>
                      {s.label ? (
                        <p className="step-label">
                          <span>
                            {s.labelTerm ? (
                              <TermText text={s.label} term={s.labelTerm} />
                            ) : (
                              s.label
                            )}
                          </span>
                        </p>
                      ) : null}
                      <span
                        aria-hidden="true"
                        className="s-num lnum font-book text-[0.9375rem] font-semibold text-[var(--dim)]"
                      >
                        {idx + 1}
                      </span>
                      <div className="s-main">
                        <div className="s-titleline">
                          <p className="t-step font-book font-semibold">
                            <Headline step={s} />
                          </p>
                          {s.page && tier !== "compact" ? (
                            <span
                              aria-label={pageAria(s.page)}
                              className="step-page lnum font-book"
                            >
                              {pageText(s.page)}
                            </span>
                          ) : null}
                        </div>
                        {s.latin ? <LatinLine latin={s.latin} /> : null}
                        {s.detail ? (
                          <p className="t-body spoken mt-0.5 font-book">
                            {s.hangDetail ? (
                              <HangingText text={s.detail} />
                            ) : (
                              s.detail
                            )}
                            {s.detailRef ? (
                              <span className="text-[var(--dim)]">
                                {" "}
                                {s.detailRef}
                              </span>
                            ) : null}
                          </p>
                        ) : null}
                        {pageLead || s.rubric ? (
                          <p className="t-body mt-0.5">
                            {pageLead ? (
                              <span className="lnum font-book text-[var(--dim)]">
                                {pageText(s.page ?? "")} ·{" "}
                              </span>
                            ) : null}
                            {s.rubric ? (
                              <span className="rubric">{s.rubric}</span>
                            ) : null}
                          </p>
                        ) : null}
                        {s.gloriaText ? (
                          <GloriaBlock
                            text={s.gloriaText}
                            withTerm={s.gloriaFirst}
                          />
                        ) : null}
                        {s.sequence ? (
                          <Sequence
                            items={s.sequence}
                            markAntiphon={s.seqTerm === "antiphon"}
                            gloriaTerm={s.gloriaFirst}
                          />
                        ) : null}
                      </div>
                    </div>
                  </li>
                );
              })}
            </ol>
          </div>
        );
      })}
    </section>
  );
}

/* ---------------------------------- app ----------------------------------- */

const MONTHS_SHORT = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
];

const WEEKDAY_3 = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const WEEKDAY_1 = ["S", "M", "T", "W", "T", "F", "S"];

/** "2 Advent" → "Advent 2"; names without a number pass through. */
function weekName(shortCollect: string): string {
  const m = shortCollect.match(/^(\d+) (.+)$/);
  return m ? `${m[2]} ${m[1]}` : shortCollect;
}

/** "2 Advent" → "Adv 2", for the one-line watch header. */
function watchSeason(shortCollect: string): string {
  const m = shortCollect.match(/^(\d+) (.+)$/);
  if (!m) return shortCollect;
  return `${(m[2] ?? "").slice(0, 3)} ${m[1]}`;
}

function weekRange(start: Date, end: Date): string {
  const a = `${MONTHS_SHORT[start.getMonth()]} ${start.getDate()}`;
  if (start.getMonth() === end.getMonth()) {
    return `${a}–${end.getDate()}`;
  }
  return `${a}–${MONTHS_SHORT[end.getMonth()]} ${end.getDate()}`;
}

export function App() {
  const todayKey = toKey(todayLocal());
  const [selectedKey, setSelectedKey] = useState<string>(todayKey);
  const [morningOpen, setMorningOpen] = useState(false);
  const [nowHour] = useState(hourLA);
  const [watchOther, setWatchOther] = useState(false);

  /* Responsive tier: measured on the main column, in em, so the layout
     follows the column width and the system text size together. */
  const colRef = useRef<HTMLDivElement>(null);
  const [tier, setTier] = useState<Tier>("phone");
  useEffect(() => {
    const el = colRef.current;
    if (!el) return;
    const measure = () => {
      const rootFs =
        parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
      const w = el.clientWidth / rootFs;
      setTier(w < 17.5 ? "watch" : w < 22.5 ? "compact" : w < 48 ? "phone" : "wide");
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
    // Re-run when the tier flips: the watch layout mounts a different
    // root element, and the observer must follow it.
  }, [tier]);

  /* On the watch the Digital Crown moves step by step. */
  useEffect(() => {
    if (tier !== "watch") return;
    const el = document.documentElement;
    const prev = el.style.scrollSnapType;
    el.style.scrollSnapType = "y proximity";
    return () => {
      el.style.scrollSnapType = prev;
    };
  }, [tier]);

  const selected = fromKey(selectedKey);
  const lit = liturgicalDay(selected);
  const isToday = selectedKey === todayKey;
  const dow = selected.getDay();

  const entry = savedEntry();

  useEffect(() => {
    setMorningOpen(false);
    setWatchOther(false);
  }, [selectedKey]);

  // Week strip: Sunday–Saturday of the selected week. The liturgical
  // week opens on Sunday, as the day titles name their week.
  const sunday = fromKey(selectedKey);
  sunday.setDate(sunday.getDate() - sunday.getDay());
  const weekDays = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(sunday);
    d.setDate(sunday.getDate() + i);
    return d;
  });
  const shiftWeeks = (n: number) => {
    const d = fromKey(selectedKey);
    d.setDate(d.getDate() + 7 * n);
    setSelectedKey(toKey(d));
  };
  const shiftDays = (n: number) => {
    const d = fromKey(selectedKey);
    d.setDate(d.getDate() + n);
    setSelectedKey(toKey(d));
  };

  // The week is named for the Sunday that opens it — the first day of
  // the strip — as the day titles name their week.
  const weekLabel = `${weekName(liturgicalDay(sunday).shortCollect)} · ${weekRange(sunday, weekDays[6] ?? sunday)}`;

  const collectPage = entry?.collectPage ?? lit.collectPage;

  // The day's readings: appointed by the lectionary, with anything
  // already recorded for this date standing in its place.
  const readings = lectionaryReadings(selected, lit);
  const pick = (saved: string | undefined, auto: string | undefined) =>
    saved?.trim() ? saved : (auto ?? "");
  const display: DisplayDay = {
    morningPsalms: pick(entry?.morningPsalms, readings?.morningPsalms),
    eveningPsalms: pick(entry?.eveningPsalms, readings?.eveningPsalms),
    lessonOne: pick(entry?.lessonOne, readings?.lessonOne),
    lessonTwo: pick(entry?.lessonTwo, readings?.lessonTwo),
    eveningLesson: pick(entry?.lessonThree, readings?.eveningLesson),
  };

  // After 15:00, Evening Prayer leads — by the clock alone.
  const eveningFirst = isToday && nowHour >= 15;

  // Glossary terms are explained at their first appearance on the
  // page: both offices share one seen-set, consumed in page order —
  // the office that leads marks its terms first. The first Gloria
  // Patri label on the page is flagged the same way.
  const termSeen = new Set<TermKey>();
  const gloriaState = { done: false };
  const rawMorning = morningGroups(lit, display, collectPage, dow);
  const rawEvening = eveningGroups(lit, display, collectPage, dow);
  let mGroups: StepGroup[];
  let eGroups: StepGroup[];
  if (eveningFirst) {
    eGroups = markGloriaFirst(markTerms(rawEvening, termSeen), gloriaState);
    mGroups = markGloriaFirst(markTerms(rawMorning, termSeen), gloriaState);
  } else {
    mGroups = markGloriaFirst(markTerms(rawMorning, termSeen), gloriaState);
    eGroups = markGloriaFirst(markTerms(rawEvening, termSeen), gloriaState);
  }

  /* Sticky office/group bar: phone and compact sizes only. */
  const groupEls = useRef(new Map<string, HTMLElement>());
  const registerGroup =
    (key: string) =>
    (el: HTMLElement | null): void => {
      if (el) groupEls.current.set(key, el);
      else groupEls.current.delete(key);
    };
  const [bar, setBar] = useState<{ office: string; group: string } | null>(null);
  useEffect(() => {
    let raf = 0;
    const update = () => {
      const items = [...groupEls.current.entries()]
        .map(([key, el]) => ({ key, top: el.getBoundingClientRect().top }))
        .filter((i) => i.top <= 120)
        .sort((a, b) => b.top - a.top);
      const first = items[0];
      if (first) {
        const [office, group] = first.key.split(":");
        setBar({
          office: office === "morning" ? "Morning Prayer" : "Evening Prayer",
          group: group ?? "",
        });
      } else {
        setBar(null);
      }
    };
    const onScroll = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(update);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    update();
    return () => {
      window.removeEventListener("scroll", onScroll);
      cancelAnimationFrame(raf);
    };
  }, [selectedKey, eveningFirst, morningOpen, tier]);

  const morningSection = (
    <OfficeSection
      office="morning"
      heading="Morning Prayer"
      groups={mGroups}
      tier={tier}
      registerGroup={registerGroup}
    />
  );

  const eveningSection = (
    <OfficeSection
      office="evening"
      heading="Evening Prayer"
      groups={eGroups}
      tier={tier}
      registerGroup={registerGroup}
    />
  );

  /* ------------------------------- watch tier ------------------------------ */

  if (tier === "watch") {
    const baseOffice: "morning" | "evening" = nowHour >= 15 ? "evening" : "morning";
    const shownOffice = watchOther
      ? baseOffice === "morning"
        ? "evening"
        : "morning"
      : baseOffice;
    const prevDay = fromKey(selectedKey);
    prevDay.setDate(prevDay.getDate() - 1);
    const nextDay = fromKey(selectedKey);
    nextDay.setDate(nextDay.getDate() + 1);
    return (
      <div
        ref={colRef}
        data-liturgy={lit.color}
        data-tier="watch"
        className="cq min-h-screen bg-[var(--bg)] text-[var(--text)]"
      >
        <main className="pb-safe mx-auto w-full px-2 pt-3">
          <p className="text-center text-sm font-semibold">
            {watchSeason(lit.shortCollect)} ·{" "}
            {WEEKDAY_3[selected.getDay()] ?? ""} {selected.getDate()} ·{" "}
            {shownOffice === "morning" ? "Morning" : "Evening"}
          </p>
          {shownOffice === "morning" ? morningSection : eveningSection}
          <button
            type="button"
            onClick={() => setWatchOther((v) => !v)}
            className="mt-6 flex min-h-11 w-full items-center justify-center text-sm font-semibold text-[var(--accent)]"
          >
            {shownOffice === "morning" ? "Evening Prayer ›" : "‹ Morning Prayer"}
          </button>
          <div className="mt-2 flex gap-2">
            <button
              type="button"
              onClick={() => shiftDays(-1)}
              className="flex min-h-11 flex-1 items-center justify-center rounded-full border border-[var(--border)] text-sm font-semibold"
            >
              ‹ {WEEKDAY_3[prevDay.getDay()] ?? ""}
            </button>
            <button
              type="button"
              onClick={() => shiftDays(1)}
              className="flex min-h-11 flex-1 items-center justify-center rounded-full border border-[var(--border)] text-sm font-semibold"
            >
              {WEEKDAY_3[nextDay.getDay()] ?? ""} ›
            </button>
          </div>
          {/* Clears the host's floating tab bar. */}
          <div aria-hidden="true" className="h-28" />
        </main>
      </div>
    );
  }

  /* ------------------------------ other tiers ------------------------------ */

  const morningSummary = (
    <div className="mt-10 border-y border-[var(--border)] py-2">
      <button
        type="button"
        aria-expanded={morningOpen}
        onClick={() => setMorningOpen((v) => !v)}
        className="flex min-h-11 w-full items-center gap-3 text-left"
      >
        <span className="eyebrow shrink-0 text-[var(--dim)]">Morning Prayer</span>
        <span className="min-w-0 flex-1 truncate font-book text-base">
          {[
            display.morningPsalms.trim()
              ? psalmHeadline(display.morningPsalms)
              : null,
            formatCitation(display.lessonOne.trim()),
            formatCitation(display.lessonTwo.trim()),
          ]
            .filter(Boolean)
            .join(" · ")}
        </span>
        <span className="shrink-0 text-[var(--dim)]">
          <Chevron dir={morningOpen ? "up" : "down"} />
        </span>
      </button>
    </div>
  );

  return (
    <div
      ref={colRef}
      data-liturgy={lit.color}
      data-tier={tier}
      className="cq min-h-screen bg-[var(--bg)] text-[var(--text)]"
    >
      {bar && (tier === "phone" || tier === "compact") ? (
        <div className="sticky-bar fixed inset-x-0 top-0 z-30 border-b border-[var(--border)] bg-[var(--bg)]">
          <div className="pt-safe mx-auto flex min-h-9 w-full max-w-2xl items-center px-4 py-1">
            <p className="text-[0.8125rem] font-semibold">
              {bar.office} · {bar.group}
            </p>
          </div>
        </div>
      ) : null}
      <main
        className={`pb-safe mx-auto w-full px-4 pt-6 ${
          tier === "wide" ? "max-w-[34rem]" : "max-w-2xl"
        }`}
      >
        {/* Week navigation */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            aria-label="Previous week"
            onClick={() => shiftWeeks(-1)}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-[var(--text)]"
          >
            <Chevron dir="left" />
          </button>
          <p className="min-w-0 flex-1 text-center text-[0.9375rem] font-semibold">
            {weekLabel}
          </p>
          <button
            type="button"
            aria-label="Next week"
            onClick={() => shiftWeeks(1)}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-[var(--text)]"
          >
            <Chevron dir="right" />
          </button>
        </div>

        {/* Week strip */}
        <div className="mt-3 grid grid-cols-7 gap-1" role="group" aria-label="Week">
          {weekDays.map((d) => {
            const k = toKey(d);
            const active = k === selectedKey;
            const isT = k === todayKey;
            const sunday = d.getDay() === 0;
            const dayLit = liturgicalDay(d);
            return (
              <button
                key={k}
                type="button"
                onClick={() => setSelectedKey(k)}
                aria-label={dayLit.longDate}
                aria-pressed={active}
                aria-current={isT ? "date" : undefined}
                className={`flex min-h-11 flex-col items-center justify-center rounded-2xl px-1 py-1.5 ${
                  active
                    ? "bg-[var(--accent)] text-[var(--on-accent)]"
                    : "text-[var(--text)]"
                }`}
              >
                <span
                  className={`block text-[11px] tracking-wide uppercase ${
                    sunday ? "font-bold" : "font-semibold opacity-80"
                  }`}
                >
                  {tier === "compact"
                    ? (WEEKDAY_1[d.getDay()] ?? "")
                    : (WEEKDAY_3[d.getDay()] ?? "")}
                </span>
                <span
                  className={`day-num lnum font-book text-base ${
                    sunday ? "font-bold" : "font-semibold"
                  } ${isT ? `today-ring${active ? " on-accent" : ""}` : ""} ${
                    sunday && !active && !isT ? `daycolor-${dayLit.color}` : ""
                  }`}
                >
                  {d.getDate()}
                </span>
                {tier === "wide" ? (
                  <span className="mt-0.5 block max-w-full truncate text-[10px] leading-tight opacity-80">
                    {dayLit.shortCollect}
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>

        {/* The day */}
        <header className="mt-7">
          <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm font-medium text-[var(--accent)]">
            <span>
              {lit.longDate}
              {isToday ? " · Today" : ""}
            </span>
            {!isToday ? (
              <button
                type="button"
                onClick={() => setSelectedKey(todayKey)}
                className="font-semibold underline decoration-2 underline-offset-4"
              >
                Today ›
              </button>
            ) : null}
          </p>
          {tier === "compact" ? (
            <>
              <h1 className="t-day mt-1 font-book font-semibold">
                {lit.weekdayName} · {weekName(lit.shortCollect)}
              </h1>
              <p className="t-body mt-1 font-book italic text-[var(--dim)]">
                {lit.title}
              </p>
            </>
          ) : (
            <h1 className="t-day mt-1 font-book font-semibold">{lit.title}</h1>
          )}
          <p className="mt-2 flex items-center gap-2 text-sm text-[var(--dim)]">
            <span
              role="img"
              aria-label={`Liturgical color: ${lit.colorName}`}
              className="h-3 w-3 shrink-0 rounded-[4px] bg-[var(--accent)]"
            />
            {lit.season} · Daily Office{" "}
            <Term term="lectionary year">Lectionary, {lit.lectionaryYear}</Term>
          </p>
        </header>

        {eveningFirst ? (
          <>
            {eveningSection}
            {morningSummary}
            {morningOpen ? morningSection : null}
          </>
        ) : (
          <>
            {morningSection}
            {eveningSection}
          </>
        )}

        {/* Clears the host's floating tab bar; <main> also carries pb-safe
            for the safe-area inset. */}
        <div aria-hidden="true" className="h-28" />
      </main>
    </div>
  );
}
