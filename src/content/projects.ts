/** Tier-1 automation projects (GDD §5.8). Effort is in staff-days. */
export interface Project {
  id: string;
  name: string;
  cost: number;
  effort: number;
  automation: number;
  desc: string;
  flavor: string;
  /** Deep-cut tooltip: the real thing this models. */
  realWorld: string;
  requires?: string;
}

export const PROJECTS: Project[] = [
  {
    id: 'kb',
    name: 'Knowledge base & runbooks',
    cost: 1000,
    effort: 10,
    automation: 5,
    desc: 'How-to tickets −30%. Outages 20% shorter. Tech debt −0.05.',
    flavor: 'Write down the thing you explain eleven times a week. Then link it the twelfth time.',
    realWorld: 'Knowledge-centred service: deflecting repeat questions and documenting incident runbooks to cut mean time to repair (MTTR).',
  },
  {
    id: 'sspr',
    name: 'Self-service password reset',
    cost: 4000,
    effort: 16,
    automation: 10,
    desc: 'Password & access tickets −80%.',
    flavor: 'Users can now lock themselves out AND let themselves back in. Progress.',
    realWorld: 'SSPR. Password resets are widely cited at 20–50% of help desk contacts and ~$70 each (vendor-cited Gartner/Forrester figures).',
  },
  {
    id: 'scripts',
    name: 'Scripting toolkit',
    cost: 2000,
    effort: 12,
    automation: 8,
    desc: 'All IT throughput +20%. Tech debt +0.04 (nobody reviews scripts).',
    flavor: 'A folder called "scripts_final_v2_REAL". It works. Nobody knows why.',
    realWorld: 'Automating repetitive admin with PowerShell/Bash. Fast wins, but unreviewed scripts become tech debt.',
  },
  {
    id: 'image',
    name: 'Standard laptop image',
    cost: 3000,
    effort: 12,
    automation: 7,
    desc: 'Onboarding tickets −40%, hardware tickets −25%.',
    flavor: 'Every laptop is now identically configured, including the wallpaper nobody likes.',
    realWorld: 'A golden image / standard build: consistent configuration makes provisioning faster and failures rarer.',
    requires: 'kb',
  },
];

export const PROJECT = Object.fromEntries(PROJECTS.map((p) => [p.id, p])) as Record<string, Project>;
