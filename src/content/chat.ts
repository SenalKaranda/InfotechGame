/**
 * #it-help in "SlackOff": the voice of the user base (GDD §13).
 * Tone (GDD §16): poke at systems and incentives, never at people for being people.
 */
export type TicketCategory = 'password' | 'howto' | 'hardware' | 'network' | 'printer' | 'other' | 'onboarding';

export const TICKET_LINES: Record<TicketCategory, string[]> = {
  password: [
    'hey quick question, it says my password expired? I only changed it 90 days ago',
    'I typed my password wrong five times and now it says locked out. is that a virus',
    'can you reset my password to something easy. like the old one',
    'new password needs a capital, a number and a symbol. does an emoji count',
    'MFA keeps asking if it\'s me. how would it know if it wasn\'t',
    'I set a new password on Friday and the weekend erased it from my brain',
  ],
  howto: [
    'how do I unmute myself. asking for a meeting that started ten minutes ago',
    'the spreadsheet says #REF! everywhere. did IT change something',
    'how do I make the font bigger but only for me',
    'my calendar invite went to "Everyone". how do I un-send',
    'where did my files go. they were on the desktop. the desktop of a different laptop',
    'is there a way to make the laptop not do the update right now. or ever',
  ],
  hardware: [
    'my laptop is making a noise. not a bad noise. a new noise',
    'second monitor is upside down. I didn\'t touch anything (I may have touched something)',
    'unrelated question: how do you get coffee out of a keyboard',
    'my mouse moves on its own. is the office haunted or is that a you thing',
    'battery lasts 40 minutes. it\'s a "laptop" in the loosest possible sense',
  ],
  network: [
    'is the wifi down or is it just me',
    'the internet is slow. it\'s been slow since I started',
    'VPN says connected but nothing works',
    'my video call froze right as I was making my best point',
  ],
  printer: [
    'printer jammed. I tried turning it off and on. it turned off.',
    'why does the printer need a firmware update to print one page',
    'the printer printed a blank page. then 200 more. on purpose, it seems',
  ],
  other: [
    'can I get admin rights. just for today. just for one thing',
    'my nephew says I need a browser toolbar. can you install it',
    'what\'s the Wi-Fi password. no not the guest one. the real one',
    'the CEO asked me to ask you if "the cloud" is something we have',
  ],
  onboarding: [
    'HR here: new starter Monday! they need a laptop, accounts, a badge and "the good chair"',
    'HR again: we hired three people. they start today. surprise!',
    'new hire can\'t log in. we told them their username was "firstname". literally "firstname"',
  ],
};

export const OUTAGE_LINES = [
  'is the internet down or is it just me',
  'anyone else\'s email not working?',
  'I\'ve restarted twice. should I restart a third time',
  'the server under the IT desk is making the sad noise again',
  'is this why nothing is loading. asking for everyone',
];

export const FIX_LINES = [
  'Resolved: turned it off and on again.',
  'Resolved: cable was unplugged. Plugged it back in. Hero.',
  'Resolved: user error (explained gently, twice).',
  'Resolved: cleared the cache. Nobody knows what the cache is, but it is clear now.',
  'Resolved: it fixed itself the moment IT walked over.',
  'Resolved: updated the driver. The driver was from 2014.',
];

export const QUIT_LINES = [
  '{name} has quit. Their farewell email cc\'d the whole company and the printer.',
  '{name} has left "to focus on their mental health". Fair.',
  '{name} quit. Their LinkedIn now says "Open to work (anything but help desk)".',
];

export const HIRE_LINES = [
  '{name} joined IT. Their first question was "where\'s the documentation". Sweet summer child.',
  '{name} joined IT. They brought their own keyboard. Respect.',
  '{name} joined IT and has already been asked to fix the printer.',
];

export const TECH_NAMES = ['Dana K.', 'Marcus O.', 'Priyanka S.', 'Leo F.', 'Ama B.', 'Ravi T.', 'Sofia M.', 'Jon P.', 'Keiko N.', 'Femi A.'];

