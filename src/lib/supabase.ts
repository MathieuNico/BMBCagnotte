import { AppError, errorFromServer } from './errors';
import type { Backend, Snapshot } from './types';
import { normalizeCode } from './util';

/** Base partagée : toutes les lectures/écritures passent par les fonctions SQL de supabase/schema.sql */
export function supabaseBackend(url: string, key: string): Backend {
  const base = url.replace(/\/+$/, '');
  const headers: Record<string, string> = { apikey: key, 'Content-Type': 'application/json' };
  // Les anciennes clés « anon » (JWT) doivent aussi être envoyées en Authorization
  if (!key.startsWith('sb_')) headers.Authorization = `Bearer ${key}`;

  async function rpc<T>(fn: string, args: Record<string, unknown>): Promise<T> {
    let res: Response;
    try {
      res = await fetch(`${base}/rest/v1/rpc/${fn}`, {
        method: 'POST',
        headers,
        body: JSON.stringify(args),
      });
    } catch {
      throw new AppError('HORS_LIGNE');
    }
    const text = await res.text();
    if (!res.ok) throw errorFromServer(text);
    return (text ? JSON.parse(text) : undefined) as T;
  }

  return {
    demo: false,
    load: (code) => rpc<Snapshot>('bmb_snapshot', { p_code: normalizeCode(code) }),
    save: (code, entity, rows) =>
      rpc('bmb_save', { p_code: normalizeCode(code), p_entity: entity, p_rows: rows }),
    remove: (code, entity, id) =>
      rpc('bmb_delete', { p_code: normalizeCode(code), p_entity: entity, p_id: id }),
    resetCode: (code, target) =>
      rpc('bmb_reset_code', { p_code: normalizeCode(code), p_target: target }),
  };
}
