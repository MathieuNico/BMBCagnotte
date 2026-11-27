import { createContext, useContext } from 'react';
import type { Question } from './components/ui';
import type { Snapshot } from './lib/types';

export interface AppState {
  snapshot: Snapshot;
  code: string;
  busy: boolean;
  canEdit(teamId: string): boolean;
  /** Exécute une écriture puis recharge les données. Renvoie true si tout s'est bien passé. */
  act(action: () => Promise<unknown>, success?: string): Promise<boolean>;
  confirm(question: Question): Promise<boolean>;
  toast(message: string, ok?: boolean): void;
}

export const AppContext = createContext<AppState | null>(null);

export function useApp(): AppState {
  const state = useContext(AppContext);
  if (!state) throw new Error('AppContext manquant');
  return state;
}
