# Canvas Go

Handy extras for [Canvas LMS](https://www.instructure.com/canvas), for students. Works in Chrome and
Firefox, on any school's Canvas. Every feature can be turned off in the Canvas Go menu, which sits at
the bottom of the Canvas sidebar. Available in English and Dutch.

## Features
- **Better PDF viewer**: smooth zoom (Ctrl+scroll, pinch), remembers where you were, arrow keys per
  slide, search with highlighting, dark slides, a progress bar, and notes and highlights on slides
  that are included when you download the PDF.
- **To Do list**: due dates with "in 2 hours", past due in red, your own to-dos, mark as done, and
  recent announcements.
- **Grades**: your current grade on every dashboard card, and a chart with average, median, trend
  and class average above the grades page.
- **Bulk download**: select files per item, section or module on the modules page and download
  them one by one or as a single ZIP.
- **Shortcuts to Modules** on the dashboard cards and in the Courses menu.
- **Dark mode** for all of Canvas, including colours teachers set in their pages.
- **Copy button** on every code block.

## Privacy
Canvas Go collects nothing. It only talks to your own Canvas site, with your own login, and stores
its settings and your PDF notes in your browser.

## Install
Store links follow once it is published. To build it yourself: `npm install`, then `npm run build`
(Chrome) or `npm run build:firefox`, and load the folder in `.output/` as an unpacked extension.
Development notes: [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md).

## License
[MIT](LICENSE)
