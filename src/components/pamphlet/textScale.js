// The type-size steps the builder offers, largest first.
//
// One list rather than the select's options and a separate rule for the fit button: two
// lists drift, and "shrink to fit" landing on a size the select cannot display leaves the
// control showing the wrong number for the pamphlet in front of it.
//
// The floor mirrors the check constraint on pamphlets.text_scale and the clamp in
// resolvePamphletData. 0.8 is where the 11px order-of-service times stop being comfortably
// readable in print for the older mourners who make up most of a congregation; past that
// the answer is a shorter obituary, not smaller type. Deliberately not imported by either
// of those two -- the column's bounds are a database guard against any writer, and tying
// them to whatever the UI currently offers is how a widened select silently starts writing
// rows the check constraint rejects.
export const TEXT_SCALES = [1, 0.95, 0.9, 0.85, 0.8];

// The next step down, or undefined at the floor. Takes any number rather than only a listed
// one, so a scale written straight into the database can still be stepped -- and only ever
// downwards, which is the whole contract: fitting never enlarges type nobody asked to grow.
export const nextTextScale = (scale) => TEXT_SCALES.find((s) => s < scale);
