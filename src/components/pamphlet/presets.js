// Content the operator would otherwise retype for every service.
//
// Both lists are starting points, never locked: an order filled from the preset is edited
// like any other, and a chosen verse stays a plain text field afterwards. The value is in
// not typing "Prelude & Gathering" for the four hundredth time, and in not misattributing
// a verse that half the congregation knows by heart.

// The shape of a running order almost every service follows. Times are indicative and
// assume an 11:00 start -- the operator moves them.
export const STANDARD_ORDER = [
  { time: '11:00', title: 'Prelude & Gathering', performer: '' },
  { time: '11:10', title: 'Welcome', performer: '' },
  { time: '11:15', title: 'Hymn', performer: 'Congregation' },
  { time: '11:25', title: 'Reading', performer: '' },
  { time: '11:35', title: 'Reflections', performer: 'Family & Friends' },
  { time: '11:50', title: 'Closing Hymn', performer: 'Congregation' },
  { time: '12:00', title: 'Benediction', performer: '' },
];

// The verses families actually ask for. Attributions are the point as much as the words:
// getting one wrong is the kind of mistake that reaches a hundred printed copies and is
// noticed by exactly the person you would least want to notice it.
//
// All four are public domain -- Frye's poem was never copyrighted and she disclaimed
// authorship of any rights in it, the two scripture passages are King James, and Holland's
// sermon was published in 1910.
export const CLOSING_VERSES = [
  {
    id: 'frye',
    label: 'Do not stand at my grave and weep',
    text: 'Do not stand at my grave and weep, I am not there, I do not sleep.',
    attribution: 'Mary Elizabeth Frye',
  },
  {
    id: 'psalm-23',
    label: 'Psalm 23 — The Lord is my shepherd',
    text: 'The Lord is my shepherd; I shall not want. He maketh me to lie down in green pastures: he leadeth me beside the still waters.',
    attribution: 'Psalm 23',
  },
  {
    id: 'ecclesiastes-3',
    label: 'Ecclesiastes 3 — A time to every purpose',
    text: 'To every thing there is a season, and a time to every purpose under the heaven.',
    attribution: 'Ecclesiastes 3:1',
  },
  {
    id: 'holland',
    label: 'Death is nothing at all',
    text: 'Death is nothing at all. I have only slipped away to the next room. Call me by my old familiar name, speak to me in the easy way which you always used.',
    attribution: 'Henry Scott Holland',
  },
];
