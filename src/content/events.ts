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
      { id: 'audit', label: 'Audit and consolidate', hint: '+4 tickets · budget +$1,200 later · tech debt −0.03', effects: { backlog: 4, budget: 1200, techDebt: -0.03 }, result: 'Down to 6 subscriptions. Marketing is furious about the vibes.' },
      { id: 'ignore', label: 'Not your problem (yet)', hint: 'Tech debt +0.05', isDefault: true, effects: { techDebt: 0.05 }, result: 'By next quarter it is 19 subscriptions.' },
      { id: 'approve', label: 'Approve it all retroactively', hint: 'CSAT +3 · tech debt +0.08 · integrity −1', effects: { csat: 3, techDebt: 0.08, integrity: -1 }, result: 'Marketing loves you. Future-you does not.' },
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
      { id: 'training', label: 'Run phishing awareness training', hint: '−$800 · CSAT −1 · flags future phishing', effects: { budget: -800, csat: -1, flag: 'phish_training' }, result: 'Everyone sits through 40 minutes of slides. Two people still click the test link.' },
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

export const CARD = Object.fromEntries(CARDS.map((c) => [c.id, c])) as Record<string, Card>;
