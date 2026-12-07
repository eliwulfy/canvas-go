"""Render the framed store shots (1280x800) and README copies (1200 px wide).

Usage: python docs/screenshots/template/render.py [name ...]   (no names: all shots)
Needs Google Chrome (headless, own temporary profile) and Pillow.
"""
import subprocess, sys, tempfile, urllib.parse
from pathlib import Path
from PIL import Image

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
CHROME = r"C:\Program Files\Google\Chrome\Application\chrome.exe"

# name: frame options (see frame.html). Order = store order; 5 shots, used for Chrome and AMO.
SHOTS = {
    "00-pdf-viewer": dict(mode="side", img="pdf-viewer-before.png", img2="pdf-viewer-after.png",
                          tags="Canvas,Canvas with Canvas Go", h="391",
                          title="See the whole slide", sub="Same slide, same window",
                          notes="Small box, half a slide|The whole slide, plus tools"),
    "01-dark-slides": dict(mode="split", img="pdf-light.png", img2="pdf-dark.png", title="Dark Canvas, dark slides",
                           sub="Easy on your eyes, from dashboard to PDF", crop="0,0,0.611"),
    "02-pdf-notes": dict(img="pdf-notes.png", title="Notes and highlights on slides",
                         sub="They stay in the PDF when you download it", crop="0,0,0.611",
                         callout="notes-panel.png", cw="360", cpos="left"),
    "03-grades": dict(img="grades.png", title="See where your grades are going",
                      sub="A chart, your trend and what you still need", crop="0,0,0.611",
                      callout="grades-needed.png", cw="600"),
    "04-modules": dict(img="modules.png", title="Download a whole module at once",
                       sub="Tick the files, get one ZIP, and see your progress", crop="0,0,0.611"),
    "05-dashboard": dict(img="dashboard.png", title="Grades and to-dos at a glance",
                         sub="Your grade on every course card and a clear To Do list",
                         crop="105,0,0.45", w="763", h="506",
                         list=("More features|Copy any code block in one click|"
                               "Jump to Dashboard, Modules or Grades with a keyboard shortcut|"
                               "Open a course’s modules straight from the Courses menu|"
                               "Reopen PDFs on the page where you left off|"
                               "Search PDFs and see every match highlighted|"
                               "Switch any feature on or off whenever you like"),
                         listMore="& Many More!",
                         badges="100% free|Collects no data|Light on your browser"),
}


def render(name, opts):
    url = (HERE / "frame.html").as_uri() + "?" + urllib.parse.urlencode(opts)
    out = ROOT / "store" / f"{name}.png"
    with tempfile.TemporaryDirectory() as prof:
        subprocess.run([CHROME, "--headless=new", f"--user-data-dir={prof}", "--hide-scrollbars",
                        "--allow-file-access-from-files", "--force-device-scale-factor=1",
                        "--window-size=1280,800", "--virtual-time-budget=2000",
                        f"--screenshot={out}", url], check=True, capture_output=True)
    img = Image.open(out)
    assert img.size == (1280, 800), img.size
    img.convert("RGB").save(out, optimize=True)
    img.convert("RGB").resize((1200, 750), Image.LANCZOS).save(ROOT / "readme" / f"{name}.png", optimize=True)
    print("ok", name)


for n in sys.argv[1:] or SHOTS:
    render(n, SHOTS[n])
