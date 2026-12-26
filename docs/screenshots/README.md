# Screenshots

- `raw/`: plain captures (Firefox, viewport 1440x900, Leho test course). Names, photo, grades and
  to-dos were replaced by demo values in the page before capturing; the slide logos were painted over.
  `pdf-canvas.png` (Canvas's own viewer, Canvas Go off) and `pdf-light-small.png` (with Canvas Go) are both slide 7 in a 1440x720 window; `pdf-viewer-*.png` are their crops for the comparison.
- `store/`: framed, 1280x800. AMO takes all 6. The Chrome Web Store allows 5: leave out `04-modules` (ZIP download is listed on `05-dashboard`).
- `readme/`: the same at 2x (2560x1600), for the README.
- `template/`: `frame.html` (the frame) and `render.py` (shot list + headline texts).
  Re-render with `python docs/screenshots/template/render.py [name ...]` (needs Chrome and Pillow).
