import { AppError } from './errors';
import type { Backend, Codes, Data, Entity, Session } from './types';
import { normalizeCode } from './util';

// Mode démo : mêmes règles que le serveur, mais tout reste sur l'appareil.

export const DEMO_CODES = { admin: 'DEMOADMIN', club: 'DEMOCLUB', manager: 'DEMOTRESO' };

interface DemoState {
  data: Data;
  codes: Codes;
}

export interface Store {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

const KEY = 'bmb-demo';

const COLLECTIONS: Record<Entity, keyof Data> = {
  team: 'teams',
  player: 'players',
  fineType: 'fineTypes',
  fine: 'fines',
  payment: 'payments',
  movement: 'movements',
};

export function seed(): DemoState {
  const data: Data = {
    teams: [
      { id: 't1', name: 'Séniors Garçons 1', goalCents: 60000 },
      { id: 't2', name: 'Séniors Filles', goalCents: 45000 },
    ],
    players: [],
    fineTypes: [],
    fines: [],
    payments: [],
    movements: [],
  };
  const rosters: Record<string, string[]> = {
    t1: ['Alex', 'Bastien', 'Karim', 'Lucas', 'Théo'],
    t2: ['Chloé', 'Inès', 'Manon', 'Sarah'],
  };
  const types: [string, number][] = [
    ['Oubli de chaussures', 200],
    ['Retard à l’entraînement', 200],
    ['Oubli de maillot', 500],
    ['Faute technique', 500],
  ];
  for (const [teamId, names] of Object.entries(rosters)) {
    types.forEach(([label, amountCents], i) =>
      data.fineTypes.push({ id: `${teamId}-b${i}`, teamId, label, amountCents }),
    );
    names.forEach((name, i) => {
      const playerId = `${teamId}-p${i}`;
      data.players.push({ id: playerId, teamId, name, active: true });
      for (let n = 0; n <= i % 3; n++) {
        const [label, amountCents] = types[(i + n) % types.length];
        data.fines.push({
          id: `${playerId}-f${n}`,
          teamId,
          playerId,
          label,
          amountCents,
          date: `2026-11-${String(5 + i * 3 + n).padStart(2, '0')}`,
        });
      }
      if (i % 2 === 0) {
        data.payments.push({
          id: `${playerId}-r`,
          teamId,
          playerId,
          amountCents: 200,
          date: '2026-11-20',
        });
      }
    });
  }
  data.movements.push({
    id: 'm1',
    teamId: 't1',
    label: 'Buvette du tournoi',
    amountCents: 8500,
    date: '2026-11-15',
  });
  return { data, codes: { club: DEMO_CODES.club, teams: { t1: DEMO_CODES.manager, t2: 'DEMOFILLE' } } };
}

function sessionFor(state: DemoState, code: string): Session {
  const c = normalizeCode(code);
  if (c === DEMO_CODES.admin) return { role: 'admin', teamId: null };
  if (c === state.codes.club) return { role: 'viewer', teamId: null };
  const team = Object.entries(state.codes.teams).find(([, v]) => v === c);
  if (team) return { role: 'manager', teamId: team[0] };
  throw new AppError('CODE_INVALIDE');
}

function requireEdit(session: Session, teamId: string) {
  if (session.role === 'admin') return;
  if (session.role === 'manager' && session.teamId === teamId) return;
  throw new AppError('INTERDIT');
}

function randomCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  return Array.from(crypto.getRandomValues(new Uint8Array(10)), (b) => alphabet[b % 32]).join('');
}

export function demoBackend(store: Store): Backend {
  const read = (): DemoState => {
    const raw = store.getItem(KEY);
    return raw ? (JSON.parse(raw) as DemoState) : seed();
  };
  const write = (state: DemoState) => store.setItem(KEY, JSON.stringify(state));

  return {
    demo: true,

    async load(code) {
      const state = read();
      const session = sessionFor(state, code);
      return {
        session,
        data: state.data,
        codes: session.role === 'admin' ? state.codes : null,
      };
    },

    async save(code, entity, rows) {
      const state = read();
      const session = sessionFor(state, code);
      const list = state.data[COLLECTIONS[entity]] as { id: string; teamId?: string }[];
      for (const row of rows as { id: string; teamId?: string; playerId?: string }[]) {
        const index = list.findIndex((x) => x.id === row.id);
        if (entity === 'team') {
          if (index < 0) {
            if (session.role !== 'admin') throw new AppError('INTERDIT');
            state.codes.teams[row.id] = randomCode();
          } else requireEdit(session, row.id);
        } else {
          requireEdit(session, row.teamId!);
          if (index >= 0 && list[index].teamId !== row.teamId) throw new AppError('INTERDIT');
          if (
            row.playerId &&
            !state.data.players.some((p) => p.id === row.playerId && p.teamId === row.teamId)
          ) {
            throw new AppError('INVALIDE');
          }
        }
        if (index < 0) list.push(row);
        else list[index] = row;
      }
      write(state);
    },

    async remove(code, entity, id) {
      const state = read();
      const session = sessionFor(state, code);
      const key = COLLECTIONS[entity];
      const row = (state.data[key] as { id: string; teamId?: string }[]).find((x) => x.id === id);
      if (!row) return;
      if (entity === 'team') {
        if (session.role !== 'admin') throw new AppError('INTERDIT');
        for (const k of Object.values(COLLECTIONS)) {
          if (k === 'teams') continue;
          (state.data[k] as unknown[]) = (state.data[k] as { teamId: string }[]).filter(
            (x) => x.teamId !== id,
          );
        }
        delete state.codes.teams[id];
      } else {
        requireEdit(session, row.teamId!);
        if (
          entity === 'player' &&
          [...state.data.fines, ...state.data.payments].some((x) => x.playerId === id)
        ) {
          throw new AppError('JOUEUR_AVEC_HISTORIQUE');
        }
      }
      (state.data[key] as unknown[]) = (state.data[key] as { id: string }[]).filter(
        (x) => x.id !== id,
      );
      write(state);
    },

    async resetCode(code, target) {
      const state = read();
      if (sessionFor(state, code).role !== 'admin') throw new AppError('INTERDIT');
      if (target === 'club') state.codes.club = randomCode();
      else if (target in state.codes.teams) state.codes.teams[target] = randomCode();
      else throw new AppError('INVALIDE');
      write(state);
    },
  };
}
