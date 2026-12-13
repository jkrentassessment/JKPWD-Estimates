# JKPWD ESTIMATES: Frame Any Estimate

A static website that frames civil estimates on J&K Schedule of Rates 2022 and Analysis of Rates 2022, with output in a compiled-estimate Excel format.

* **Describe your work**: an AI engine lists items and measurements; the site searches the database and does all arithmetic. Default engine: public free AI services that need no key. Also: Google Gemini with your own free key (can search the internet), another AI service with your key, or copy and paste.
* **Quick calculators** (no AI or key): buildings, walls, drains, culverts, roads and road safety, tanks, sheds, roofing, repairs, flooring, ceilings, fencing, steps and dismantling.
  Each can start two ways: from sizes (quantities are worked out), or **Ready items** (the usual items of that work are loaded with empty measurement lines, and you only type the measurements).
* **Excel download** ready for printing on A4: headings, bordered tables, live formulas, amount in words, signature blocks and page numbers.
* **Output**: Detailed Estimate and Rate Analysis of non-SOR items, on screen, in print and in Excel.

Independent tool. Not an official website of the J&K Public Works Department.

## Publish on GitHub Pages
Repository **Settings → Pages → Build and deployment → Deploy from a branch**, choose `main` and folder `/docs`.

## Run on a computer
`python3 -m http.server -d docs 8000`, then open http://localhost:8000 (opening index.html directly will not load the rate database).

## Layout
| Path | Contents |
|---|---|
| `docs/index.html`, `docs/css`, `docs/js/app.js` | Website |
| `docs/js/engine.js` | Structure types, quantity take-off, rate analysis, carriage |
| `docs/js/ai.js` | Describe-your-work engine |
| `docs/js/excel.js` | Excel workbook with formulas |
| `docs/data` | JKSOR rates, basic rates, analyses, carriage and market rates |
| `build` | Scripts that read the source PDFs/Excel (as text) into `docs/data` |

## Limits
* Rates were extracted automatically from the PDFs. Check disputed figures against the printed schedule.
* Quantities are thumb-rule or AI take-offs, not a structural design.
* The analyses are read automatically; some could not be read fully and then keep the published rate.
* AI choices and internet prices must be verified.
* Market rates are limited to those in the source estimate; add current quotations in the Rate database page.
