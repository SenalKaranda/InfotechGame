import type { TicketCategory } from './chat';
import type { SecurityControl } from './projects';

/**
 * Department requests (D39): the business asks IT for things. Delivering them is how
 * IT makes the company grow faster (each one adds to "enablement", a growth multiplier),
 * and every delivery adds apps, so growth breeds complexity (D35). Ignored requests don't
 * go away: the department buys its own tool (shadow IT), with none of the growth.
 *
 * Real-world anchors: most IT budgets go on "run" (keeping the lights on), not "change"
 * (McKinsey 2026 archetypes: 63–87% run); Gartner projects 75% of employees will acquire
 * or build technology outside IT's visibility by 2027 (41% in 2022).
 */
export interface RequestTemplate {
  id: string;
  dept: string;
  /** Who asks, in chat. */
  from: string;
  name: string;
  /** Their message when the request arrives. */
  ask: string;
  desc: string;
  realWorld: string;
  /**
   * IT's share at 30 employees (implementation, integration, the odd consultant), scaled up
   * with headcount when the request arrives. The department pays its own licences: what a
   * request really costs IT is the project slot, the staff time and the apps it leaves behind.
   */
  cost: number;
  /** Staff-days, like a project. */
  effort: number;
  /** Apps the company runs afterwards. */
  apps: number;
  /** Added to the growth multiplier on delivery (0.1 = growth +10%). */
  boost: number;
  /** Apps the department adds by itself if IT says no or lets it lapse. */
  shadowApps: number;
  minHeadcount: number;
  /** Enterprise deals: the customer's security questionnaire asks for these controls. */
  needs?: SecurityControl[];
  /** Days before it lapses, if not the default. Enterprise sales cycles run for months. */
  lapseDays?: number;
  /** Thank-you line on delivery. */
  thanks: string;
  /** Lasting multipliers on ticket inflow once delivered. */
  tickets?: Partial<Record<TicketCategory, number>>;
}

