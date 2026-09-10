import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Reorder, useDragControls } from 'motion/react';
import { toast } from 'sonner';
import {
  ArrowLeft,
  Download,
  GripVertical,
  ImagePlus,
  Maximize,
  Music,
  Pause,
  Play,
  RotateCw,
  UserRound,
  X,
  ZoomIn,
} from 'lucide-react';
import { supabase } from '../supabaseClient';
import { useQuery } from '../lib/useQuery';
import {
  buildTimeline,
  DEFAULT_RESOLUTION,
  estimateBytes,
  FPS,
  musicGain,
  RESOLUTIONS,
} from '../components/slideshow/timeline';
import { createBitmapCache, drawFrame, ensureFonts } from '../components/slideshow/draw';
import { canDedupe, dedupeFiles } from '../components/slideshow/dedupe';
import { DEFAULT_THEME, THEMES, themeFor } from '../components/slideshow/themes';
import {
  applySavedOrder,
  applySavedRotations,
  collectRotations,
  DEFAULT_TITLE_LINE,
  readState,
  writeState,
} from '../components/slideshow/slideshowState';
import { Button } from '../components/ui/Button';
import { Card, CardTitle } from '../components/ui/Card';
import { Select, SelectItem } from '../components/ui/Select';
import { Input, Field } from '../components/ui/Input';
import { Modal } from '../components/ui/Modal';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { Skeleton } from '../components/ui/Skeleton';
import { ErrorState } from '../components/ui/ErrorState';

// Same whitelist as the pamphlet's photo uploader, and for the same reason: the MIME type is
// what the browser actually knows, and a filename is user text that may have no dot in it.
const ACCEPT = ['image/jpeg', 'image/png', 'image/webp', 'image/avif'];
// Nothing here is uploaded, so the only cost of a huge file is decode time -- but a 60MB RAW
// dropped in by accident would stall the render with no explanation.
const MAX_BYTES = 25 * 1024 * 1024;
// Past a hundred the show is longer than anyone stands for, and the operator has lost track
// of the order anyway.
const MAX_PHOTOS = 100;

const PREVIEW_WIDTH = 960;
const PREVIEW_HEIGHT = 540;
// Presenting draws at full resolution instead: the preview canvas upscaled from 960 to a
// 1080p projector is visibly soft on the title card's type.
const PRESENT_WIDTH = 1920;
const PRESENT_HEIGHT = 1080;
// A song has to have some song left after the start offset for the offset to mean anything.
const MIN_SONG_TAIL = 15;

// Checked before the button is shown rather than after a minute of rendering. Firefox is the
// weak one for WebCodecs encoding; Chrome, Edge and Safari are fine. Kept out of encode.js so
// the answer is known without pulling the encoder into the bundle.
const canExport = () => typeof VideoEncoder !== 'undefined';

const clock = (seconds) => {
  const whole = Math.max(0, Math.round(seconds));
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
};

// The thumbnail box, as numbers as well as classes. Rotating an image a quarter turn inside
// a box that is not square leaves the sides bare, and covering it again needs the ratio.
const THUMB_W = 58;
const THUMB_H = 40;
const quarterTurn = (turns, coverRatio) => {
  if (!turns) return undefined;
  const spin = `rotate(${turns * 90}deg)`;
  return turns % 2 && coverRatio ? `${spin} scale(${coverRatio})` : spin;
};

// Rotate and remove. No border: they sit inside a row that already has its own edges, and
// two boxed buttons per row read as a toolbar rather than as something you reach for
// occasionally. The hover fill is the affordance; the focus ring stays regardless.
const ROW_ACTION =
  'flex h-8 w-8 flex-none items-center justify-center rounded-md text-dim transition-colors ' +
  'hover:bg-raised hover:text-text focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/40';

const megabytes = (bytes) => `${Math.max(1, Math.round(bytes / 1024 / 1024))} MB`;

/**
 * Builds the memorial slideshow for one service and hands back an mp4.
 *
 * ponytail: the photographs themselves are still never stored -- no bucket, no storage
 * policy, no orphaned objects when a service is deleted. What IS stored, in one jsonb column,
 * is the arrangement: theme, running order by filename, where the song starts. Re-opening
 * cannot conjure the files back, but the moment the operator re-picks the folder the order
 * they spent twenty minutes on snaps back into place. See 003_slideshow_state.sql.
 */
