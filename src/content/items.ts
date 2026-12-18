/** Slot types are content: the scene imports them from here, never the reverse. */
export type SlotType = 'it_desk' | 'rack' | 'utility';

/** Items that go into room slots (GDD §7). */
export interface SlotItem {
  id: string;
  slotType: SlotType;
  name: string;
  cost: number;
  /** Running cost per game day (power, licences, beans). */
  opexPerDay: number;
  desc: string;
  flavor: string;
  /** Multiplies the throughput of the tech sitting here. */
  deskEfficiency?: number;
  /** Extra users the infrastructure can carry. */
  infraUsers?: number;
  /** Multiplies burnout recovery for the whole team. */
  burnoutRecovery?: number;
  /** Flat CSAT bonus while installed. */
  csat?: number;
}

export const SLOT_ITEMS: SlotItem[] = [
  {
    id: 'folding_table', slotType: 'it_desk', name: 'Folding table', cost: 250, opexPerDay: 0,
    desc: 'Seats one IT tech. Efficiency 85%.',
    flavor: 'Borrowed from the last all-hands. Wobbles when you type.',
    deskEfficiency: 0.85,
  },
  {
    id: 'standard_desk', slotType: 'it_desk', name: 'Standard desk', cost: 900, opexPerDay: 0,
    desc: 'Seats one IT tech. Efficiency 100%.',
    flavor: 'Beige laminate. The industry standard since 1987.',
    deskEfficiency: 1,
  },
  {
    id: 'dual_monitor_desk', slotType: 'it_desk', name: 'Dual-monitor desk', cost: 2200, opexPerDay: 0,
    desc: 'Seats one IT tech. Efficiency 115%.',
    flavor: 'One screen for the ticket queue, one for pretending not to see the ticket queue.',
    deskEfficiency: 1.15,
  },
  {
    id: 'small_rack', slotType: 'rack', name: 'Half-height rack + 1U server', cost: 3500, opexPerDay: 25,
    desc: 'Infrastructure for +60 users.',
    flavor: 'Racked by you, at 9pm, alone, using a butter knife as a screwdriver.',
    infraUsers: 60,
  },
  {
    id: 'proper_rack', slotType: 'rack', name: 'Full rack, redundant PSUs', cost: 9000, opexPerDay: 60,
    desc: 'Infrastructure for +140 users.',
    flavor: 'Two power supplies. If one dies, the other one quietly judges it.',
    infraUsers: 140,
  },
  {
    id: 'drip_coffee', slotType: 'utility', name: 'Drip coffee maker', cost: 60, opexPerDay: 1,
    desc: 'Standard burnout recovery.',
    flavor: 'Brews something brown. Legally coffee.',
    burnoutRecovery: 1,
  },
  {
    id: 'bean_to_cup', slotType: 'utility', name: 'Bean-to-cup espresso machine', cost: 2400, opexPerDay: 8,
    desc: 'Burnout recovery +60%, CSAT +3.',
    flavor: 'The single highest-ROI purchase IT will ever make. Nobody will put that in a report.',
    burnoutRecovery: 1.6,
    csat: 3,
  },
];

export const ITEM = Object.fromEntries(SLOT_ITEMS.map((i) => [i.id, i])) as Record<string, SlotItem>;
