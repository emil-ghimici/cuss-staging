// "What do you need?" options, in the order the design spec lists them.
// `phrase` is how each one reads inside the composed email (so "AI" keeps its capitals).
// Short labels (2026-12-02): each fits half the group's width on a 360 px phone, so the chips sit in an even grid
// (thirds, halves or one column, whichever fits without a label wrapping). `was` is the label before that change:
// links already out there (/contact/?need=Automate%20a%20task) still tick the right chip.
export default [
  { label: 'Website', phrase: 'a website', was: 'A website' },
  { label: 'Automation', phrase: 'automating a task', was: 'Automate a task' },
  { label: 'Custom app', phrase: 'a custom app', was: 'A custom app' },
  { label: 'Dashboards', phrase: 'dashboards and reports', was: 'Dashboards & reports' },
  { label: 'Cloud & IT', phrase: 'cloud or IT help', was: 'Cloud / IT help' },
  { label: 'AI & data', phrase: 'an AI or data project', was: 'AI or data project' },
  { label: 'Not sure yet', phrase: '', unsure: true },
];
