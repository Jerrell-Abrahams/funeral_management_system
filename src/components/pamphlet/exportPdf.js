// 300dpi against the sheet's 96dpi CSS pixels. The pamphlet is a print artifact, and a
// screen-resolution capture of it is visibly soft on paper -- this constant is the only
// thing deciding whether the type holds up at A4.
//
// ponytail: raster, not vector. A vector PDF means re-implementing the bifold layout against
// a PDF drawing API, which is a second copy of the stylesheet to keep in step; the browser's
// own print-to-PDF is the vector path and it costs a dialog. Drop to 200 (2.08) if the two
// captures ever strain a machine -- each page is ~8.7 megapixels at 300.
const EXPORT_DPI = 300;
const EXPORT_SCALE = EXPORT_DPI / 96;

// A4 landscape, in the millimetres jsPDF is set up in -- the same sheet @page prints. The
// capture itself is sized from the spread's own bounds, so a stylesheet that ever disagreed
// with a constant here could not silently stretch the artwork onto the page.
const PAGE_W_MM = 297;
const PAGE_H_MM = 210;

/**
 * Both sides of the sheet, as a two-page PDF the browser downloads.
 *
 * One page per `.pamphlet-spread`, so the page count is structural: whatever else is on the
 * screen, a pamphlet is two pages. `window.print()` could not promise that -- it paginates
 * the whole editor document, and the hidden chrome still occupies its full height, which is
 * where the spare pages came from.
 *
 * `root` is a 1:1 unscaled pamphlet -- the preview's own copy is CSS-scaled to fit its pane,
 * and photographing that would bake the fit-to-pane scale into the artwork.
 */
export async function exportPamphletPdf(root, deceasedName) {
  // Imported on click rather than at page load: together they are the better part of a
  // megabyte, and the editor is opened far more often than a PDF is taken off it.
  const [{ default: html2canvas }, { jsPDF }] = await Promise.all([
    import('html2canvas-pro'),
    import('jspdf'),
  ]);

  // Serif metrics differ enough from the fallback that a capture taken before the webfonts
  // land is a different pamphlet from the one that was approved on screen.
  await document.fonts?.ready;

  const spreads = [...root.querySelectorAll('.pamphlet-spread')];
  if (spreads.length !== 2) throw new Error(`expected 2 spreads, found ${spreads.length}`);

  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4', compress: true });

  for (const [i, spread] of spreads.entries()) {
    const canvas = await html2canvas(spread, {
      scale: EXPORT_SCALE,
      // The cover photograph is served from Supabase storage, which is another origin. Without
      // this the canvas is tainted and toDataURL throws rather than returning a PDF.
      useCORS: true,
      backgroundColor: '#ffffff',
      imageSmoothingQuality: 'high',
      logging: false,
    });
    if (i) doc.addPage('a4', 'landscape');
    // PNG, not JPEG: flat paper and fine serif type is exactly what JPEG rings around, and
    // large flat areas deflate well enough that lossless costs little here.
    doc.addImage(canvas, 'PNG', 0, 0, PAGE_W_MM, PAGE_H_MM);
  }

  // No sanitising pass on the name: browsers already replace the characters a filesystem
  // rejects on a download, and a second opinion here would only disagree with them.
  const name = deceasedName?.trim();
  doc.save(name ? `${name} - Pamphlet.pdf` : 'Pamphlet.pdf');
}