/** Tutorial-by-CEO messages (GDD §13: onboarding doubles as the first 10 minutes). */
export const CEO = {
  welcome: 'hey! welcome to Pivotly. you\'re good with computers, right? great, you\'re IT now 🎉',
  howToFix: 'people keep pinging me about tickets. you can click the red/amber "!" bubbles to fix stuff yourself',
  hireHint: 'you look busy. maybe get some help? click one of the dashed spots in the IT corner to put a desk there',
  hireNow: 'nice desk. now hire someone to sit at it. IT Department panel, left side',
  projectHint: 'the investors LOVE the word "automation". check the Projects list. some of it even works, apparently',
  qbrSoon: 'heads up: quarterly business review in ~10 days. the board looks at SLA, uptime and user satisfaction',
  serverHot: 'the server under your desk sounds like a jet engine. is that normal. that seems not normal',
  seriesA: 'WE CLOSED SERIES A!!! the board says IT "wasn\'t the reason we failed", which they meant as a compliment',
  securityAct: 'we got written up in TechCrunch!!! also IT got 4 emails from "me" asking for gift cards. that wasn\'t me. we\'re a target now, I guess? check the Security panel',
  requests: 'heads up: the other teams have started asking IT for stuff (Requests, right side). delivering what they need is how we grow faster. if we ignore them they\'ll just buy their own tools, and you know how that goes',
  annex: 'facilities says IT can have the corner by the server closet. three more desks. try not to fill it with cables',
  complexity: 'every team has bought their own apps and now nothing talks to anything. that\'s an IT thing right? the Systems line in the queue panel says your team spends {share} of its time just keeping it all running',
};

/** Finance: the use-it-or-lose-it rule (D36). */
export const FINANCE = {
  warn: 'Quarter closes in {days} days. Anything over {cap} in the IT budget goes back to Finance. Just flagging.',
  swept: 'Swept {amount} of unspent IT budget back to "general operations". If you didn\'t need it, you don\'t need it.',
};

/** Department requests (D39). {name} = the request, {apps} = shadow apps. */
/** Breach fallout (D42): Sales hears about it first. */
export const FALLOUT_LINES = [
  'two prospects just paused their trials. one of them sent us a link to a forum thread about us',
  'renewal call went weird. they asked if we "take security seriously". i said yes. they asked how',
  'a customer wants our incident report before they sign the expansion. do we have an incident report',
  'lost a deal this morning. they didn\'t say why. they didn\'t have to',
];

export const REQUEST_LINES = {
  lapse: [
    'never mind, we bought "{name}" ourselves. it\'s on the company card. you\'ll hear about it when it breaks',
    'we couldn\'t wait, so we went with a free trial for "{name}". it auto-renews at enterprise pricing next month, apparently',
    'sorted "{name}" ourselves with a tool someone found on Reddit. it needs admin rights. is that bad?',
  ],
  decline: [
    'ok, no "{name}" from IT. we\'ll figure something out ourselves 🙂',
    'understood. we\'ll "find a workaround" for "{name}". (we found one. it\'s a browser extension)',
  ],
};

export const CONTRACTOR_NAMES = ['Kai (MSP)', 'Bea (MSP)', 'Otto (MSP)', 'Rin (MSP)', 'Sol (MSP)', 'Vic (MSP)'];

export const CONTRACT_LINES = {
  start: '{name} is on the queue for 30 days, remotely. Bills by the hour. Every hour.',
  end: '{name}\'s contract ended. They left a 40-page handover doc. Nobody will read it.',
};

export const BOARD = {
  allMet: [
    'The board is pleased. Please do exactly that again, but 10% better, for 8% less.',
    'Strong quarter. The board has asked whether IT could "do AI" next quarter. Nobody could say what that meant.',
  ],
  sla: [
    'The board has questions about "tickets". Several board members did not know what a ticket was. They are now concerned about tickets.',
  ],
  uptime: [
    'The board would like 100% uptime. Told this isn\'t how uptime works, the board asked for 101%.',
  ],
  csat: [
    'Employee satisfaction with IT is low. The board suggests that IT be more satisfying.',
  ],
  budget: [
    'Finance has flagged IT spending. The CFO has started saying "cost centre" in a tone.',
  ],
  spin: [
    'Your slide titled "Momentum" was very well received. Nobody read the numbers.',
    'The board loved the word "synergy" on slide 4. It was the only word on slide 4.',
  ],
  security: [
    'The board read about "the incident" in the press before they heard it from you. They would like to reverse that order.',
  ],
  /** D43: the insurer's list. {list} is the controls, {days} the days until the review that checks them. */
  ask: 'Our cyber insurer sent the renewal questionnaire. Page one asks for {list}. The board would like to tick those boxes at the review in {days} days.',
  askMore: 'The insurer renewed, thanks to you. Next year\'s questionnaire is longer: it adds {new}. The board will check {list} at the review in {days} days.',
  askAgain: 'The insurer\'s questionnaire still has blanks next to {missing}. The renewal quote came back with an extra comma in it. Same list at the review in {days} days.',
  controls: 'The insurer\'s questionnaire still has blanks next to {missing}. The premium is now a board agenda item.',
  honestMiss: [
    'You owned the misses. The board respects it, mostly. One member asked if honesty is scalable.',
  ],
};