export const REQUESTS: RequestTemplate[] = [
  {
    id: 'crm', dept: 'Sales', from: 'Dana (Sales)', name: 'A real CRM',
    ask: 'our "CRM" is a spreadsheet called deals_FINAL(3).xlsx and two people edit it at once. can IT set us up with an actual CRM?',
    desc: 'Sales stops losing leads in a spreadsheet.',
    realWorld: 'Moving a sales team from spreadsheets to a CRM (Salesforce, HubSpot): accounts, data migration, email integration.',
    cost: 800, effort: 8, apps: 1, boost: 0.14, shadowApps: 2, minHeadcount: 16,
    thanks: 'the CRM is live and nobody has overwritten anybody in 3 days. IT, you are heroes',
  },
  {
    id: 'ci', dept: 'Engineering', from: 'Ravi (Engineering)', name: 'Build servers for Engineering',
    ask: 'our builds run on Ravi\'s laptop. Ravi is going on holiday. we need build servers / CI before Friday',
    desc: 'Engineering ships without waiting on one laptop.',
    realWorld: 'Continuous integration: shared build runners, secrets management and access for the whole engineering team.',
    cost: 1200, effort: 10, apps: 1, boost: 0.14, shadowApps: 1, minHeadcount: 19,
    thanks: 'builds take 6 minutes instead of "whenever Ravi\'s back". we shipped twice today',
  },
  {
    id: 'site', dept: 'Marketing', from: 'Zoe (Marketing)', name: 'Website & marketing tools',
    ask: 'we\'d like a CMS, analytics and an email tool so we can stop asking engineering to change one word on the homepage',
    desc: 'Marketing runs campaigns without engineering.',
    realWorld: 'A marketing stack: CMS, web analytics, email automation, wired into the CRM. Typically the fastest-growing slice of a company\'s SaaS.',
    cost: 600, effort: 6, apps: 1, boost: 0.1, shadowApps: 2, minHeadcount: 22,
    thanks: 'we changed the homepage headline ourselves. it took four minutes. I cried a little',
  },
  {
    id: 'globex', dept: 'Sales', from: 'Dana (Sales)', name: 'Enterprise pilot: Globex',
    ask: 'GLOBEX wants a pilot!! there\'s a 240-question security questionnaire. it asks about MFA and tested backups. we have those, right?',
    desc: 'The first big customer. Their questionnaire needs MFA and tested backups.',
    realWorld: 'Enterprise buyers send security questionnaires (often hundreds of questions) and want controls like MFA and tested backups before they sign.',
    cost: 500, effort: 6, apps: 0, boost: 0.22, shadowApps: 0, minHeadcount: 30, needs: ['mfa', 'backups'], lapseDays: 80,
    thanks: 'GLOBEX SIGNED. the questionnaire came back with zero follow-ups. legal is framing it',
  },
  {
    id: 'hris', dept: 'HR', from: 'Pat (HR)', name: 'An HR system',
    ask: 'onboarding is me forwarding a 2019 email to every new starter. could IT set up a proper HR system?',
    desc: 'New starters arrive with accounts ready. Onboarding tickets −20%.',
    realWorld: 'An HRIS (BambooHR, Personio) as the source of truth for joiners and leavers, so accounts follow HR records.',
    cost: 1000, effort: 8, apps: 1, boost: 0.08, shadowApps: 1, minHeadcount: 25, tickets: { onboarding: 0.8 },
    thanks: 'new starters get a laptop AND a login on day one now. one of them asked if this was a real company',
  },
  {
    id: 'support', dept: 'Customer Success', from: 'Mo (Customer Success)', name: 'A support desk for customers',
    ask: 'customers email the founders directly when the kibble app breaks. we need a support desk and a chat widget',
    desc: 'Customers get answers; founders get their inboxes back.',
    realWorld: 'A customer-facing help desk (Zendesk, Intercom) with SSO for agents and an integration into the CRM.',
    cost: 800, effort: 8, apps: 1, boost: 0.12, shadowApps: 2, minHeadcount: 28,
    thanks: 'first-response time is 2 hours instead of "when the CEO checks their email". churn is down',
  },
  {
    id: 'erp', dept: 'Finance', from: 'Lee (Finance)', name: 'Accounting that closes in a week',
    ask: 'closing the books takes us 26 days a month. the board wants it in 5. we need a proper finance system',
    desc: 'Finance closes the month in days, not weeks.',
    realWorld: 'Moving from a starter accounting tool to an ERP-lite (NetSuite and friends): integrations with billing, payroll and banks.',
    cost: 1500, effort: 12, apps: 1, boost: 0.1, shadowApps: 1, minHeadcount: 37,
    thanks: 'we closed the month in 6 days. the board said "fine", which from them is a parade',
  },
  {
    id: 'design', dept: 'Design', from: 'Ines (Design)', name: 'Design licences and a render box',
    ask: 'half of design is on expired trial licences and the 3D kibble renders take all night. help',
    desc: 'Design stops working around trial watermarks.',
    realWorld: 'Licence management: named seats, renewals, and a shared workstation for heavy rendering.',
    cost: 1000, effort: 6, apps: 1, boost: 0.07, shadowApps: 2, minHeadcount: 40,
    thanks: 'the renders finish before lunch now. the kibble has never looked so photorealistic',
  },
  {
    id: 'staging', dept: 'Engineering', from: 'Ravi (Engineering)', name: 'A staging environment',
    ask: 'we test in production. production knows. can we have a staging environment please',
    desc: 'Engineering tests somewhere that isn\'t the live app.',
    realWorld: 'A pre-production environment that mirrors production, with its own accounts, data masking and access controls.',
    cost: 1500, effort: 10, apps: 1, boost: 0.12, shadowApps: 1, minHeadcount: 44,
    thanks: 'we broke staging four times this week instead of production. everyone is calmer',
  },
  {
    id: 'ai', dept: 'Exec', from: 'CEO', name: 'An AI strategy (by Friday)',
    ask: 'the investors asked about our AI strategy. we need one by Friday. something with agents? can IT do that',
    desc: 'Mostly a slide. A little growth, a lot of new tools.',
    realWorld: 'The AI pilot: licences, data access and a policy on what may be pasted into a chatbot. Value varies; the app count doesn\'t.',
    cost: 1200, effort: 8, apps: 2, boost: 0.06, shadowApps: 2, minHeadcount: 48,
    thanks: 'the investors loved the AI slide. I loved the AI slide. what does it do? doesn\'t matter',
  },
  {
    id: 'warehouse', dept: 'Ops', from: 'Sol (Ops)', name: 'Inventory system for the kibble',
    ask: 'we have 40 tonnes of AI-optimised kibble and no idea where any of it is. inventory system?',
    desc: 'Ops knows where the product is.',
    realWorld: 'A warehouse/inventory system integrated with orders and finance, plus scanners and Wi-Fi in the warehouse.',
    cost: 1800, effort: 12, apps: 1, boost: 0.12, shadowApps: 1, minHeadcount: 52,
    thanks: 'we found 6 tonnes of kibble we didn\'t know we had. Ops is calling it "the miracle"',
  },
  {
    id: 'cpq', dept: 'Sales', from: 'Dana (Sales)', name: 'Quotes and e-signatures',
    ask: 'quotes take a week because they go through 3 people and a fax machine. CPQ + e-signature?',
    desc: 'Deals close in days instead of weeks.',
    realWorld: 'Configure-price-quote and e-signature tools wired into the CRM and finance system.',
    cost: 2000, effort: 12, apps: 1, boost: 0.12, shadowApps: 1, minHeadcount: 58,
    thanks: 'a deal closed in 40 minutes. the fax machine is now a plant stand',
  },
  {
    id: 'soc2', dept: 'Sales', from: 'Dana (Sales)', name: 'Enterprise deal: the SOC 2 report',
    ask: 'Initech wants to sign but they want a SOC 2 report. the auditor asks about single sign-on and patching',
    desc: 'The biggest deal yet. The audit needs single sign-on and patch management.',
    realWorld: 'A SOC 2 audit checks controls over time: access management (SSO, offboarding), change and patch management, monitoring.',
    cost: 3000, effort: 12, apps: 0, boost: 0.25, shadowApps: 0, minHeadcount: 65, needs: ['sso', 'patching'], lapseDays: 90,
    thanks: 'SOC 2 report: clean. Initech: signed. I put "SOC 2" in my email signature',
  },
  {
    id: 'data', dept: 'Engineering', from: 'Ravi (Engineering)', name: 'Data warehouse & dashboards',
    ask: 'every team has its own numbers and they all disagree. one data warehouse, one set of dashboards?',
    desc: 'Everyone argues about the same numbers.',
    realWorld: 'A cloud data warehouse with ingestion from the CRM, finance and product, plus a BI tool and access controls.',
    cost: 2400, effort: 14, apps: 2, boost: 0.1, shadowApps: 2, minHeadcount: 72,
    thanks: 'the dashboards agree with each other. the meetings are shorter. nobody knows what to do with the time',
  },
  {
    id: 'lisbon', dept: 'Ops', from: 'Sol (Ops)', name: 'The Lisbon office',
    ask: 'we\'re opening an office in Lisbon next month. it needs a network, a VPN and printers. ideally printers that work',
    desc: 'A second office that can actually log in.',
    realWorld: 'A branch office: site network, VPN or SD-WAN back to HQ, device rollout, and the printer.',
    cost: 3000, effort: 16, apps: 1, boost: 0.15, shadowApps: 1, minHeadcount: 85,
    thanks: 'Lisbon is online. the printer works. the printer WORKS. please don\'t tell the HQ printer',
  },
];

export const REQUEST = Object.fromEntries(REQUESTS.map((r) => [r.id, r])) as Record<string, RequestTemplate>;
