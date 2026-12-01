export type Owner = 'Nelson' | 'Ella';
export type Kind = 'leader' | 'first' | 'old';
export type SvcType = 'MGS' | 'LC';

export interface Person {
  id: string;
  name: string;
  owner: Owner | null;
  kind: Kind;
  role?: string;
  helper?: boolean;
  /** The helper looking after them. '' means "nobody" chosen on purpose (Ella's people otherwise default to Ella). */
  helperId?: string | null;
  left?: string | null;
  /** Not with the cell week to week, but comes now and then (date marked). */
  occasional?: string | null;
  /** Moved to another cell in the bacenta, which accounts for them now. `cell` is null until it's picked. */
  moved?: { cell: string | null; date: string } | null;
}

export interface Service {
  id: string;
  type: SvcType;
  date: string;
  /** MGS only: the figures for the Mega Gathering Service report that the app can't count. */
  mgs?: MgsExtra;
  /** LC Live only: what the cell report needs that attendance can't count. */
  lc?: LcExtra;
}

export interface LcExtra {
  mc?: string;
  venue?: string;
  start?: string;
  end?: string;
  pastors?: number;
  offering?: string;
  midweek?: string;
  bus?: string;
  preacher?: string;
  title?: string;
  communion?: boolean;
  altar?: number;
  evangelism?: number;
  events?: string;
}

export interface MgsExtra {
  mc?: string;
  pastors?: number;
  teens?: number;
  bused?: number;
  buses?: number;
  cost?: string;
}

export interface Meeting {
  id: string;
  date: string;
  present: string[];
}

export type WeeklyTask = 'pray' | 'audio' | 'prayWith' | 'reach';
export type Task = WeeklyTask | 'plan';

export interface Care {
  pray?: Record<string, string[]>;
  audio?: Record<string, string[]>;
  prayWith?: Record<string, string[]>;
  /** Follow up: who you called or messaged, by week. */
  reach?: Record<string, string[]>;
  plan?: string[];
}

export interface Data {
  people: Person[];
  services: Service[];
  /** serviceId → ids of the people present */
  att: Record<string, string[]>;
  care?: Care;
  meetings?: Meeting[];
  /** The other cells in the bacenta, for moving people. */
  cells?: string[];
  /** How many one-time updates (core/updates.ts) this data has had. */
  v?: number;
}

/** A service that may not be recorded yet (the next one). */
export interface Slot extends Service {
  isNew?: boolean;
}

export type StatusKey = 'leader' | 'old' | 'none' | 'new' | 'regular' | 'onoff' | 'followup' | 'left' | 'occasional' | 'moved';

export interface PersonView extends Person {
  visits: Service[];
  firstVisit: string | null;
  firstSvc: Service | null;
  lastSeen: string | null;
  since: number | null;
  key: StatusKey;
  label: string;
  /** Services held / attended inside the first 8 weeks (first-timers with a visit only). */
  held?: number;
  attended?: number;
  week?: number;
  helper: boolean;
  flagged: boolean;
  /** Who looks after them: their chosen helper, else Ella for Ella's people, else nobody. */
  lookedAfterBy: string | null;
}
