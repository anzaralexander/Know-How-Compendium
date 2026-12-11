// Settings the founder may change without touching the rest of the code.
window.KNOWHOW_CONFIG = {
  // Link for "Didn't find it?". Leave empty to hide the link.
  // Google Forms "pre-filled link": put {q} where the search words should go.
  missedSearchFormUrl: 'https://docs.google.com/forms/d/e/1FAIpQLScs4sw__8mscV07Bnm_eZsIDebgcDgMSZOCYNiHpEN0xedPgg/viewform?usp=pp_url&entry.114128240={q}',

  // Shortcut finder (js/finder.js): search shows a personalized shortcut first, and falls back to the
  // normal results and entry pages. Set to false to turn it off without any other change.
  finder: true,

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
