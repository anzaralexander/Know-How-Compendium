// Settings the founder may change without touching the rest of the code.
window.KNOWHOW_CONFIG = {
  // Link for "Didn't find it?". Leave empty to hide the link.
  // Google Forms "pre-filled link": put {q} where the search words should go.
  missedSearchFormUrl: 'https://docs.google.com/forms/d/e/1FAIpQLScs4sw__8mscV07Bnm_eZsIDebgcDgMSZOCYNiHpEN0xedPgg/viewform?usp=pp_url&entry.114128240={q}',

  // Shortcut finder (js/finder.js): search shows a personalized shortcut first, and falls back to the
  // normal results and entry pages. Set to false to turn it off without any other change.
  finder: true,

  // Homepage: real shortcuts students can tap (label shown, search run), and the example answer under them.
  starters: [
    { label: 'My check engine light is on', q: 'check engine light' },
    { label: 'Make money as a student', q: 'make money' },
    { label: 'Build my first robot', q: 'build a robot' },
    { label: 'Fix a cracked phone screen', q: 'fix cracked phone screen' },
    { label: 'Write my first resume', q: 'write my first resume' },
    { label: 'Change a flat tire', q: 'change a flat tire' },
    { label: 'Make a video game', q: 'make a video game' },
    { label: 'Find scholarships', q: 'scholarships' },
  ],
  sampleShortcut: 'check engine light',

  // A light line shown when a search finds nothing. Never shown when the search sounds like an emergency or safety problem.
  noResultJokes: [
    'Our robots searched every shelf. They came back with a sandwich, but not this.',
    'Even our most know-it-all guide shrugged at this one.',
    'This one stumped us. Rare, but it happens.',
    'We looked under the couch cushions too. Nothing yet.',
    'Plot twist: nobody has written this guide yet. Want to tell us about it?',
  ],
  // Words that mean "no jokes": the student may be in trouble or danger.
  noJokeWords: 'fire smoke smoking burn burning gas leak shock shocked spark sparks hurt injured injury bleeding blood emergency 911 police crash accident unsafe danger dangerous poison overdose suicide kill die dying abuse threat scam stolen',

  // Release label shown in the footer.
  dataVersion: 'Data: V4 draft r17',

  // Entries merged into another one: old links go to the new entry.
  moved: { 'G-0035': 'G-0002', 'P-0001': 'G-0059', 'P-0015': 'P-0013', 'D-0004': 'G-0005' },

  // Homepage tiles, in order. Each one lists entries with that intent.
  intents: [
    { name: 'Learn something', icon: '🎓' },
    { name: 'Fix something', icon: '🔧' },
    { name: 'Build something', icon: '🔨' },
    { name: 'Use AI', icon: '🤖' },
    { name: 'Find parts and tools', icon: '🛒' },
    { name: 'Explore careers', icon: '💼' },
    { name: 'Money and life', icon: '👛' },
    { name: 'Engineering', icon: '📐' },
    { name: 'Discover', icon: '🧭' },
  ],

  // "Popular starting points" on the homepage: entry IDs.
  popular: ['G-0003', 'P-0003', 'G-0002', 'G-0014', 'G-0039'],
};
