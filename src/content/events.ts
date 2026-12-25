import type { SecurityControl } from './projects';

/**
 * Crisis cards (GDD §8). Present: a card waits ~45 s, then auto-picks the default.
 * Away/offline: the default resolves immediately, and preparedness decides the outcome.
 */
export interface Effects {
  budget?: number;
  backlog?: number;
  csat?: number;
  techDebt?: number;
  integrity?: number;
  confidence?: number;
  /** Start an outage lasting this many days. */
  outage?: number;
  /** Apps and systems added (or retired, if negative). */
  apps?: number;
  /** Team burnout change. */
  burnout?: number;
  /**
   * Customers heard about it (D42): growth × (1 − fallout), fading over ~2 months.
   * Stacks with earlier fallout, up to a cap.
   */
  fallout?: number;
  flag?: string;
}

export interface CardOption {
  id: string;
  label: string;
  /** Mechanical hint shown under the label (authenticity layer: no hidden gotchas). */
  hint: string;
  isDefault?: boolean;
  requires?: { project?: string; budget?: number };
  effects: Effects;
  result: string;
  /** Optional gamble: roll p; success uses effects+result, fail uses these instead. */
  risk?: { p: number; effects: Effects; result: string };
}

export interface Card {
  id: string;
  title: string;
  from: string;
  body: string;
  /** Concept the card teaches (deep-cut tooltip). */
  teaches: string;
  weight: number;
  minDay?: number;
  minHeadcount?: number;
  /**
   * Security incidents (D37) are not drawn like other cards: they arrive through the
   * incident hazard, weighted by these numbers. Each active control multiplies the weight.
   */
  security?: {
    weight: number;
    cut: Partial<Record<SecurityControl, number>>;
    /** Weight scales with apps ÷ 30 (every connected app is a door). */
    perApp?: boolean;
    /** Weight scales with skipped upkeep (unpatched systems). */
    patchLag?: boolean;
  };
  options: CardOption[];
}

