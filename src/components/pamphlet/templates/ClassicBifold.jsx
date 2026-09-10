import { useState } from 'react';
import { SprigMark } from '../../SprigMark';

/**
 * Classic bifold memorial pamphlet.
 *
 * PHYSICAL FORMAT
 * One A4 landscape sheet (297 x 210mm), duplex-printed, folded in half:
 *   Sheet 1 (outer):  [ back panel      | front cover  ]
 *   Sheet 2 (inner):  [ order of service | obituary    ]
 * Folded, the cover sits on top and the interior opens beneath it.
 *
 * Layout and type are unchanged from the original hand-written template. What changed:
 * the scoped <style> block moved to src/styles/pamphlet.css against the design tokens,
 * the spread toggle moved out to the preview (this renders what it is told), and
 * defaultData is gone.
 *
 * That last one is the important one. The original merged a complete fictional memorial as
 * a fallback, so any field left blank printed a stranger's name and a stranger's obituary.
 * Unset fields now render as a dotted rule on screen and as nothing at all on paper.
 *
 * @param {{ data: import('./types').PamphletData, spread?: 'cover'|'inside' }} props
 */
export function ClassicBifold({ data: d, spread = 'cover' }) {
  return (
    // --pamphlet-text multiplies the flowing copy in the interior panels; the stylesheet
    // decides which sizes it touches, so nothing here needs to know about typesetting.
    <div className="pamphlet" style={{ '--pamphlet-text': d.textScale ?? 1 }}>
      {/* SHEET 1 -- outer: back panel | front cover */}
      <div className="pamphlet-spread" data-visible={String(spread === 'cover')}>
        <div className="pamphlet-panel pamphlet-back" data-panel="back">
          <div className="pamphlet-verse-block">
            <SprigMark size={26} className="text-gold" />
            {d.closingVerse.text ? (
              <p className="pamphlet-verse">&ldquo;{d.closingVerse.text}&rdquo;</p>
            ) : (
              <p className="pamphlet-verse">
                <Unset w="70mm" />
              </p>
            )}
            {d.closingVerse.attribution && (
              <div className="pamphlet-verse-attribution">— {d.closingVerse.attribution}</div>
            )}
          </div>
          <div className="pamphlet-thanks">{d.familyMessage || <Unset w="80mm" />}</div>
          <div className="pamphlet-signature">{d.familySignature || <Unset w="45mm" />}</div>
        </div>

        <div className="pamphlet-panel pamphlet-cover" data-panel="cover">
          <div className="pamphlet-in-memory">In Loving Memory</div>
          <div className="pamphlet-cover-photo">
            {d.photoUrl ? (
              // Keyed on the url so choosing a different photo starts from a clean slate
              // rather than inheriting the last one's failure.
              <CoverPhoto
                key={d.photoUrl}
                url={d.photoUrl}
                alt={d.deceasedName}
                position={d.photoPosition}
              />
            ) : (
              <span>Photo</span>
            )}
          </div>
          <h1 className="pamphlet-cover-name">{d.deceasedName || <Unset w="70mm" />}</h1>
          <div className="pamphlet-cover-dates">
            {d.dob || d.dod ? (
              <>
                {d.dob} — {d.dod}
              </>
            ) : (
              <Unset w="60mm" />
            )}
          </div>
          <SprigMark size={30} className="text-gold" />
        </div>
      </div>

      {/* SHEET 2 -- inner: order of service | obituary */}
      <div className="pamphlet-spread" data-visible={String(spread === 'inside')}>
        <div className="pamphlet-panel" data-panel="order">
          <div className="pamphlet-eyebrow">Order of Service</div>
          <h2 className="pamphlet-title">A Celebration of Life</h2>
          <div className="pamphlet-hairline" aria-hidden="true" />

          {d.orderOfService.length > 0 ? (
            <ul className="pamphlet-order">
              {d.orderOfService.map((item, i) => (
                // Index keys: this list is display-only and re-renders whole from the
                // resolved data. Reordering happens in the editor, against real ids.
                <li key={i}>
                  <span className="pamphlet-order-time">{item.time}</span>
                  <div>
                    <p className="pamphlet-order-title">{item.title}</p>
                    {item.performer && <p className="pamphlet-order-performer">{item.performer}</p>}
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <ul className="pamphlet-order">
              {[0, 1, 2].map((i) => (
                <li key={i}>
                  <span className="pamphlet-order-time">
                    <Unset w="10mm" />
                  </span>
                  <div>
                    <p className="pamphlet-order-title">
                      <Unset w="60mm" />
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          )}

          <div className="pamphlet-meta">
            {d.serviceDate || <Unset w="55mm" />}
            {d.serviceTime && ` at ${d.serviceTime}`}
            <br />
            {d.serviceVenue || <Unset w="50mm" />}
            <br />
            {d.officiantName ? `Officiant: ${d.officiantName}` : <Unset w="45mm" />}
          </div>
        </div>

        <div className="pamphlet-panel" data-panel="obituary">
          <div className="pamphlet-eyebrow">Life Story</div>
          <h2 className="pamphlet-obituary-name">{d.deceasedName || <Unset w="60mm" />}</h2>
          <div className="pamphlet-obituary">
            {d.obituaryText.length > 0 ? (
              d.obituaryText.map((para, i) => <p key={i}>{para}</p>)
            ) : (
              <p>
                <Unset w="100mm" />
              </p>
            )}
          </div>
          <div className="pamphlet-family-message">
            With love and gratitude,
            <br />
            {d.familySignature || <Unset w="45mm" />}
          </div>
        </div>
      </div>
    </div>
  );
}

// A photograph whose object has gone missing -- a file deleted out of the bucket, a
// permission changed -- otherwise renders as the browser's broken-image glyph, inside the
// gold circle, on the cover. Falling back to the same placeholder an absent photo uses at
// least keeps it looking like a pamphlet without a photograph rather than a broken page.
//
// object-position moves the centre crop that object-fit: cover applies -- the whole of the
// focal-point feature, and the reason there is no cropper.
//
// ponytail: this catches the preview, which is where anyone would notice. The PDF export
// mounts its own copy and html2canvas may photograph it before onError has fired; that is
// the export's own image handling to fix, if a missing photo ever survives to a print run.
function CoverPhoto({ url, alt, position }) {
  const [failed, setFailed] = useState(false);
  if (failed) return <span>Photo</span>;
  return (
    <img src={url} alt={alt} style={{ objectPosition: position }} onError={() => setFailed(true)} />
  );
}

// A field nobody has filled in. Visible as a dotted rule while editing so the gap is
// obvious before anything reaches a printer; `display: none` under @media print so it
// leaves no trace on paper.
function Unset({ w = '30mm' }) {
  return (
    <span className="pamphlet-unset" style={{ minWidth: w }} aria-hidden="true">
      &nbsp;
    </span>
  );
}
