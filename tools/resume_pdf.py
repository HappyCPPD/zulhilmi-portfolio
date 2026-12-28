"""Saves resume.html as Muhammad-Zulhilmi-Resume.pdf. Run it again after editing the resume.

  pip install playwright && playwright install chromium
  python tools/resume_pdf.py
"""
import pathlib

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent

# Project titles link to pages next to resume.html, which a downloaded PDF can't reach.
UNLINK = """document.querySelectorAll('.resume a[href^="project.html"]')
  .forEach(a => a.replaceWith(a.textContent))"""

with sync_playwright() as p:
    browser = p.chromium.launch()
    page = browser.new_page()
    page.goto((ROOT / "resume.html").as_uri())
    page.evaluate(UNLINK)
    page.evaluate("document.title = 'Muhammad Zulhilmi, resume'")
    page.evaluate("document.fonts.ready.then(() => true)")
    page.pdf(path=ROOT / "Muhammad-Zulhilmi-Resume.pdf", prefer_css_page_size=True, tagged=True)
    browser.close()
