import { useRef, useState } from 'react';
import { toast } from 'sonner';
import { ImageUp, Trash2 } from 'lucide-react';
import { supabase, PHOTO_BUCKET } from '../../supabaseClient';
import { objectPathFromUrl } from '../../lib/storagePath';
import { Button } from '../ui/Button';
import { cn } from '../ui/cn';
import { PHOTO_POSITIONS } from './photoPositions';

// Browsers will happily hand over a 40MB phone photo, and this one ends up inside a 62mm
// circle. The cap is generous enough never to reject a real portrait and small enough that
// a misdropped video is refused before it uploads.
const MAX_BYTES = 8 * 1024 * 1024;
// MIME type -> file extension. The type is what gets validated and what the browser
// actually knows; a filename is user text that may have no dot in it at all ("Aunt Mary
// portrait" produced an object called `<uuid>.auntmaryportrait`).
const ACCEPT = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/avif': 'avif',
};

/**
 * The deceased's photograph.
 *
 * ponytail: still no cropping tool, no progress bar, no cancel. The cover frame is a circle
 * with `object-fit: cover`, which IS a crop -- applied at render, non-destructively, so the
 * original is never damaged. What the nine-square grid adds is the missing half: object-fit
 * always crops towards the centre, and some portraits have the subject off to one side or a
 * head near the top of the frame. Nine keywords cover those without a crop UI, and the
 * photograph is never modified. Progress and cancel still guard a wait that does not exist
 * on an 8MB ceiling over office wifi.
 *
 * Writes services.photo_url directly rather than reporting up: it is one field, and the
 * upload has already committed by the time the URL exists, so deferring the column write to
 * a Save button would leave an orphaned object in the bucket every time someone navigated
 * away.
 */
export function PhotoUploader({ serviceId, photoUrl, photoPosition = 'center', onChange }) {
  const [busy, setBusy] = useState(false);
  const [dragging, setDragging] = useState(false);
  const inputRef = useRef(null);

  async function upload(file) {
    if (!file) return;
    if (!ACCEPT[file.type]) {
      toast.error('That file is not an image. Use a JPEG, PNG or WebP.');
      return;
    }
    if (file.size > MAX_BYTES) {
      toast.error(`That photo is ${(file.size / 1024 / 1024).toFixed(1)}MB. The limit is 8MB.`);
      return;
    }

    setBusy(true);
    // Prefixed with the service id so the bucket stays navigable, and suffixed with a
    // random name so re-uploading never collides with the file it replaces while the old
    // URL may still be cached.
    const path = `${serviceId}/${crypto.randomUUID()}.${ACCEPT[file.type]}`;

    const { error: uploadError } = await supabase.storage
      .from(PHOTO_BUCKET)
      .upload(path, file, { contentType: file.type });
    if (uploadError) {
      setBusy(false);
      toast.error("Couldn't upload the photo. Check your connection and try again.");
      return;
    }

    const { data } = supabase.storage.from(PHOTO_BUCKET).getPublicUrl(path);
    const previous = photoUrl;
    const { error } = await supabase
      .from('services')
      .update({ photo_url: data.publicUrl })
      .eq('id', serviceId);
    setBusy(false);
    if (error) {
      // The object uploaded but the row did not point at it. Clean up rather than leave a
      // file nothing references.
      await supabase.storage.from(PHOTO_BUCKET).remove([path]);
      toast.error("Couldn't save the photo to the service. Try again.");
      return;
    }

    // Best-effort: the new photo is live either way, and a leftover object costs storage
    // rather than correctness.
    const stale = objectPathFromUrl(previous, PHOTO_BUCKET);
    if (stale) await supabase.storage.from(PHOTO_BUCKET).remove([stale]);

    onChange(data.publicUrl, photoPosition);
  }

  async function setPosition(position) {
    // Written straight through rather than batched into the service form's save, for the
    // same reason the upload is: the photo is already committed, and the crop is the only
    // thing that makes it usable.
    setBusy(true);
    const { error } = await supabase.from('services').update({ photo_position: position }).eq('id', serviceId);
    setBusy(false);
    if (error) {
      toast.error("Couldn't move the crop. Try again.");
      return;
    }
    onChange(photoUrl, position);
  }

  async function remove() {
    setBusy(true);
    const { error } = await supabase.from('services').update({ photo_url: null }).eq('id', serviceId);
    if (error) {
      setBusy(false);
      toast.error("Couldn't remove the photo. Try again.");
      return;
    }
    const path = objectPathFromUrl(photoUrl, PHOTO_BUCKET);
    if (path) await supabase.storage.from(PHOTO_BUCKET).remove([path]);
    setBusy(false);
    onChange(null, photoPosition);
  }

  return (
    <div className="flex items-center gap-4">
      {/* Same circle and same object-fit as the pamphlet cover, so what you see here is
          the crop that prints. */}
      <div className="h-20 w-20 flex-none overflow-hidden rounded-full border border-border-2 bg-raised">
        {photoUrl ? (
          <img src={photoUrl} alt="" className="h-full w-full object-cover" style={{ objectPosition: photoPosition }} />
        ) : (
          <span className="flex h-full w-full items-center justify-center text-[11px] text-dim">
            None
          </span>
        )}
      </div>

      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          upload(e.dataTransfer.files?.[0]);
        }}
        className={cn(
          'flex flex-1 flex-col items-start gap-2 rounded-md border border-dashed px-3 py-3 transition-colors',
          dragging ? 'border-accent bg-accent/5' : 'border-border-2'
        )}
      >
        <p className="text-[12px] text-muted">
          Drop a photo here, or choose one. It is cropped to a circle on the cover.
        </p>
        <div className="flex gap-2">
          <Button type="button" variant="secondary" disabled={busy} onClick={() => inputRef.current?.click()}>
            <ImageUp size={14} /> {busy ? 'Working…' : photoUrl ? 'Replace' : 'Choose photo'}
          </Button>
          {photoUrl && (
            <Button type="button" variant="destructive" disabled={busy} onClick={remove}>
              <Trash2 size={14} /> Remove
            </Button>
          )}
        </div>
        {/* Moves the crop instead of offering a cropping tool: object-fit centre-crops for
            free, and this is the twenty lines that fix the portraits where centre is wrong
            -- the subject off to one side, or a head near the top of the frame. */}
        {photoUrl && (
          <fieldset className="mt-1">
            <legend className="mb-1 text-[11px] text-dim">Crop towards</legend>
            <div className="grid w-[74px] grid-cols-3 gap-px overflow-hidden rounded-md border border-border-2">
              {PHOTO_POSITIONS.map((pos) => (
                <button
                  key={pos}
                  type="button"
                  disabled={busy}
                  onClick={() => setPosition(pos)}
                  aria-label={`Crop towards ${pos}`}
                  aria-pressed={photoPosition === pos}
                  className={cn(
                    'h-[22px] transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/40',
                    photoPosition === pos ? 'bg-accent' : 'bg-panel hover:bg-raised'
                  )}
                />
              ))}
            </div>
          </fieldset>
        )}

        <input
          ref={inputRef}
          type="file"
          accept={Object.keys(ACCEPT).join(',')}
          className="sr-only"
          aria-label="Photograph of the deceased"
          onChange={(e) => {
            upload(e.target.files?.[0]);
            // Clear it, or choosing the same file twice in a row fires no change event.
            e.target.value = '';
          }}
        />
      </div>
    </div>
  );
}
