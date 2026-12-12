# JKPWD ESTIMATES: Frame Any Estimate

A static website that frames civil estimates on J&K Schedule of Rates 2022 and Analysis of Rates 2022, with output in a compiled-estimate Excel format.

* **Describe your work**: an AI engine lists items and measurements; the site searches the database and does all arithmetic. Default engine: public free AI services that need no key. Also: Google Gemini with your own free key (can search the internet), another AI service with your key, or copy and paste.
* **Quick calculators** (no AI or key): buildings, walls, drains, culverts, roads and road safety, tanks, sheds, roofing, repairs, flooring, ceilings, fencing, steps and dismantling.
* **Excel download** in the layout of the NAMC detailed estimate: title rows, yellow JKSOR / non-SOR factor boxes, Sno / Description / Unit / Fact / No / Length / Width / Thickness / Qty / Rate / Factor / Amount / Remarks columns, item header with SOR reference, measurement rows, Total rows, civil total, and Junior Engineer / AEE / Executive Engineer line. A separate ABSTRACT sheet carries section totals, additions, contingencies, grand total and amount in words. Live formulas, A4 landscape, repeated header, items kept together across pages.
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
