<p align="center"><img src="docs/assets/logo.svg" width="96" alt="Canvas Go logo"></p>

# Canvas Go

Handy extras for [Canvas LMS](https://www.instructure.com/canvas), for students. Works in Chrome and
Firefox, on any school's Canvas. Every feature can be turned off in the Canvas Go menu, which sits at
the bottom of the Canvas sidebar. Available in English and Dutch.

## Features
- **Better PDF viewer**: smooth zoom (Ctrl+scroll, pinch), remembers where you were, arrow keys per
  slide, search with highlighting, dark slides, a progress bar, and notes and highlights on slides
  that are included when you download the PDF.
- **To Do list**: due dates with "in 2 hours", past due in red, your own to-dos, mark as done,
  progress this week, and recent announcements. Plus a personal note above it and optional compact
  course cards.
- **Grades**: your current grade on every dashboard card, a chart with average, median, trend and
  class average above the grades page, and "What do I need?" for the remaining assignments.
- **Modules**: a progress bar per module, a Continue button to the next unfinished item, and bulk
  download of files per item, section or module (one by one or as a single ZIP).
- **Shortcuts**: to Modules on the dashboard cards and in the Courses menu, and `g d` / `g m` / `g c`
  for dashboard, modules and grades.
- **Dark mode** for all of Canvas, including colours teachers set in their pages.
- **Copy button** on every code block.

Does your school use its own Canvas address (not `*.instructure.com`)? Open it, click the Canvas Go
icon and choose "Enable here".

## Privacy
Canvas Go collects nothing. It only talks to your own Canvas site, with your own login, and stores
its settings and your PDF notes in your browser. See [PRIVACY.md](PRIVACY.md).

## Install
Store links follow once it is published. To build it yourself: `npm install`, then `npm run build`
(Chrome) or `npm run build:firefox`, and load the folder in `.output/` as an unpacked extension.
Development notes: [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md).

## Found a problem?
Click **Report a problem** at the bottom of the Canvas Go menu, or open an
[issue on GitHub](https://github.com/eliwulfy/canvas-go/issues/new?template=bug_report.yml).
No GitHub account? Mail [supportcanvasgo@gmail.com](mailto:supportcanvasgo@gmail.com).

## Contributing
Issues and pull requests are welcome. Before you open a pull request:
- `npm install`, then `npm test`, `npm run build` and `npm run build:firefox` must pass.
- Every feature gets a setting (so it can be turned off) and its text in both
  `public/_locales/en/messages.json` and `public/_locales/nl/messages.json`.
- Use generic Canvas selectors, so it keeps working on every school's Canvas.

The conventions are in [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md) and [AGENTS.md](AGENTS.md).

## Security
Found a security problem? Please report it privately through GitHub's "Report a vulnerability"
(Security tab) instead of opening a public issue.

## License
Copyright (C) 2026 eliwulfy. Licensed under [GPL-3.0](LICENSE): you may use, change and share Canvas Go, also sell it, but anyone who distributes it must give the full source code under the same license. Canvas Go is not affiliated with or endorsed by Instructure. Canvas is a trademark of Instructure, Inc.
