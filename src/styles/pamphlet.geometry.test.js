import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// The pamphlet is a physical object, and §10 of the brief says to verify it against real
// A4 dimensions rather than eyeball it on screen. These read the stylesheet and check the
// arithmetic, so a stray edit -- 148.5mm quietly becoming 148mm, the fold guide surviving
// into print -- fails here rather than on a hundred sheets of paper.

const css = readFileSync(new URL('./pamphlet.css', import.meta.url), 'utf8');

const rule = (selector) => {
  const at = css.indexOf(selector + ' {');
  assert.notEqual(at, -1, `no rule found for ${selector}`);
  return css.slice(at, css.indexOf('}', at));
};

// A4 landscape, in millimetres.
const SHEET_W = 297;
const SHEET_H = 210;

test('the sheet is exactly A4 landscape', () => {
  const spread = rule('.pamphlet-spread');
  assert.match(spread, new RegExp(`width:\\s*${SHEET_W}mm`));
  assert.match(spread, new RegExp(`height:\\s*${SHEET_H}mm`));
});

test('two panels fold into one sheet with nothing left over', () => {
  const panel = rule('.pamphlet-panel');
  const width = Number(/width:\s*([\d.]+)mm/.exec(panel)[1]);
  const height = Number(/height:\s*([\d.]+)mm/.exec(panel)[1]);

  // The fold lands dead centre. A panel a millimetre out puts the crease through the
  // cover photo on every copy.
  assert.equal(width * 2, SHEET_W, `two ${width}mm panels make ${width * 2}mm, not ${SHEET_W}mm`);
  assert.equal(height, SHEET_H);
  // A5 portrait is 148.5 x 210 -- what a folded A4 landscape sheet gives you.
  assert.equal(width, 148.5);
});

test('panel margins leave a usable text column', () => {
  const panel = rule('.pamphlet-panel');
  const [, vertical, horizontal] = /padding:\s*([\d.]+)mm\s+([\d.]+)mm/.exec(panel).map(Number);
  const textWidth = 148.5 - horizontal * 2;
  const textHeight = SHEET_H - vertical * 2;

  assert.ok(textWidth > 100, `${textWidth}mm text column is too narrow to set a paragraph in`);
  assert.ok(textHeight > 150, `${textHeight}mm text height leaves too little room`);
  // The cover photo is 62mm across and has to fit inside the column with room to breathe.
  assert.ok(textWidth > 62, `a 62mm photo does not fit a ${textWidth}mm column`);
});

test('the page is set up for borderless A4 landscape', () => {
  // '@page {' with the brace, not bare '@page' -- the file mentions the at-rule in a
  // comment first, and matching that found a block with no declarations in it.
  const at = css.indexOf('@page {');
  assert.notEqual(at, -1, 'no @page rule found');
  const page = css.slice(at, css.indexOf('}', at));
  assert.match(page, /size:\s*A4 landscape/);
  // Any margin and the 297mm sheet is scaled down to fit, which shrinks every measurement
  // on it and moves the fold.
  assert.match(page, /margin:\s*0/);
});

test('the fold guide is a screen aid only', () => {
  // On paper it would print as a dashed line down the middle of the finished pamphlet.
  const printBlock = css.slice(css.indexOf('@media print'));
  assert.match(printBlock, /\.pamphlet-panel \+ \.pamphlet-panel\s*\{\s*border-left:\s*none/);
});

test('both sheets print even though only one is on screen', () => {
  // They are the two sides of one piece of paper; a duplex printer needs both.
  const printBlock = css.slice(css.indexOf('@media print'));
  assert.match(printBlock, /\.pamphlet-spread\s*\{[^}]*display:\s*flex\s*!important/);
  assert.match(printBlock, /page-break-after:\s*always/);
});

test('the preview scale is undone for print', () => {
  // The on-screen sheet is transform-scaled to fit the pane. Printing that would emit a
  // pamphlet at whatever fraction of A4 the window happened to be.
  const printBlock = css.slice(css.indexOf('@media print'));
  assert.match(printBlock, /\.pamphlet-scale\s*\{[^}]*transform:\s*none/);
});

test('unset fields leave no mark on paper', () => {
  const printBlock = css.slice(css.indexOf('@media print'));
  assert.match(printBlock, /\.pamphlet-unset\s*\{\s*display:\s*none/);
});

// --- Regressions from the code review -------------------------------------------------

test('the inactive spread keeps its layout so overflow can be measured', () => {
  // With `display: none` the interior panels had scrollHeight 0, so the overflow warning
  // -- the whole point of measuring -- could never fire while the preview showed the
  // cover, which is its default. visibility:hidden preserves layout; display:none does not.
  const hidden = rule(".pamphlet-spread[data-visible='false']");
  assert.match(hidden, /visibility:\s*hidden/);
  assert.doesNotMatch(hidden, /display:\s*none/);
});

test('the print reset targets the element that actually carries the height', () => {
  // The original rule reset .pamphlet-scale, which never had a height -- the scaled height
  // and overflow:hidden live on its parent frame. The sheet printed clipped to the
  // on-screen preview height, and this file's earlier assertion passed anyway because it
  // only checked that `transform: none` appeared somewhere in the print block.
  const printBlock = css.slice(css.indexOf('@media print'));
  const frame = printBlock.slice(printBlock.indexOf('.pamphlet-frame'));
  assert.match(frame, /height:\s*auto\s*!important/);
  assert.match(frame, /overflow:\s*visible\s*!important/);
  // position:sticky on the preview pane establishes a containing block, which is what
  // let the frame clip an absolutely positioned .pamphlet in the first place -- and it
  // would anchor the sheet to the top of the preview column rather than the page.
  assert.match(printBlock, /\.pamphlet-preview\s*\{[^}]*position:\s*static\s*!important/);
  // Narrowly, though. A `.pamphlet-frame *` reset would also flatten .pamphlet itself,
  // whose position:absolute is what lifts the sheet clear of the hidden chrome. Matched
  // as a rule, because that phrase also appears in the comment explaining it.
  assert.doesNotMatch(printBlock, /\.pamphlet-frame \*\s*\{/);
});

test('both spreads return to the flow for print', () => {
  // They are the two sides of one sheet; the hidden one must print, and must not print
  // stacked on top of the other at position:absolute.
  const printBlock = css.slice(css.indexOf('@media print'));
  const hidden = printBlock.slice(printBlock.indexOf(".pamphlet-spread[data-visible='false']"));
  assert.match(hidden, /position:\s*static/);
  assert.match(hidden, /visibility:\s*visible/);
});

test('the full-screen viewer never reaches the printer', () => {
  // Radix keeps the inline preview mounted behind the dialog, so printing with it open put
  // three .pamphlet roots on the page, all pinned to top:0/left:0 by index.css.
  const printBlock = css.slice(css.indexOf('@media print'));
  assert.match(printBlock, /\.pamphlet-fullscreen\s*\{\s*display:\s*none\s*!important/);
});