export function SlideshowMaker() {
  const { id } = useParams();
  const navigate = useNavigate();

  const service = useQuery(
    () =>
      supabase
        .from('services')
        .select(
          'id, deceased_name, date_of_birth, date_of_death, photo_url, closing_verse, closing_verse_attribution, family_signature, slideshow_state'
        )
        .eq('id', id)
        .single(),
    [id]
  );

  const [photos, setPhotos] = useState([]);
  const [song, setSong] = useState(null);
  const [playing, setPlaying] = useState(false);
  // The playhead lives in a ref because the draw loop reads it sixty times a second; the
  // state copy exists only so the scrubber and the time readout can render.
  const playhead = useRef(0);
  const [shownTime, setShownTime] = useState(0);
  const [progress, setProgress] = useState(null);
  const [eta, setEta] = useState(null);
  // How many photographs are being checked, 0 when idle. A count rather than a flag because
  // "Checking 40 photographs" tells the operator why the wait is as long as it is.
  const [scanning, setScanning] = useState(0);
  // Reading and decoding a song is a real pause -- decodeAudioData expands a five-minute MP3
  // to tens of megabytes of PCM -- and until now the button just sat there looking broken.
  const [songBusy, setSongBusy] = useState(false);
  const [preview, setPreview] = useState(null);
  const [presenting, setPresenting] = useState(false);
  const [portraitAdded, setPortraitAdded] = useState(false);
  const [confirmLeave, setConfirmLeave] = useState(false);

  // Saved settings.
  const [themeKey, setThemeKey] = useState(DEFAULT_THEME);
  const [titleLine, setTitleLine] = useState(DEFAULT_TITLE_LINE);
  const [resolution, setResolution] = useState(DEFAULT_RESOLUTION);
  const [songStart, setSongStart] = useState(0);
  const [saveState, setSaveState] = useState('idle');

  const canvasRef = useRef(null);
  const audioRef = useRef(null);
  const scrubRef = useRef(null);
  const timeRef = useRef(null);
  const stageRef = useRef(null);
  const photoInput = useRef(null);
  const songInput = useRef(null);
  const abort = useRef(null);
  const renderStarted = useRef(0);
  // The running order last read from the database, used once when the folder is re-picked.
  const savedOrder = useRef([]);
  const savedRotations = useRef({});
  // Whether a folder has been picked this sitting. "Is the list empty" is a different
  // question and the wrong one: the pamphlet photograph puts a row there on its own, and
  // answering with photos.length both saved that one name over the whole arrangement and
  // then skipped the restore on the way back.
  const folderPicked = useRef(false);
  const restored = useRef(false);
  // The last arrangement known to be in the database, so an unrelated re-render does not
  // fire a redundant UPDATE on every keystroke elsewhere on the page.
  const lastSaved = useRef(null);

  // The current photos and song, readable from anywhere without being a dependency.
  //
  // Two callers need this. The unmount cleanup runs with `[]` deps, so a plain closure would
  // capture the *first* render's empty list and revoke nothing, leaking every thumbnail for
  // the life of the tab. And the duplicate scan is async: by the time it finishes, `photos`
  // from its own closure may already be stale.
  const live = useRef({ photos, song });
  live.current = { photos, song };

  const theme = themeFor(themeKey);

  // The title line is content, not style, so it rides along with the rest of what gets drawn
  // rather than being threaded through every paint function as another argument.
  const content = useMemo(
    () => (service.data ? { ...service.data, title_line: titleLine } : null),
    [service.data, titleLine]
  );

  const usableSong = song ? Math.max(0, song.buffer.duration - songStart) : undefined;
  const timeline = useMemo(
    () => buildTimeline({ photoCount: photos.length, songSeconds: usableSong, theme }),
    [photos.length, usableSong, theme]
  );

  // When the music stops, in show-time. Usually the end of the show, but with more
  // photographs than the song can carry it is the end of the song -- and the fade belongs
  // there rather than two minutes later over silence.
  const musicEnds = Math.min(timeline.duration, usableSong ?? 0);

  // Applied on every animation frame while playing, and once before play so a resume from
  // inside the fade does not start at full volume for a frame.
  // The scrubber and the readout are written straight to the DOM while playing, never
  // through state.
  //
  // This was the choppiness. Moving the playhead through React re-rendered the whole page --
  // including a motion Reorder.Group of up to a hundred rows, which re-measures layout every
  // time -- ten times a second. Two DOM writes cost nothing and the tree stays still.
  const showTime = useCallback((t) => {
    if (scrubRef.current) scrubRef.current.value = String(t);
    if (timeRef.current) timeRef.current.textContent = clock(t);
  }, []);

  const setVolume = useCallback(() => {
    const el = audioRef.current;
    if (el) el.volume = musicGain(playhead.current, musicEnds, songStart > 0);
  }, [musicEnds, songStart]);

  // One cache per set of files. Rebuilt on any change to the list, which also releases every
  // decoded bitmap the old one was holding.
  // Rows, not files: a row carries its rotation, and the rotation is baked into the decoded
  // bitmap so everything that measures the image sees the shape the viewer will see.
  const cache = useMemo(() => createBitmapCache(photos), [photos]);
  useEffect(() => () => cache.close(), [cache]);

  useEffect(() => {
    ensureFonts();
  }, []);

  // Restore the arrangement, once, when the service lands.
  useEffect(() => {
    if (!service.data || restored.current) return;
    restored.current = true;
    const state = readState(service.data.slideshow_state);
    setThemeKey(state.themeKey);
    setTitleLine(state.titleLine);
    setResolution(state.resolution);
    setSongStart(state.songStart);
    savedOrder.current = state.order;
    savedRotations.current = state.rotations;
    // Seeded so the first autosave after restoring recognises there is nothing to write.
    // Without it, opening the page saves the values it just read and flashes "Saved" at
    // someone who has not touched anything.
    lastSaved.current = JSON.stringify(writeState(state));
  }, [service.data]);

  // Autosave the arrangement. Debounced, and never a modal on failure -- the status line says
  // what happened, and the next edit tries again.
  useEffect(() => {
    if (!restored.current) return;
    const timer = setTimeout(async () => {
      // Nothing on screen means the folder has not been re-picked yet, NOT that the operator
      // cleared it -- and a list holding only the pamphlet photograph means the same thing.
      // Writing either over the column would destroy the order it exists to hold.
      const picked = folderPicked.current && photos.length > 0;
      const order = picked ? photos.map((p) => p.file.name) : savedOrder.current;
      savedOrder.current = order;

      // Same rule as the order: until the folder is back, what is on screen is not the
      // arrangement, and no photograph having been turned is not the same as all upright.
      const rotations = picked ? collectRotations(photos) : savedRotations.current;
      savedRotations.current = rotations;

      const next = writeState({
        themeKey,
        titleLine,
        resolution,
        songStart,
        order,
        rotations,
      });
      const json = JSON.stringify(next);
      if (json === lastSaved.current) return;

      setSaveState('saving');
      const { error } = await supabase
        .from('services')
        .update({ slideshow_state: next })
        .eq('id', id);
      if (!error) lastSaved.current = json;
      setSaveState(error ? 'error' : 'saved');
    }, 800);
    return () => clearTimeout(timer);
  }, [id, themeKey, titleLine, resolution, songStart, photos]);

  const seek = useCallback(
    (t) => {
      playhead.current = Math.min(Math.max(0, t), timeline.duration);
      setShownTime(playhead.current);
      showTime(playhead.current);
    },
    [timeline.duration, showTime]
  );

  const draw = useCallback(() => {
    const ctx = canvasRef.current?.getContext('2d', { alpha: false });
    if (!ctx) return;
    drawFrame(ctx, timeline, cache, playhead.current, content);
  }, [timeline, cache, content]);

  // Paused redraw. `prepare` resolving is what puts a just-decoded photograph on screen: the
  // first draw after a seek usually lands on black because the bitmap is still decoding.
  useEffect(() => {
    if (playing) return;
    let alive = true;
    draw();
    cache.prepare(timeline.cues, playhead.current).then(() => {
      if (alive) draw();
    });
    return () => {
      alive = false;
    };
  }, [draw, cache, timeline.cues, shownTime, playing, presenting]);

  // Playback. Runs only while playing, and never while a render is using the machine.
  useEffect(() => {
    if (!playing || progress !== null) return;
    let raf;
    let last = performance.now();
    // Drawn at the video's own frame rate rather than the display's. A 120Hz monitor was
    // asking for four times the work to show motion the exported file does not contain --
    // and every frame that overran its budget was a visible hitch. At 30 each frame gets
    // 33ms instead of 8, and the preview is now honest about what the family will see.
    let nextFrame = 0;

    const tick = (now) => {
      const step = (now - last) / 1000;
      last = now;
      playhead.current += step;

      if (playhead.current >= timeline.duration) {
        playhead.current = timeline.duration;
        setPlaying(false);
        return;
      }

      if (playhead.current >= nextFrame) {
        nextFrame = playhead.current + 1 / FPS;
        // Inside the gate with the drawing: the needed set only changes between drawn
        // frames, and this allocates a Set and a promise chain every time it runs.
        cache.prepare(timeline.cues, playhead.current);
        draw();
        // The music has to come down under the closing card rather than being cut off with
        // it. Same curve the exported file uses, so what is reviewed is what is heard.
        setVolume();
        showTime(playhead.current);
      }

      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, progress, timeline, cache, draw, setVolume, showTime]);

  // Stopping -- by reaching the end, by the pause button, or by leaving fullscreen -- is
  // where React finds out where the playhead got to. One render, not six hundred.
  useEffect(() => {
    if (!playing) setShownTime(playhead.current);
  }, [playing]);

  // The song plays from an <audio> element rather than being mixed into the preview, and the
  // playhead is the master clock. A tenth of a second of drift over five minutes is invisible
  // while checking timing, and the exported file is sample-accurate regardless.
  useEffect(() => {
    const el = audioRef.current;
    if (!el) return;
    if (playing && progress === null) {
      el.currentTime = Math.min(songStart + playhead.current, el.duration || 0);
      setVolume();
      el.play().catch(() => {});
    } else {
      el.pause();
    }
  }, [playing, progress, songStart, setVolume]);

  // Esc leaves fullscreen without going through the button, so the state follows the browser
  // rather than the other way round.
  useEffect(() => {
    const onChange = () => {
      const on = document.fullscreenElement === stageRef.current;
      setPresenting(on);
      if (!on) setPlaying(false);
    };
    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, []);

  async function present() {
    if (!stageRef.current?.requestFullscreen) {
      toast.error('This browser cannot show a fullscreen presentation.');
      return;
    }
    try {
      await stageRef.current.requestFullscreen();
      seek(0);
      setPlaying(true);
    } catch {
      toast.error("Couldn't go fullscreen.");
    }
  }

  async function addPhotos(files) {
    const chosen = [...files];
    if (!chosen.length) return;

    let good = chosen.filter((f) => ACCEPT.includes(f.type) && f.size <= MAX_BYTES);
    const rejected = chosen.length - good.length;
    if (rejected) {
      toast.error(
        `Skipped ${rejected} file${rejected > 1 ? 's' : ''} — only JPEG, PNG, WebP or AVIF under 25MB.`
      );
    }
    if (!good.length) return;

    // Sorted by filename with a numeric collator, so IMG_2 lands before IMG_10. Phone
    // photographs come out of the camera roll in date order, which makes this chronological
    // for free -- and the operator drags from there rather than from nothing.
    good.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));

    if (canDedupe()) {
      setScanning(good.length);
      try {
        // Against `live`, not the `photos` closure: two batches dropped in quick succession
        // would otherwise both compare against the list as it was before either landed, and
        // a photograph in both batches would get through twice.
        const unique = await dedupeFiles(
          live.current.photos.map((p) => p.file),
          good
        );
        const duplicates = good.length - unique.length;
        if (duplicates) {
          toast(
            `Skipped ${duplicates} photograph${duplicates > 1 ? 's' : ''} already in the list.`
          );
        }
        good = unique;
      } catch {
        // Reading a file can fail -- a phone unplugged mid-import, a network drive dropping.
        // Letting a possible duplicate through beats refusing the whole batch.
      } finally {
        setScanning(0);
      }
      if (!good.length) return;
    }

    // Read and set outside the updater: React may run an updater more than once, and this
    // question has to be answered against the moment the folder was picked.
    const first = !folderPicked.current;
    folderPicked.current = true;

    setPhotos((current) => {
      const room = MAX_PHOTOS - current.length;
      if (room <= 0) {
        toast.error(`That is already ${MAX_PHOTOS} photographs, which is about as long as anyone watches.`);
        return current;
      }
      if (good.length > room) toast.error(`Only the first ${room} were added — ${MAX_PHOTOS} is the limit.`);

      const added = good.slice(0, room).map((file) => ({
        _k: crypto.randomUUID(),
        file,
        url: URL.createObjectURL(file),
      }));

      // The saved order applies to the first pick of the folder only. After that the
      // operator's dragging is the truth, and anything added later belongs at the end where
      // they can see it.
      //
      // Whatever is already on screen stays put and the folder falls in behind it: that is
      // the pamphlet photograph, put first on purpose one click ago.
      if (first) {
        if (savedOrder.current.length) toast('Put back in the order you arranged.');
        return [
          ...current,
          ...applySavedOrder(
            applySavedRotations(added, savedRotations.current),
            savedOrder.current
          ),
        ];
      }
      return [...current, ...added];
    });
  }

  // The photograph already on the service -- the one printed on the pamphlet cover. It is a
  // public object in the same Supabase bucket, so it can be fetched straight into the list.
  async function addPortrait() {
    try {
      const response = await fetch(service.data.photo_url);
      if (!response.ok) throw new Error('fetch failed');
      const blob = await response.blob();
      const file = new File([blob], 'pamphlet-photograph.jpg', { type: blob.type });
      setPhotos((current) => [
        { _k: crypto.randomUUID(), file, url: URL.createObjectURL(file) },
        ...current,
      ]);
      setPortraitAdded(true);
    } catch {
      toast.error("Couldn't fetch the pamphlet photograph. Add it from this computer instead.");
    }
  }

  // Quarter turns clockwise. EXIF covers photographs a camera wrote; this covers the ones it
  // did not -- a scanned print has no orientation metadata at all, and a family's shoebox of
  // old photographs is exactly what goes through a flatbed sideways.
  function rotatePhoto(index) {
    setPhotos((current) =>
      current.map((photo, i) =>
        i === index ? { ...photo, rotation: ((photo.rotation ?? 0) + 1) % 4 } : photo
      )
    );
  }

  function removePhoto(index) {
    setPhotos((current) => {
      URL.revokeObjectURL(current[index].url);
      return current.filter((_, i) => i !== index);
    });
  }

  async function chooseSong(file) {
    if (!file) return;
    if (!file.type.startsWith('audio/')) {
      toast.error('That is not an audio file. Use an MP3, M4A or WAV.');
      return;
    }
    setSongBusy(true);
    const context = new AudioContext();
    try {
      const buffer = await context.decodeAudioData(await file.arrayBuffer());
      setSong((previous) => {
        if (previous) URL.revokeObjectURL(previous.url);
        return { file, buffer, url: URL.createObjectURL(file) };
      });
      // Clamped rather than reset: a restored start offset belongs to the song the operator
      // is most likely re-picking, and throwing it away would make the saved value useless.
      setSongStart((start) => Math.min(start, Math.max(0, buffer.duration - MIN_SONG_TAIL)));
      seek(0);
    } catch {
      toast.error("Couldn't read that audio file. Try an MP3 or WAV.");
    } finally {
      setSongBusy(false);
      context.close();
    }
  }

  async function exportVideo() {
    setPlaying(false);
    const controller = new AbortController();
    abort.current = controller;
    renderStarted.current = performance.now();
    setProgress(0);
    setEta(null);

    try {
      // Loaded here rather than at the top of the file: mediabunny is most of a megabyte of
      // muxers, and nobody arranging a service or laying out a pamphlet should download an
      // H.264 encoder to do it.
      const { renderToMp4, videoFilename } = await import('../components/slideshow/encode');

      const blob = await renderToMp4({
        timeline,
        cache,
        service: content,
        audioBuffer: song?.buffer,
        audioStart: songStart,
        resolution,
        onProgress: (done) => {
          setProgress(done);
          // Measured, not guessed. Below a few per cent the sample is too short to be worth
          // showing -- an estimate that swings from "20 minutes" to "40 seconds" is worse
          // than none.
          const elapsed = (performance.now() - renderStarted.current) / 1000;
          setEta(done > 0.03 ? (elapsed / done) * (1 - done) : null);
        },
        signal: controller.signal,
      });
      if (!blob) return;

      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = videoFilename(service.data);
      link.click();
      // Revoking straight away cancels the download in some browsers; a minute is longer
      // than any save dialog stays open.
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
      toast.success('Slideshow saved to your downloads.');
    } catch {
      toast.error("Couldn't finish the video. Close some other tabs and try again.");
    } finally {
      setProgress(null);
      setEta(null);
      abort.current = null;
    }
  }

  // A render is half an hour of someone's afternoon, and a picked folder is twenty minutes of
  // arranging that the database cannot bring back on its own -- the files live only in this
  // tab. Both are worth interrupting a close for.
  useEffect(() => {
    if (progress === null && !photos.length) return;
    const warn = (e) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [progress, photos.length]);

  useEffect(
    () => () => {
      live.current.photos.forEach((p) => URL.revokeObjectURL(p.url));
      if (live.current.song) URL.revokeObjectURL(live.current.song.url);
    },
    []
  );

  if (service.error && !service.data) {
    // PostgREST hands back Postgres's own 42703 when a select names a column that is not
    // there, and on this page that has exactly one cause: 003_slideshow_state.sql has not
    // been run against this database. Worth its own message -- "it may have been deleted"
    // sends whoever is setting the app up looking in completely the wrong place, and the
    // page is otherwise working perfectly.
    const missingColumn = service.error?.code === '42703';
    return (
      <ErrorState
        title={missingColumn ? 'This database is missing the slideshow column' : "Couldn't load this service"}
        description={
          missingColumn
            ? 'Run src/db/003_slideshow_state.sql in the Supabase SQL editor, then try again. Nothing else in the app needs it.'
            : 'It may have been deleted, or the connection dropped. Try again, or go back to the list.'
        }
        onRetry={service.reload}
      />
    );
  }

  if (!service.data)
    return (
      <>
        <Skeleton className="h-7 w-56" />
        <Skeleton className="h-[420px] w-full" />
      </>
    );

  const rendering = progress !== null;
  const exportable = canExport();
  const back = () => (photos.length ? setConfirmLeave(true) : navigate(`/services/${id}`));
  const songMax = song ? Math.max(0, song.buffer.duration - MIN_SONG_TAIL) : 0;

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <button
            type="button"
            onClick={back}
            className="inline-flex items-center gap-1 text-[12px] text-muted hover:text-text"
          >
            <ArrowLeft size={13} /> {service.data.deceased_name}
          </button>
          {/* Baseline-aligned rather than centred: 12px status beside a 20px heading looks
              adrift on any other alignment. */}
          <div className="flex items-baseline gap-2.5">
            <h2 className="truncate text-xl font-semibold text-text">Slideshow</h2>
            <SaveStatus state={saveState} />
          </div>
        </div>

        <div className="flex items-center gap-3">
          {rendering && (
            <>
              {/* aria-hidden because the percentage beside it says the same thing, and a
                  screen reader announcing both reads the number twice. */}
              <div
                aria-hidden="true"
                className="h-1 w-28 overflow-hidden rounded-full bg-border-2"
              >
                <div
                  className="h-full bg-accent transition-[width] duration-200"
                  style={{ width: `${progress * 100}%` }}
                />
              </div>
              <span className="text-[12px] tabular-nums text-muted">
                Rendering {Math.round(progress * 100)}%
                {eta !== null && ` · ${clock(eta)} left`}
              </span>
              <Button variant="secondary" onClick={() => abort.current?.abort()}>
                Cancel
              </Button>
            </>
          )}
          {!rendering && photos.length > 0 && (
            <span className="text-[12px] tabular-nums text-dim">
              About {megabytes(estimateBytes(timeline.duration, resolution, !!song))}
            </span>
          )}
          <Button
            onClick={exportVideo}
            disabled={rendering || !photos.length || !exportable}
            title={exportable ? undefined : 'Video export needs Chrome or Edge'}
          >
            <Download size={14} /> {rendering ? 'Rendering…' : 'Download video'}
          </Button>
        </div>
      </div>

      {!exportable && (
        <Card className="border-warn/35 bg-warn/8 text-[13px] text-text">
          This browser cannot encode video. Everything else on this page works — open it in
          Chrome or Edge to download the finished file.
        </Card>
      )}

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <div className="space-y-5">
          <Card className="space-y-3">
            <CardTitle>Style</CardTitle>
            <Field label="Theme">
              <Select value={themeKey} onValueChange={setThemeKey}>
                {Object.entries(THEMES).map(([key, option]) => (
                  <SelectItem key={key} value={key}>
                    {option.name}
                  </SelectItem>
                ))}
              </Select>
            </Field>
            <p className="text-xs text-muted">{theme.description}</p>

            <Field label="Opening line" hint="Printed above the name. Leave empty for none.">
              <Input
                value={titleLine}
                maxLength={60}
                placeholder={DEFAULT_TITLE_LINE}
                onChange={(e) => setTitleLine(e.target.value)}
              />
            </Field>

            <Field label="Video size">
              <Select value={resolution} onValueChange={setResolution}>
                {Object.entries(RESOLUTIONS).map(([key, option]) => (
                  <SelectItem key={key} value={key}>
                    {option.label}
                  </SelectItem>
                ))}
              </Select>
            </Field>
          </Card>

          <Card className="space-y-3">
            <div className="flex items-center justify-between gap-3">
              <CardTitle>Photographs</CardTitle>
              <span className="text-[12px] text-dim">
                {photos.length} of {MAX_PHOTOS}
              </span>
            </div>
            <p className="text-xs text-muted">
              Drag a row by its handle to reorder. The photographs are read from this computer
              and never uploaded — the order and settings are saved, the files are not.
            </p>

            {service.data.photo_url && !portraitAdded && (
              <button
                type="button"
                onClick={addPortrait}
                className="flex w-full items-center gap-2.5 rounded-md border border-dashed border-border-2 px-3 py-2 text-left transition-colors hover:bg-raised"
              >
                <img
                  src={service.data.photo_url}
                  alt=""
                  className="h-8 w-8 flex-none rounded-full object-cover"
                />
                <span className="min-w-0 flex-1 text-[12px] text-muted">
                  Start with the pamphlet photograph
                </span>
                <UserRound size={14} className="flex-none text-dim" />
              </button>
            )}

            <PhotoList
              photos={photos}
              onReorder={setPhotos}
              onRemove={removePhoto}
              onRotate={rotatePhoto}
              onPreview={setPreview}
            />

            <div
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                addPhotos(e.dataTransfer.files);
              }}
              className="rounded-md border border-dashed border-border-2 px-3 py-4 text-center"
            >
              <Button
                variant="secondary"
                disabled={scanning > 0}
                onClick={() => photoInput.current?.click()}
              >
                <ImagePlus size={14} />{' '}
                {scanning
                  ? `Checking ${scanning} photograph${scanning > 1 ? 's' : ''}…`
                  : 'Add photographs'}
              </Button>
              <p className="mt-2 text-[11px] text-dim">or drop them here</p>
            </div>
            <input
              ref={photoInput}
              type="file"
              multiple
              accept={ACCEPT.join(',')}
              className="sr-only"
              aria-label="Photographs for the slideshow"
              onChange={(e) => {
                addPhotos(e.target.files);
                // Cleared, or choosing the same folder twice fires no change event.
                e.target.value = '';
              }}
            />
          </Card>

          <Card className="space-y-3">
            <CardTitle>Music</CardTitle>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="secondary"
                disabled={songBusy}
                onClick={() => songInput.current?.click()}
              >
                <Music size={14} />{' '}
                {songBusy ? 'Reading song…' : song ? 'Replace song' : 'Choose a song'}
              </Button>
              {song && (
                <>
                  <span className="min-w-0 flex-1 truncate text-[12px] text-muted">
                    {song.file.name} · {clock(song.buffer.duration)}
                  </span>
                  <Button
                    variant="ghost"
                    aria-label="Remove song"
                    onClick={() => {
                      URL.revokeObjectURL(song.url);
                      setSong(null);
                      setSongStart(0);
                      seek(0);
                    }}
                  >
                    <X size={14} />
                  </Button>
                </>
              )}
            </div>

            {song && songMax > 0 && (
              <Field
                as="div"
                label={`Start the song at ${clock(songStart)}`}
                hint="Skips a slow intro, so the music is under way by the first photograph."
              >
                <input
                  type="range"
                  min={0}
                  max={songMax}
                  step={1}
                  value={songStart}
                  aria-label="Song start"
                  onChange={(e) => {
                    setPlaying(false);
                    setSongStart(Number(e.target.value));
                  }}
                  className="h-1 w-full cursor-pointer appearance-none rounded-full bg-border-2 accent-accent"
                />
              </Field>
            )}

            <input
              ref={songInput}
              type="file"
              accept="audio/*"
              className="sr-only"
              aria-label="Song for the slideshow"
              onChange={(e) => {
                chooseSong(e.target.files?.[0]);
                e.target.value = '';
              }}
            />
            <TimingNote
              timeline={timeline}
              song={song}
              songStart={songStart}
              photoCount={photos.length}
            />
          </Card>
        </div>

        <Card className="space-y-3 lg:sticky lg:top-[70px]">
          {/* The stage, not the canvas, is what goes fullscreen: on a screen that is not 16:9
              the bars either side are then the theme's own ground rather than browser black. */}
          <div
            ref={stageRef}
            style={{ background: theme.bg }}
            className={
              presenting
                ? 'flex h-full w-full items-center justify-center'
                : 'overflow-hidden rounded-md'
            }
          >
            <canvas
              ref={canvasRef}
              width={presenting ? PRESENT_WIDTH : PREVIEW_WIDTH}
              height={presenting ? PRESENT_HEIGHT : PREVIEW_HEIGHT}
              className={presenting ? 'max-h-full max-w-full' : 'w-full'}
            />
          </div>

          <div className="flex items-center gap-3">
            <Button
              variant="secondary"
              disabled={!photos.length || rendering}
              aria-label={playing ? 'Pause' : 'Play'}
              onClick={() => {
                if (!playing && playhead.current >= timeline.duration) seek(0);
                setPlaying(!playing);
              }}
            >
              {playing ? <Pause size={14} /> : <Play size={14} />}
            </Button>

            <input
              ref={scrubRef}
              type="range"
              min={0}
              max={Math.max(timeline.duration, 0.001)}
              step={0.05}
              value={shownTime}
              disabled={!photos.length}
              aria-label="Playhead"
              onChange={(e) => {
                setPlaying(false);
                seek(Number(e.target.value));
              }}
              className="h-1 flex-1 cursor-pointer appearance-none rounded-full bg-border-2 accent-accent"
            />

            <span className="shrink-0 font-mono text-[11px] tabular-nums text-dim">
              <span ref={timeRef}>{clock(shownTime)}</span> / {clock(timeline.duration)}
            </span>

            {/* The fallback for the morning the USB stick will not mount on the chapel
                laptop. Same drawing code as the file, played straight from the browser. */}
            <Button
              variant="secondary"
              disabled={!photos.length || rendering}
              onClick={present}
              title="Play fullscreen"
            >
              <Maximize size={14} /> Present
            </Button>
          </div>

          {song && <audio ref={audioRef} src={song.url} preload="auto" className="sr-only" />}
        </Card>
      </div>

      <Modal
        open={!!preview}
        onOpenChange={(next) => !next && setPreview(null)}
        title={preview?.file.name}
        width="max-w-4xl"
      >
        {/* On the theme's own ground, so a portrait shows the bars it will actually have in
            the video rather than sitting on panel grey. Turned a quarter at a time capping
            both axes, or a sideways photograph rotates its long edge out of the dialog. */}
        <img
          src={preview?.url}
          alt={preview?.file.name ?? ''}
          style={{
            transform: quarterTurn(preview?.rotation),
            maxHeight: '70dvh',
            maxWidth: preview?.rotation % 2 ? '70dvh' : '100%',
            background: theme.bg,
          }}
          className="mx-auto w-auto rounded-md object-contain"
        />
      </Modal>

      <ConfirmDialog
        open={confirmLeave}
        onOpenChange={setConfirmLeave}
        title="Leave the slideshow?"
        description="The theme, running order and settings are saved. The photographs themselves are not — you will have to pick the folder again, and the order will come back when you do."
        confirmLabel="Leave"
        onConfirm={() => navigate(`/services/${id}`)}
      />
    </>
  );
}

