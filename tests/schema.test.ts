// Exécute supabase/schema.sql dans un vrai PostgreSQL embarqué et vérifie les droits.
import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { beforeAll, describe, expect, it } from 'vitest';

const db = new PGlite();
let admin = '';
let club = '';
let boys = '';
let girls = '';

const snapshot = async (code: string) =>
  (await db.query<{ s: any }>('select bmb_snapshot($1) as s', [code])).rows[0].s;
const save = (code: string, entity: string, rows: object[]) =>
  db.query('select bmb_save($1, $2, $3::jsonb)', [code, entity, JSON.stringify(rows)]);
const remove = (code: string, entity: string, id: string) =>
  db.query('select bmb_delete($1, $2, $3)', [code, entity, id]);

const fine = {
  id: 'f1',
  teamId: 'g',
  playerId: 'pg',
  label: 'Chaussures',
  amountCents: 200,
  date: '2026-11-27',
};

beforeAll(async () => {
  // Rôles fournis par Supabase
  await db.exec('create role anon; create role authenticated;');
  await db.exec(readFileSync('supabase/schema.sql', 'utf8'));
  const codes = (await db.query<any>('select * from bmb_club')).rows[0];
  admin = codes.admin_code;
  club = codes.club_code;
  await save(admin, 'team', [{ id: 'g', name: 'Garçons', goalCents: 1000 }]);
  await save(admin, 'team', [{ id: 'f', name: 'Filles', goalCents: 0 }]);
  const s = await snapshot(admin);
  boys = s.codes.teams.g;
  girls = s.codes.teams.f;
  await save(boys, 'player', [{ id: 'pg', teamId: 'g', name: 'Alex', active: true }]);
  await save(girls, 'player', [{ id: 'pf', teamId: 'f', name: 'Inès', active: true }]);
}, 60000);

describe('base partagée', () => {
  it('génère des codes de 10 caractères distincts', () => {
    for (const c of [admin, club, boys, girls]) expect(c).toMatch(/^[A-HJ-NP-Z2-9]{10}$/);
    expect(new Set([admin, club, boys, girls]).size).toBe(4);
  });

  it('renvoie les données au format attendu par l’application', async () => {
    await save(boys, 'fine', [fine]);
    await save(boys, 'payment', [
      { id: 'r1', teamId: 'g', playerId: 'pg', amountCents: 100, date: '2026-11-27' },
    ]);
    await save(boys, 'movement', [
      { id: 'm1', teamId: 'g', label: 'Gîte', amountCents: -500, date: '2026-11-27' },
    ]);
    await save(boys, 'fineType', [{ id: 'b1', teamId: 'g', label: 'Retard', amountCents: 200 }]);
    const s = await snapshot(club);
    expect(s.session).toEqual({ role: 'viewer', teamId: null });
    expect(s.codes).toBeNull();
    expect(s.data.fines).toEqual([fine]);
    expect(s.data.teams[0]).toEqual({ id: 'g', name: 'Garçons', goalCents: 1000 });
    expect(s.data.payments).toHaveLength(1);
    expect(s.data.movements[0].amountCents).toBe(-500);
    expect((await snapshot(boys)).session).toEqual({ role: 'manager', teamId: 'g' });
  });

  it('refuse un code inconnu', async () => {
    await expect(snapshot('AAAAAAAAAA')).rejects.toThrow('CODE_INVALIDE');
  });

  it('refuse les écritures sans droit', async () => {
    await expect(save(club, 'fine', [fine])).rejects.toThrow('INTERDIT');
    await expect(save(girls, 'fine', [fine])).rejects.toThrow('INTERDIT');
    await expect(remove(girls, 'fine', 'f1')).rejects.toThrow('INTERDIT');
    await expect(remove(club, 'fine', 'f1')).rejects.toThrow('INTERDIT');
    await expect(
      save(boys, 'team', [{ id: 'new', name: 'X', goalCents: 0 }]),
    ).rejects.toThrow('INTERDIT');
    await expect(remove(boys, 'team', 'g')).rejects.toThrow('INTERDIT');
    await expect(db.query('select bmb_reset_code($1, $2)', [boys, 'club'])).rejects.toThrow(
      'INTERDIT',
    );
  });

  it('empêche un trésorier de toucher aux lignes d’une autre équipe', async () => {
    // Réutiliser l'identifiant d'une amende des Garçons en se déclarant « Filles »
    await expect(
      save(girls, 'fine', [{ ...fine, teamId: 'f', playerId: 'pf', amountCents: 9999 }]),
    ).rejects.toThrow('INTERDIT');
    // Amende d'une équipe sur un joueur d'une autre
    await expect(save(girls, 'fine', [{ ...fine, id: 'f2', teamId: 'f' }])).rejects.toThrow();
    expect((await snapshot(club)).data.fines).toEqual([fine]);
  });

  it('protège les joueurs avec historique puis supprime l’équipe entière', async () => {
    await expect(remove(boys, 'player', 'pg')).rejects.toThrow('JOUEUR_AVEC_HISTORIQUE');
    await remove(admin, 'team', 'g');
    const s = await snapshot(admin);
    expect(s.data.fines).toEqual([]);
    expect(s.data.players.map((p: any) => p.id)).toEqual(['pf']);
    await expect(snapshot(boys)).rejects.toThrow('CODE_INVALIDE');
  });

  it('permet à l’administrateur de changer un code', async () => {
    await db.query('select bmb_reset_code($1, $2)', [admin, 'club']);
    await expect(snapshot(club)).rejects.toThrow('CODE_INVALIDE');
  });

  it('interdit l’accès direct aux tables et aux fonctions internes', async () => {
    await db.exec('set role anon');
    try {
      await expect(db.query('select * from bmb_club')).rejects.toThrow('permission denied');
      await expect(db.query('select * from bmb_teams')).rejects.toThrow('permission denied');
      await expect(db.query("select bmb_auth('x')")).rejects.toThrow('permission denied');
      expect((await snapshot(admin)).session.role).toBe('admin');
    } finally {
      await db.exec('reset role');
    }
  });
});
