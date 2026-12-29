import { defineProtoConfig } from '@protohq/cli/config';

export default defineProtoConfig({
  title: 'teia',
  specs: {
    system: 'Design system',
    screens: 'Screens',
    levels: 'Levels for a CTO, a manager and a tech lead (the first two are in teia, the map header is not)',
    proposals: 'Proposals (not in the product)',
  },
  audit: {
    widths: [390, 834, 1440],
    theme: 'both',
    // The visual evaluation sends screenshots to Proto's servers. Everything here stays on this machine.
    visual: { enabled: false },
  },
});
