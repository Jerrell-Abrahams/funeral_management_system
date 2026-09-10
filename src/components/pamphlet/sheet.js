// One A4 landscape sheet, in CSS pixels.
//
// CSS resolves physical units at a fixed 96dpi regardless of the actual display, so this is
// exact rather than approximate -- the same 297mm the stylesheet sets on .pamphlet-spread,
// expressed in the units a getBoundingClientRect() measurement comes back in.
//
// Shared by the inline preview and the full-screen one. Two copies of this constant would
// be two slightly different pamphlets the day someone changed one.
export const MM = 96 / 25.4;
export const SHEET_W = 297 * MM;
export const SHEET_H = 210 * MM;
