import { motion } from 'motion/react';
import { ClassicBifold } from './templates/ClassicBifold';
import { SHEET_W, SHEET_H } from './sheet';

/**
 * The sheet, turnable. Two ClassicBifold instances -- one rendering the outer spread, one
 * the inner -- stacked and counter-rotated on a preserved-3d card. The template needs no
 * notion of a flip, and what you are watching is physically what the paper does: one sheet
 * turning over, not a new page sliding in.
 *
 * Shared by the inline preview and the full-screen viewer so the two cannot drift into
 * turning over at different speeds or in different directions. The caller owns `flipped`
 * and the measured `scale`; this owns nothing.
 *
 * `frontRef` reaches the front face's scaling wrapper, which is what usePanelOverflow
 * measures. It goes to one face only: each face carries a whole pamphlet, so measuring the
 * card would find every panel twice.
 */
export function PamphletFlip({ data, flipped, scale, frontRef }) {
  return (
    <motion.div
      className="pamphlet-flip-card"
      style={{ width: SHEET_W * scale, height: SHEET_H * scale }}
      animate={{ rotateY: flipped ? 180 : 0 }}
      transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
    >
      <Face scale={scale} innerRef={frontRef}>
        <ClassicBifold data={data} spread="cover" />
      </Face>
      <Face scale={scale} back>
        <ClassicBifold data={data} spread="inside" />
      </Face>
    </motion.div>
  );
}

function Face({ scale, back, innerRef, children }) {
  return (
    <div className={`pamphlet-flip-face${back ? ' pamphlet-flip-back' : ''}`}>
      <div
        ref={innerRef}
        className="pamphlet-scale origin-top-left"
        style={{ '--pamphlet-scale': scale }}
      >
        {children}
      </div>
    </div>
  );
}
