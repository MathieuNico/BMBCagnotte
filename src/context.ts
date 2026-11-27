import { createContext, useContext } from 'react';
import type { Question } from './components/ui';
import type { Player, Snapshot } from './lib/types';

export interface AppState {
  snapshot: Snapshot;
  code: string;
  busy: boolean;
  /** Joueur identifié sur ce téléphone (connexion avec le code du club) */
  player: Player | null;
  /** Revient au choix de l'équipe et du prénom */
  changePlayer(): void;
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
