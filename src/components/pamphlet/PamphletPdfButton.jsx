import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { Download } from 'lucide-react';
import { ClassicBifold } from './templates/ClassicBifold';
import { exportPamphletPdf } from './exportPdf';
import { Button } from '../ui/Button';

/**
 * Downloads the pamphlet as a two-page PDF, without a print dialog.
 *
 * The button carries its own copy of the pamphlet because the export has to photograph an
 * unscaled 1:1 sheet, and every pamphlet already on screen is scaled to fit its pane. It is
 * mounted only while an export is running -- rendering a third pamphlet on every keystroke
 * would be paid by the preview, which has to feel instant.
 *
 * The effect, rather than doing the work in the click handler: the hidden copy has to exist
 * in the DOM before html2canvas can measure it, and the commit that mounts it is the one
 * this effect runs after.
 */
export function PamphletPdfButton({ data }) {
  const [exporting, setExporting] = useState(false);
  const root = useRef(null);

  useEffect(() => {
    if (!exporting) return;
    let cancelled = false;
    exportPamphletPdf(root.current, data.deceasedName)
      .catch((err) => {
        console.error(err);
        toast.error('Couldn’t build the PDF', {
          description: 'Nothing was saved. Try again, or use Ctrl-P and save as PDF.',
        });
      })
      .finally(() => {
        if (!cancelled) setExporting(false);
      });
    return () => {
      cancelled = true;
    };
    // `data` is read once at the start of the export and must not restart it mid-run.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [exporting]);

  return (
    <>
      <Button type="button" onClick={() => setExporting(true)} disabled={exporting}>
        <Download size={15} /> {exporting ? 'Building PDF…' : 'Download PDF'}
      </Button>
      {exporting && (
        <div ref={root} className="pamphlet-export" aria-hidden="true">
          <ClassicBifold data={data} />
        </div>
      )}
    </>
  );
}