// Quiet, never a toast: a failed autosave is not something to interrupt someone mid-sentence
// about, and the next edit retries it anyway.
function SaveStatus({ state }) {
  // flex-none so the heading beside it is what truncates on a narrow window, not this.
  const className = 'flex-none text-[12px]';
  if (state === 'saving') return <span className={`${className} text-dim`}>Saving…</span>;
  if (state === 'error') return <span className={`${className} text-warn`}>Couldn&rsquo;t save</span>;
  if (state === 'saved') return <span className={`${className} text-dim`}>Saved</span>;
  return null;
}

/** What the timing worked out to, in words, before anyone spends a minute rendering it. */
function TimingNote({ timeline, song, songStart, photoCount }) {
  if (!photoCount) return <p className="text-xs text-dim">Add photographs to see the timing.</p>;

  if (timeline.fit === 'floor') {
    const silence = timeline.duration - (song.buffer.duration - songStart);
    return (
      <p className="text-xs text-warn">
        {photoCount} photographs need at least {clock(timeline.duration)}, but there is only{' '}
        {clock(song.buffer.duration - songStart)} of song left from {clock(songStart)} — the
        last {clock(silence)} will be silent. Start the song earlier, choose a longer one, or
        remove some photographs.
      </p>
    );
  }

  if (timeline.fit === 'ceiling') {
    return (
      <p className="text-xs text-muted">
        {photoCount} photographs at {clock(timeline.photoSeconds)} each fills{' '}
        {clock(timeline.duration)}, so the song fades out before it ends. Add more photographs
        to use the whole track.
      </p>
    );
  }

  if (timeline.fit === 'song') {
    return (
      <p className="text-xs text-muted">
        Fitted to the song: {clock(timeline.duration)}, about{' '}
        {timeline.photoSeconds.toFixed(1)} seconds a photograph, ending as the music does.
      </p>
    );
  }

  return (
    <p className="text-xs text-muted">
      No song yet — five seconds a photograph, {clock(timeline.duration)} in total. Choosing a
      song fits the show to its length.
    </p>
  );
}

