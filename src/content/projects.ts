import type { TicketCategory } from './chat';

/** Security controls that projects (and some card choices) put in place (GDD §5.4). */
export type SecurityControl = 'mfa' | 'patching' | 'backups' | 'sso' | 'training';

/** What a finished project changes. Multipliers stack across projects. */
export interface ProjectEffects {
  /** Multipliers on ticket inflow per category. */
  tickets?: Partial<Record<TicketCategory, number>>;
  /** Multiplier on upkeep (keeping the lights on). */
  upkeep?: number;
  /** Multiplier on everyone's ticket throughput. */
  throughput?: number;
  /** Multiplier on outage length. */
  outageLength?: number;
  /** Multiplier on apps added per new employee. */
  appGrowth?: number;
  /** One-off, on completion: multiply the current app count. */
  appsNow?: number;
  /** One-off, on completion: tech debt change. */
  techDebtNow?: number;
  /** One-off, on completion: CSAT change (fades like any event). */
  csatNow?: number;
  /** One-off, on completion: tickets added to the queue (a rollout's help-desk spike). */
  backlogNow?: number;
  control?: SecurityControl;
}

/** Tier-1 projects (GDD §5.8). Effort is in staff-days. */
export interface Project {
  id: string;
  name: string;
  cost: number;
  effort: number;
  automation: number;
  /** Which advisor bucket the project belongs to. */
  kind: 'tickets' | 'upkeep' | 'security';
  desc: string;
  flavor: string;
  /** Deep-cut tooltip: the real thing this models. */
  realWorld: string;
  requires?: string;
  effects: ProjectEffects;
}

export const PROJECTS: Project[] = [
  {
    id: 'kb',
    name: 'Knowledge base & runbooks',
    cost: 1000,
    effort: 10,
    automation: 5,
    kind: 'tickets',
    desc: 'How-to tickets −30%. Outages 20% shorter. Tech debt −0.05.',
    flavor: 'Write down the thing you explain eleven times a week. Then link it the twelfth time.',
    realWorld: 'Knowledge-centred service: deflecting repeat questions and documenting incident runbooks to cut mean time to repair (MTTR).',
    effects: { tickets: { howto: 0.7 }, outageLength: 0.8, techDebtNow: -0.05 },
  },
  {
    id: 'sspr',
    name: 'Self-service password reset',
    cost: 4000,
    effort: 16,
    automation: 10,
    kind: 'tickets',
    desc: 'Password & access tickets −80%.',
    flavor: 'Users can now lock themselves out AND let themselves back in. Progress.',
    realWorld: 'SSPR. Password resets are widely cited at 20–50% of help desk contacts and ~$70 each (vendor-cited Gartner/Forrester figures).',
    effects: { tickets: { password: 0.2 } },
  },
  {
    id: 'scripts',
    name: 'Scripting toolkit',
    cost: 2000,
    effort: 12,
    automation: 8,
    kind: 'upkeep',
    desc: 'All IT throughput +20%. Tech debt +0.04 (nobody reviews scripts).',
    flavor: 'A folder called "scripts_final_v2_REAL". It works. Nobody knows why.',
    realWorld: 'Automating repetitive admin with PowerShell/Bash. Fast wins, but unreviewed scripts become tech debt.',
    effects: { throughput: 1.2, techDebtNow: 0.04 },
  },
  {
    id: 'image',
    name: 'Standard laptop image',
    cost: 3000,
    effort: 12,
    automation: 7,
    kind: 'tickets',
    desc: 'Onboarding tickets −40%, hardware tickets −25%.',
    flavor: 'Every laptop is now identically configured, including the wallpaper nobody likes.',
    realWorld: 'A golden image / standard build: consistent configuration makes provisioning faster and failures rarer.',
    requires: 'kb',
    effects: { tickets: { onboarding: 0.6, hardware: 0.75 } },
  },
  {
    id: 'mfa',
    name: 'MFA for everyone',
    cost: 1500,
    effort: 7,
    automation: 3,
    kind: 'security',
    desc: 'Stops almost all account takeovers. +12 tickets the week it goes live ("why does it keep asking"). CSAT −2 for a while.',
    flavor: 'Everyone now owns an authenticator app and a strong opinion about it.',
    realWorld: 'Multi-factor authentication. Microsoft Research (2023) measured 99.2% fewer account compromises with MFA on.',
    effects: { backlogNow: 12, csatNow: -2, control: 'mfa' },
  },
  {
    id: 'backups',
    name: 'Tested backups (3-2-1)',
    cost: 2000,
    effort: 6,
    automation: 2,
    kind: 'security',
    desc: 'Ransomware becomes a one-day restore instead of a multi-day rebuild or a ransom.',
    flavor: 'Three copies, two media, one offsite. And, crucially, someone actually tried restoring one.',
    realWorld: 'Backups you have test-restored. About half of ransomware victims recover from backups; about half pay (Sophos, State of Ransomware 2025).',
    effects: { control: 'backups' },
  },
  {
    id: 'patching',
    name: 'Patch management',
    cost: 3500,
    effort: 14,
    automation: 10,
    kind: 'upkeep',
    desc: 'Upkeep −30%. Known-vulnerability exploits mostly stop.',
    flavor: 'Updates now install on Tuesday nights instead of during the CEO\'s investor demo.',
    realWorld: 'Automated patch deployment and reporting. Attackers exploit published vulnerabilities within days; manual patching can\'t keep up.',
    requires: 'scripts',
    effects: { upkeep: 0.7, control: 'patching' },
  },
  {
    id: 'sso',
    name: 'Single sign-on',
    cost: 5000,
    effort: 16,
    automation: 8,
    kind: 'upkeep',
    desc: 'Upkeep −20%, password tickets −30%. Offboarding happens in one place. Vendor breaches hurt less.',
    flavor: 'One login to rule them all. The vendor charges extra for it, because of course they do.',
    realWorld: 'SSO through an identity provider: one account per person, app access granted and revoked centrally. Many SaaS vendors only offer it on pricier plans (the "SSO tax").',
    requires: 'mfa',
    effects: { upkeep: 0.8, tickets: { password: 0.7 }, control: 'sso' },
  },
  {
    id: 'consolidate',
    name: 'SaaS consolidation',
    cost: 2500,
    effort: 10,
    automation: 4,
    kind: 'upkeep',
    desc: 'Retire a quarter of your apps now; new apps arrive 30% slower. CSAT −3 for a while (people loved those apps).',
    flavor: 'Three project trackers become one. Two teams now share a tool and a grudge.',
    realWorld: 'SaaS management: find duplicate and unused subscriptions, cut them, and route new purchases through IT.',
    effects: { appsNow: 0.75, appGrowth: 0.7, csatNow: -3 },
  },
];

export const PROJECT = Object.fromEntries(PROJECTS.map((p) => [p.id, p])) as Record<string, Project>;
