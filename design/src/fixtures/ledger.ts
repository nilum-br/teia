// Fourteen days of a few calls, as stored snapshots would tell them.

/** seen: traffic. silent: the caller was visible and made no call. dark: teia could not have seen it. absent: before anyone declared it or saw it. */
export type Stretch = { kind: 'seen' | 'silent' | 'dark' | 'absent'; days: number };
export type Remembered = { from: string; to: string; declared: boolean; every?: string; stretches: Stretch[]; verdict: string; because: string };

export const DAYS = 14;
export const ledger: Remembered[] = [
  { from: 'orders', to: 'notifications', declared: true, stretches: [{ kind: 'seen', days: 1.5 }, { kind: 'silent', days: 12.5 }],
    verdict: 'Ask whether it is gone', because: 'Silent for 12 days, and teia could see orders the whole time.' },
  { from: 'inventory', to: 'legacy-stock', declared: true, stretches: [{ kind: 'seen', days: 4 }, { kind: 'dark', days: 8.6 }, { kind: 'silent', days: 1.4 }],
    verdict: 'Too early to say', because: 'Silent for 34 hours. For the 8 days before, teia could not see inventory.' },
  { from: 'partner-sync', to: 'catalog', declared: true, stretches: [{ kind: 'dark', days: 14 }],
    verdict: 'Nothing can be said', because: 'teia never saw partner-sync first-hand. No traffic here is not silence.' },
  { from: 'nightly-report', to: 'orders-db', declared: true, every: 'expected every 24h', stretches: Array.from({ length: 13 }, (): Stretch[] => [{ kind: 'silent', days: 0.86 }, { kind: 'seen', days: 0.14 }]).flat().concat([{ kind: 'silent', days: 1 }]),
    verdict: 'As expected', because: 'One burst a day. The next is due within the hour.' },
  { from: 'inventory', to: 'orders-db', declared: false, stretches: [{ kind: 'absent', days: 2 }, { kind: 'dark', days: 8 }, { kind: 'seen', days: 4 }],
    verdict: 'Declare it, or ask why', because: 'First seen 4 days ago, when teia could see inventory again. It may be older.' },
  { from: 'web', to: 'orders', declared: true, stretches: [{ kind: 'seen', days: 14 }],
    verdict: 'Nothing to do', because: 'Declared, and seen in every round.' },
];