/**
 * Reorder.Group from `motion`, the same pattern the order of service uses -- no drag library
 * was added for this either.
 *
 * Unlike the order of service, there are no up/down buttons: forty photographs is a long
 * enough list that two extra buttons a row is real clutter, and dragging is how anyone with
 * a mouse actually reorders. motion's Reorder has no keyboard dragging of its own, so the
 * grip handle carries it instead -- focusable, and ArrowUp/ArrowDown move the row. Dropping
 * the buttons without that would have made reordering mouse-only.
 */
function PhotoList({ photos, onReorder, onRemove, onRotate, onPreview }) {
  if (!photos.length) return null;

  return (
    <Reorder.Group
      axis="y"
      values={photos}
      onReorder={onReorder}
      // A hundred rows is about 4,600px of card, which buries the music picker and the add
      // button somewhere below the fold. Capped at roughly nine rows: enough to see a run of
      // photographs in context, short enough that everything else on the page stays put.
      //
      // layoutScroll is what keeps dragging honest once the list is scrolled -- without it
      // motion measures every row against an unscrolled container and rows land in the wrong
      // place. Note that a drag still cannot leave the visible window: moving a photograph
      // from first to sixtieth is what the handle's arrow keys are for.
      layoutScroll
      className="max-h-[420px] space-y-1.5 overflow-y-auto overscroll-contain pr-1"
    >
      {photos.map((photo, i) => (
        <PhotoRow
          key={photo._k}
          photo={photo}
          index={i}
          count={photos.length}
          onMove={(delta) => {
            const to = i + delta;
            if (to < 0 || to >= photos.length) return;
            const next = [...photos];
            [next[i], next[to]] = [next[to], next[i]];
            onReorder(next);
          }}
          onRemove={() => onRemove(i)}
          onRotate={() => onRotate(i)}
          onPreview={() => onPreview(photo)}
        />
      ))}
    </Reorder.Group>
  );
}