export const CARDS: Card[] = [
  {
    id: 'wifi_tv',
    title: 'The Wi-Fi password, but make it décor',
    from: 'CEO',
    body: '"Visitors keep asking for the Wi-Fi. Can we just put the password on the lobby TV? Big font. Maybe the company logo behind it."',
    teaches: 'Network segmentation: guests belong on a separate network, not on the one with the finance share.',
    weight: 3,
    options: [
      { id: 'guest', label: 'Set up a proper guest network', hint: '−$600 · tech debt −0.02 · CSAT +2', effects: { budget: -600, techDebt: -0.02, csat: 2 }, result: 'Guests get Wi-Fi. They do not get the finance share. Everyone wins, and nobody notices.' },
      { id: 'comply', label: 'Put it on the TV', hint: 'Free · tech debt +0.04', isDefault: true, effects: { techDebt: 0.04 }, result: 'The password is now 72pt Helvetica over a slowly rotating logo. A courier photographed it.' },
      { id: 'mugs', label: 'Counter-offer: print it on mugs', hint: '−$150 · CSAT +4 · tech debt +0.03', effects: { budget: -150, csat: 4, techDebt: 0.03 }, result: 'The mugs are a hit. Security is not improved, but morale is.' },
    ],
  },
  {
    id: 'reply_all',
    title: 'Reply-all storm',
    from: '#general',
    body: 'Someone emailed "All Staff" asking whose lunch is in the fridge. 31 replies so far, mostly "please remove me from this list".',
    teaches: 'Distribution list hygiene: restrict who can post to all-company lists before, not during, the storm.',
    weight: 3,
    minHeadcount: 18,
    options: [
      { id: 'lock', label: 'Lock the distribution list', hint: '+3 tickets · tech debt −0.01', isDefault: true, effects: { backlog: 3, techDebt: -0.01 }, result: 'The list is locked. Three people file tickets asking why they can\'t email everyone.' },
      { id: 'plea', label: 'Reply-all asking everyone to stop replying-all', hint: '+10 tickets · CSAT −5', effects: { backlog: 10, csat: -5 }, result: 'Your message is reply-alled 40 times with "+1". You have become part of the problem.' },
      { id: 'burn', label: 'Let it burn out on its own', hint: '+6 tickets', effects: { backlog: 6 }, result: 'It dies down after lunch. The lunch is never claimed.' },
    ],
  },
  {
    id: 'shadow_it',
    title: 'Shadow IT discovered',
    from: 'Finance',
    body: 'Marketing has 14 SaaS subscriptions on a company credit card. Three are the same tool. One is a "vibes analytics" platform.',
    teaches: 'SaaS sprawl: unmanaged tools mean duplicated spend, unknown data flows and orphaned accounts.',
    weight: 2,
    minDay: 30,
    options: [
      { id: 'audit', label: 'Audit and consolidate', hint: '+4 tickets · budget +$1,200 · tech debt −0.03 · 3 fewer apps', effects: { backlog: 4, budget: 1200, techDebt: -0.03, apps: -3 }, result: 'Down to 6 subscriptions. Marketing is furious about the vibes.' },
      { id: 'ignore', label: 'Not your problem (yet)', hint: 'Tech debt +0.05 · 3 more apps', isDefault: true, effects: { techDebt: 0.05, apps: 3 }, result: 'By next quarter it is 19 subscriptions.' },
      { id: 'approve', label: 'Approve it all retroactively', hint: 'CSAT +3 · tech debt +0.08 · integrity −1 · 6 more apps', effects: { csat: 3, techDebt: 0.08, integrity: -1, apps: 6 }, result: 'Marketing loves you. Future-you does not.' },
    ],
  },
  {
    id: 'friday_deploy',
    title: 'Friday, 4:55 pm',
    from: 'Dev team',
    body: '"Tiny change, totally safe, can we push it to prod before the weekend? It\'s like three lines. Maybe forty."',
    teaches: 'Change management: unreviewed late changes are a leading cause of outages.',
    weight: 2,
    minDay: 20,
    options: [
      {
        id: 'approve', label: 'Approve it', hint: '60%: fine · 40%: outage', isDefault: true, effects: {}, result: 'It deploys cleanly. You remain suspicious.',
        risk: { p: 0.4, effects: { outage: 0.8, techDebt: 0.02 }, result: 'It was not three lines. The site is down. The dev who pushed it has left for the weekend.' },
      },
      { id: 'freeze', label: 'Enforce a change freeze', hint: 'CSAT −3 · tech debt −0.02', effects: { csat: -3, techDebt: -0.02 }, result: 'The devs call you "the Department of No" in a channel they think you can\'t see.' },
      { id: 'cab', label: 'Add it to Tuesday\'s change review', hint: 'CSAT −1', effects: { csat: -1 }, result: 'On Tuesday it turns out to be 400 lines. The review catches two bugs.' },
    ],
  },
  {
    id: 'gift_cards',
    title: 'Urgent request from "the CEO"',
    from: 'ceo.pivotly@freemail.example',
    body: '"Are you at your desk? I need you to buy 10 gift cards for a client. Very urgent. Do not call me, I am in a meeting."',
    teaches: 'Business email compromise: urgency + secrecy + gift cards is the classic pattern.',
    weight: 2,
    minDay: 15,
    options: [
      { id: 'training', label: 'Run phishing awareness training', hint: '−$800 · CSAT −1 · a security control: fewer phishing incidents', effects: { budget: -800, csat: -1, flag: 'phish_training' }, result: 'Everyone sits through 40 minutes of slides. Two people still click the test link.' },
      { id: 'warn', label: 'Send a company-wide warning', hint: '+5 tickets ("is THIS email real?")', effects: { backlog: 5 }, result: 'You receive 5 tickets asking if your warning email is a phishing email. Fair.' },
      {
        id: 'ignore', label: 'Ignore it, everyone knows', hint: '70%: nothing · 30%: someone buys the cards', isDefault: true, effects: {}, result: 'Nobody falls for it. This time.',
        risk: { p: 0.3, effects: { budget: -2000, confidence: -4 }, result: 'Someone in Sales bought the gift cards. $2,000, charged to IT for some reason.' },
      },
    ],
  },
  {
    id: 'lost_laptop',
    title: 'Laptop left on the train',
    from: 'Sales',
    body: '"Small thing. My laptop is on the 8:15 to the coast. Well, it was. It has the customer list on it. And my password is on a sticky note on the lid."',
    teaches: 'Device management: full-disk encryption and remote wipe turn a breach into an inconvenience.',
    weight: 2,
    minDay: 25,
    options: [
      { id: 'wipe', label: 'Remote-wipe it', hint: 'Needs: Standard laptop image · −$1,400 replacement', requires: { project: 'image' }, effects: { budget: -1400, techDebt: -0.01 }, result: 'Wiped before the train reaches the coast. The standard image pays for itself.' },
      { id: 'report', label: 'File an incident report, replace the laptop', hint: '−$1,400 · tech debt +0.02', isDefault: true, effects: { budget: -1400, techDebt: 0.02 }, result: 'Reported, replaced, and quietly worried about for months.' },
      { id: 'pretend', label: 'Pretend you didn\'t read this', hint: 'Integrity −5 · tech debt +0.04', effects: { integrity: -5, techDebt: 0.04 }, result: 'You archive the email. It is still on the train. So is the sticky note.' },
    ],
  },
  {
    id: 'printer',
    title: 'The Printer',
    from: '#it-help',
    body: '"The printer is jammed again. I opened all the little doors. There are more little doors than there were yesterday."',
    teaches: 'Some problems are not technical. They are spiritual.',
    weight: 3,
    options: [
      { id: 'fix', label: 'Fix it', hint: '+1 ticket', isDefault: true, effects: { backlog: 1 }, result: 'Fixed. It will jam again. You both know this.' },
      { id: 'replace', label: 'Buy a new printer', hint: '−$900 · CSAT +2', effects: { budget: -900, csat: 2 }, result: 'The new printer arrives. It is already jammed. Nobody can explain how.' },
      { id: 'walk', label: 'Put up an OUT OF ORDER sign', hint: 'CSAT −2', effects: { csat: -2 }, result: 'The sign joins the others. It is a collection now.' },
    ],
  },
  {
    id: 'admin_rights',
    title: 'Admin rights, "just for today"',
    from: 'Design',
    body: '"Can I have admin on my laptop? Just for today. Just to install one font. Okay, three fonts and a screensaver."',
    teaches: 'Least privilege: standing admin rights turn one bad download into a company-wide incident.',
    weight: 2,
    minDay: 10,
    options: [
      { id: 'install', label: 'Install the fonts for them', hint: '+2 tickets · CSAT +1', effects: { backlog: 2, csat: 1 }, result: 'Fonts installed. The screensaver is politely declined.' },
      { id: 'grant', label: 'Grant admin rights', hint: 'CSAT +3 · tech debt +0.05', isDefault: true, effects: { csat: 3, techDebt: 0.05 }, result: 'They now have admin. By Friday they also have four browser toolbars.' },
      { id: 'deny', label: 'Deny it, cite policy', hint: 'CSAT −3 · tech debt −0.01', effects: { csat: -3, techDebt: -0.01 }, result: 'You link the policy. It is a policy you wrote on the spot. It is a good policy.' },
    ],
  },
];

