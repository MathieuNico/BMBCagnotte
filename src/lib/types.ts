// Tous les montants sont en centimes (entiers) pour éviter les erreurs d'arrondi.

export interface Team {
  id: string;
  name: string;
  /** Budget visé pour le week-end d'équipe */
  goalCents: number;
}

export interface Player {
  id: string;
  teamId: string;
  name: string;
  active: boolean;
}

export interface FineType {
  id: string;
  teamId: string;
  label: string;
  amountCents: number;
}

export interface Fine {
  id: string;
  teamId: string;
  playerId: string;
  label: string;
  amountCents: number;
  date: string; // AAAA-MM-JJ
}

export interface Payment {
  id: string;
  teamId: string;
  playerId: string;
  amountCents: number;
  date: string;
}

/** Mouvement de caisse hors joueurs : positif = recette, négatif = dépense */
export interface Movement {
  id: string;
  teamId: string;
  label: string;
  amountCents: number;
  date: string;
}

export interface Data {
  teams: Team[];
  players: Player[];
  fineTypes: FineType[];
  fines: Fine[];
  payments: Payment[];
  movements: Movement[];
}

export interface Rows {
  team: Team;
  player: Player;
  fineType: FineType;
  fine: Fine;
  payment: Payment;
  movement: Movement;
}

export type Entity = keyof Rows;

export interface Session {
  role: 'admin' | 'manager' | 'viewer';
  /** Équipe gérée (rôle manager) */
  teamId: string | null;
}

export interface Codes {
  club: string;
  teams: Record<string, string>;
}

export interface Snapshot {
  session: Session;
  data: Data;
  /** Fourni uniquement à l'administrateur */
  codes: Codes | null;
}

export interface Backend {
  demo: boolean;
  load(code: string): Promise<Snapshot>;
  save<E extends Entity>(code: string, entity: E, rows: Rows[E][]): Promise<void>;
  remove(code: string, entity: Entity, id: string): Promise<void>;
  /** target : 'club' ou identifiant d'équipe */
  resetCode(code: string, target: string): Promise<void>;
}
