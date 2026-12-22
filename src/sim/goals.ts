import { TIER1 } from '../content/company';
import type { Rates } from './rates';
import type { GameState } from './state';

/**
 * The goals checklist (D38): direction for "what do I do next?". Goals latch (flag
 * `g_<id>`), are shown in order (first three open ones), and pay a little board confidence.
 */
export interface Goal {
  id: string;
  text: string;
  hint: string;
  /** CEO chat line on completion (none if another message already covers it). */
  praise: string;
  /** Board confidence on completion. */
  reward: number;
  /** [current, target] for a progress bar. */
  progress?: (s: GameState, r: Rates) => [number, number];
  done: (s: GameState, r: Rates) => boolean;
  available?: (s: GameState) => boolean;
}

const after = (id: string) => (s: GameState) => !!s.flags[`g_${id}`];

export const GOALS: Goal[] = [
  {
    id: 'desk',
    text: 'Put a desk in the IT area',
    hint: 'Click a dashed slot on the teal floor.',
    praise: 'a desk! very official. now put a human at it',
    reward: 1,
    done: (_s, r) => r.deskCount >= 1,
  },
  {
    id: 'hire',
    text: 'Hire your first tech',
    hint: 'Your IT team, left panel. A tech clears ~5 tickets a day.',
    praise: 'welcome aboard to them. maybe don\'t show them the server closet on day one',
    reward: 2,
    done: (s) => s.nextTechId > 1,
  },
  {
    id: 'project',
    text: 'Finish an automation project',
    hint: 'Projects cost staff time while they run, then save it forever.',
    praise: 'the investors asked if we\'re "automation-first". I said yes. are we?',
    reward: 2,
    done: (s) => Object.values(s.projects).some((p) => p.done),
  },
  {
    id: 'request',
    text: 'Deliver a department\'s request',
    hint: 'Requests (right side). Each one makes the company grow faster for good, and adds apps.',
    praise: '',
    reward: 1,
    available: (s) => s.requests.nextUid > 1,
    done: (s) => s.requests.delivered.length >= 1,
  },
  {
    id: 'qbr',
    text: 'Get through your first board review',
    hint: 'Every 90 days. The board checks SLA, uptime, CSAT and budget.',
    praise: 'you survived the board. most people need a nap after',
    reward: 1,
    done: (s) => s.qbr.history.length >= 1,
  },
  {
    id: 'grow30',
    text: 'Grow the company to 30 employees',
    hint: 'Good IT makes people productive, and productive companies hire.',
    praise: '30 people!! we need a second fridge',
    reward: 2,
    progress: (s) => [Math.floor(s.company.headcount), TIER1.securityActHeadcount],
    done: (s) => s.company.headcount >= TIER1.securityActHeadcount,
  },
  {
    id: 'mfa',
    text: 'Turn on MFA for everyone',
    hint: 'A project. Stops nearly all account takeovers.',
    praise: 'the authenticator app keeps asking if it\'s me. it is. great system',
    reward: 2,
    available: (s) => !!s.flags.secAct,
    done: (s) => !!s.projects.mfa?.done,
  },
  {
    id: 'backups',
    text: 'Set up tested backups',
    hint: 'Decides whether ransomware is a bad day or a bad month.',
    praise: 'legal asked if we have backups. I said "tested ones". they looked impressed',
    reward: 2,
    available: (s) => !!s.flags.secAct,
    done: (s) => !!s.projects.backups?.done,
  },
  {
    id: 'globex',
    text: 'Win the Globex pilot',
    hint: 'The first enterprise customer. Their security questionnaire needs MFA and tested backups.',
    praise: '',
    reward: 2,
    available: (s) => s.requests.delivered.includes('globex') || s.requests.open.some((q) => q.id === 'globex'),
    done: (s) => s.requests.delivered.includes('globex'),
  },
  {
    id: 'upkeep',
    text: 'Get upkeep under 25% of your team\'s time',
    hint: 'Patch management, single sign-on and SaaS consolidation cut it. More people dilute it.',
    praise: 'Ops says things "just work" lately. suspicious, but I\'ll take it',
    reward: 2,
    available: (s) => !!s.flags.t_complex,
    progress: (_s, r) => [Math.round(r.upkeepShare * 100), 25],
    done: (_s, r) => r.upkeepShare < 0.25,
  },
  {
    id: 'seriesA',
    text: `Reach Series A: ${TIER1.milestoneHeadcount} employees`,
    hint: 'The goal of this slice.',
    praise: '',
    reward: 0,
    progress: (s) => [Math.floor(s.company.headcount), TIER1.milestoneHeadcount],
    done: (s) => s.company.headcount >= TIER1.milestoneHeadcount,
  },
  {
    id: 'ace',
    text: 'Ace a board review: every target met',
    hint: 'Targets rise each time you hit them, so this gets harder.',
    praise: 'the board used the word "delighted". I\'ve never heard them say that about anything',
    reward: 3,
    available: after('qbr'),
    done: (s) => s.qbr.history.some((q) => Object.values(q.met).every((m) => m !== false)),
  },
  {
    id: 'auto50',
    text: 'Reach 50% automation',
    hint: 'The long game: automate the job until it runs itself.',
    praise: 'half of IT runs itself now?? should I be worried. should YOU be worried',
    reward: 3,
    progress: (s) => [s.automation, 50],
    done: (s) => s.automation >= 50,
  },
];

export function goalAvailable(g: Goal, s: GameState): boolean {
  return g.available ? g.available(s) : true;
}

export function goalDone(g: Goal, s: GameState, r: Rates): boolean {
  return g.done(s, r);
}

/** The next few open goals, in order. */
export function openGoals(s: GameState, n = 3): Goal[] {
  return GOALS.filter((g) => !s.flags[`g_${g.id}`] && goalAvailable(g, s)).slice(0, n);
}