/** Security incidents (D37): the second act, from ~30 employees. Sources are in each card's `teaches`. */
export const SECURITY_CARDS: Card[] = [
  {
    id: 'account_takeover',
    title: 'Impossible travel',
    from: 'Sign-in alerts',
    body: 'Priya in Finance signed in from Lagos at 09:02 and from Leeds at 09:04. She is in Leeds. Yesterday she opened a "shared invoice" that asked for her password. Twice.',
    teaches: 'Credential theft is the top way in (Verizon DBIR 2025: credential abuse leads the human-element breaches). MFA stops almost all of it: Microsoft Research (2023) measured 99.2% fewer compromises.',
    weight: 0,
    security: { weight: 1, cut: { mfa: 0.1, sso: 0.8, training: 0.7 } },
    options: [
      { id: 'contain', label: 'Lock the account, reset it, check the mailbox rules', hint: '−$1,500 (forensics) · +8 tickets · growth −20% (fades)', effects: { budget: -1500, backlog: 8, fallout: 0.2 }, result: 'Found a forwarding rule sending every customer invoice to "acc0unts@". Two customers got very convincing "new bank details" emails. Sales is making apology calls.' },
      { id: 'reset_all', label: 'Force a password reset for everyone', hint: '+15 tickets · CSAT −4 · growth −20% (fades)', effects: { backlog: 15, csat: -4, fallout: 0.2 }, result: 'Everyone resets. Half of them pick last year\'s password with a 2 on the end. Two customers had already received "new bank details" from Priya.' },
      {
        id: 'ignore', label: 'It\'s probably the VPN', hint: '50%: it was the VPN · 50%: customers get scammed (−$5,000, board −6, growth −35%)', isDefault: true, effects: {}, result: 'It was the VPN. This time.',
        risk: { p: 0.5, effects: { budget: -5000, confidence: -6, csat: -3, fallout: 0.35 }, result: 'It was not the VPN. Two customers paid invoices into a new bank account after a very polite email from "Priya". You credit them $5,000. Their lawyers would like a call anyway.' },
      },
    ],
  },
  {
    id: 'ransomware',
    title: 'Everything is .pivotlocked',
    from: 'The file server',
    body: 'Every file on the share now ends in .pivotlocked. Each folder has a README with a Bitcoin address and, weirdly, a link to a customer support chat.',
    teaches: 'Ransomware shows up in 88% of small-business breaches (Verizon DBIR 2025). Tested backups decide how it ends: about half of victims restore from backups, about half pay (Sophos, State of Ransomware 2025).',
    weight: 0,
    minHeadcount: 35,
    security: { weight: 0.6, cut: { patching: 0.6, mfa: 0.7, training: 0.6 } },
    options: [
      { id: 'restore', label: 'Restore from backups', hint: 'Needs: tested backups · 1-day outage · +10 tickets · growth −5% (fades)', requires: { project: 'backups' }, effects: { outage: 1, backlog: 10, fallout: 0.05 }, result: 'Wiped, restored, back by tomorrow. The backups everyone teased you for testing just paid for themselves.' },
      {
        id: 'pay', label: 'Pay the ransom', hint: '−$12,000 · integrity −3 · board −4 · growth −20% (fades) · 70%: 1-day outage · 30%: the key doesn\'t work (4-day outage, board −10, growth −30%)', requires: { budget: 12000 },
        effects: { budget: -12000, integrity: -3, confidence: -4, outage: 1, fallout: 0.2 }, result: 'The decryptor works, slowly. The attackers ask you to rate your experience. They also kept a copy of the customer list.',
        risk: { p: 0.3, effects: { budget: -12000, integrity: -3, confidence: -10, outage: 4, fallout: 0.3 }, result: 'You paid. The decryptor crashes at 61%. You rebuild anyway, and the customer list turns up on a leak site.' },
      },
      { id: 'rebuild', label: 'Rebuild everything from scratch', hint: '4-day outage · +15 tickets · board −10 · growth −30% (fades) · tech debt −0.05 (clean slate)', isDefault: true, effects: { outage: 4, backlog: 15, confidence: -10, techDebt: -0.05, fallout: 0.3 }, result: 'Four days of reinstalling everything. Sales, hiring and the printer all stop. Customers notice. Only the printer seems relieved.' },
    ],
  },
  {
    id: 'vendor_breach',
    title: 'We take your security very seriously',
    from: 'A vendor you forgot you had',
    body: '"QuickSurveyly" emails to say an "unauthorised party" accessed customer data. You don\'t remember buying QuickSurveyly. Marketing does. Marketing connected it to the CRM.',
    teaches: 'Third-party risk: every connected app is a door. Third-party involvement in breaches doubled to 30% (Verizon DBIR 2025). Fewer apps, and SSO to cut access in one place, shrink it.',
    weight: 0,
    security: { weight: 1, cut: { sso: 0.5 }, perApp: true },
    options: [
      { id: 'rotate', label: 'Revoke its access, rotate keys, audit integrations', hint: '−$400 · +8 tickets · 2 fewer apps · growth −5% (fades)', effects: { budget: -400, backlog: 8, apps: -2, fallout: 0.05 }, result: 'Revoked. While you were in there you found two more integrations nobody uses. Gone.' },
      { id: 'disclose', label: 'Tell affected customers, properly', hint: 'Board −3 · integrity +2 · growth −5% (fades)', effects: { confidence: -3, integrity: 2, fallout: 0.05 }, result: 'The board winces at the word "disclose". Customers appreciate hearing it from you, not the news.' },
      {
        id: 'wait', label: 'Wait for their next email', hint: 'Tech debt +0.03 · growth −10% (fades) · 30%: it gets worse (board −8, growth −35%)', isDefault: true, effects: { techDebt: 0.03, fallout: 0.1 }, result: 'Their next email says "no further action needed". You choose to believe it. Some customers read about it anyway.',
        risk: { p: 0.3, effects: { techDebt: 0.03, confidence: -8, fallout: 0.35 }, result: 'The breach included API keys to your CRM. A journalist calls the CEO. The CEO calls you.' },
      },
    ],
  },
  {
    id: 'exploit',
    title: 'Critical CVE, exploited in the wild',
    from: 'Security mailing list',
    body: 'The VPN box has a 9.8 vulnerability and proof-of-concept code is on GitHub. Someone in Ops says the VPN "hasn\'t been updated since the person who set it up left".',
    teaches: 'Patch latency: attackers exploit edge-device vulnerabilities within days of disclosure. Skipped maintenance is how they get in. Patch management is boring, and it is the job.',
    weight: 0,
    security: { weight: 1, cut: { patching: 0.15 }, patchLag: true },
    options: [
      { id: 'patched', label: 'Already patched (patch management)', hint: 'Nothing happens. That\'s the point.', requires: { project: 'patching' }, effects: {}, result: 'Patch management caught it on day one. Nobody notices. That\'s the job.' },
      { id: 'tonight', label: 'Emergency patch tonight', hint: 'Short outage · team burnout +10', effects: { outage: 0.3, burnout: 10 }, result: 'Patched by 1 am. Two people now hate maintenance windows, and they are right.' },
      {
        id: 'window', label: 'Wait for Sunday\'s maintenance window', hint: '45%: someone gets in first (2-day outage, board −8, growth −25%)', isDefault: true, effects: {}, result: 'Patched on Sunday. Nobody got in. You will never know how close it was.',
        risk: { p: 0.45, effects: { outage: 2, confidence: -8, techDebt: 0.03, fallout: 0.25 }, result: 'Someone got in on Thursday. You found out on Saturday, from them.' },
      },
    ],
  },
];

export const CARD = Object.fromEntries([...CARDS, ...SECURITY_CARDS].map((c) => [c.id, c])) as Record<string, Card>;