function PhotoRow({ photo, index, count, onMove, onRemove, onRotate, onPreview }) {
  // Drag from the handle only, so a click on the thumbnail is not a failed drag.
  const controls = useDragControls();
  const [dragging, setDragging] = useState(false);

  return (
    <Reorder.Item
      value={photo}
      dragListener={false}
      dragControls={controls}
      whileDrag={{ scale: 1.01, zIndex: 1, position: 'relative' }}
      // The lift shadow is a class, not a whileDrag value. Anything whileDrag writes is an
      // inline style, and motion clears those by ceasing to write them -- it never unsets
      // them -- so the shadow stayed burnt onto every row that had ever been dragged.
      // A class React owns comes off cleanly.
      onDragStart={() => setDragging(true)}
      onDragEnd={() => setDragging(false)}
      className={`flex items-center gap-2 rounded-md bg-panel${dragging ? ' shadow-[var(--shadow)]' : ''}`}
    >
      <button
        type="button"
        aria-label={`Move photograph ${index + 1} of ${count} — drag, or use the up and down arrow keys`}
        onPointerDown={(e) => controls.start(e)}
        onKeyDown={(e) => {
          if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
          // Or the arrow keys scroll the panel out from under the row being moved.
          e.preventDefault();
          const handle = e.currentTarget;
          onMove(e.key === 'ArrowUp' ? -1 : 1);
          // The list scrolls, so a row walked past the edge would leave the operator holding
          // a key with nothing visibly happening. Focus does not move here -- the element
          // does -- so nothing brings it back into view on its own.
          requestAnimationFrame(() => handle.scrollIntoView({ block: 'nearest' }));
        }}
        className="flex h-10 w-5 flex-none cursor-grab touch-none items-center justify-center rounded text-dim transition-colors hover:text-text focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 active:cursor-grabbing"
      >
        <GripVertical size={15} />
      </button>

      <span className="w-5 flex-none font-mono text-[11px] tabular-nums text-dim">{index + 1}</span>

      {/* The thumbnail is 58px wide, which is enough to tell photographs apart and not
          enough to tell whether you picked the right one. Clicking opens it properly. */}
      <button
        type="button"
        onClick={onPreview}
        aria-label={`Preview ${photo.file.name}`}
        className="group relative h-10 w-[58px] flex-none overflow-hidden rounded border border-border-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
      >
        {/* A 58px thumbnail is a full-resolution phone photograph being downscaled by the
            browser. `async` keeps that decode off the main thread, and `lazy` means the
            ninety rows below the scroll fold are never decoded at all until scrolled to. */}
        <img
          src={photo.url}
          alt=""
          loading="lazy"
          decoding="async"
          style={{ transform: quarterTurn(photo.rotation, THUMB_W / THUMB_H) }}
          className="h-full w-full object-cover transition-transform"
        />
        <span className="absolute inset-0 flex items-center justify-center bg-black/55 text-white opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
          <ZoomIn size={14} />
        </span>
      </button>

      <span className="min-w-0 flex-1 truncate text-[12px] text-muted">{photo.file.name}</span>

      <button
        type="button"
        aria-label={`Rotate photograph ${index + 1}`}
        title="Rotate a quarter turn"
        onClick={onRotate}
        className={ROW_ACTION}
      >
        <RotateCw size={14} />
      </button>

      <button
        type="button"
        aria-label={`Remove photograph ${index + 1}`}
        title={`Remove photograph ${index + 1}`}
        onClick={onRemove}
        className={ROW_ACTION}
      >
        <X size={15} />
      </button>
    </Reorder.Item>
  );
}
