# Daily Office Companion

A pointers-only companion to the Daily Office of the 1979 *Book of Common
Prayer*. It contains no prayer text of its own: for any day it names the day
liturgically, lays out Morning Prayer and Evening Prayer (Rite Two) step by
step in order, and gives the BCP page to open to for each step — the day's
psalms with their Psalter pages, the lessons appointed for the day, the
canticles from the table on BCP p. 144, and the Collect of the Day.

**Live site:** https://rastreus.github.io/bcp-daily-office-companion/

Open it, and it opens on today. Browse by week with the strip at the top;
after 15:00, Evening Prayer leads. The layout is responsive from wide
screens down to watch-sized ones, in light and dark modes, and the accent
color follows the day's liturgical color.

## The book

This companion is a companion to one specific book: *The Book of Common
Prayer: Gift Edition* — Forward Movement's gift edition of the 1979
*Book of Common Prayer* (item 2628), whose page numbers are the ones
given at every step.

The book can be read online as
[The Book of Common Prayer: Gift
Edition](https://online.flippingbook.com/view/649969743/). This online
version also includes red rubrics, principle feasts, and holy days. It
can be viewed online, or downloaded for personal use.

The physical book can be purchased from Forward Movement:
[shop.forwardmovement.org/product/2628](https://shop.forwardmovement.org/product/2628).

The full text of the 1979 *Book of Common Prayer* can also be read online
at [The Online Book of Common Prayer](https://www.bcponline.org/).

## The two lectionaries

The Prayer Book has two lectionaries, and they are easy to confuse:

- **The Lectionary** (BCP p. 888) appoints the readings for Sundays and
  holy days at the Eucharist, on a three-year cycle: Year A, Year B,
  Year C. This companion does not use it.
- **The Daily Office Lectionary** (BCP pp. 934ff) appoints the psalms and
  lessons for Morning and Evening Prayer, on a **two-year cycle**: Year One
  and Year Two. Year One begins on the First Sunday of Advent preceding an
  odd-numbered year. Every reading shown here comes from this lectionary.

## What is shown, and what is not

The day's psalms and lessons are page numbers and citations. A few short
fixed texts — the invitatory sequence, the Gloria Patri, the suffrages,
the prescribed opening sentence, and the dismissal — are shown in full,
because a rubric that names a text without showing it is not a usable
pointer. Everything else is in the *Book of Common Prayer* (1979) and
your Bible.

## Local development

Requires Node 22 (any recent Node LTS works).

```sh
npm install
npm run dev      # develop
npm run build    # typecheck (tsc --noEmit) and build to dist/
npm run preview  # serve the built site
```

The site is fully static — no server, no accounts, no storage. The
liturgical calendar and the complete Daily Office Lectionary are computed
in the browser from the date.

Deployment is by GitHub Actions (`.github/workflows/pages.yml`): every
push to `main` builds the site and deploys it to GitHub Pages.

## License

MIT — see [LICENSE](LICENSE). Copyright © 2026 Russell Dillin.
