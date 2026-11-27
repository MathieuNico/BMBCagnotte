import { useCallback, useEffect, useRef, useState } from 'react';
import { Icon } from './components/Icon';
import { ConfirmDialog, type Question } from './components/ui';
import { AppContext, type AppState } from './context';
import { backend } from './lib/backend';
import { AppError } from './lib/errors';
import type { Snapshot } from './lib/types';
import { Home } from './screens/Home';
import { Login } from './screens/Login';
import { TeamScreen } from './screens/Team';
import { Welcome } from './screens/Welcome';

const CODE_KEY = 'bmb-code';
const CACHE_KEY = 'bmb-cache';
/** Joueur choisi sur ce téléphone */
const PLAYER_KEY = 'bmb-player';

function readCache(): Snapshot | null {
  try {
    return JSON.parse(localStorage.getItem(CACHE_KEY) ?? 'null');
  } catch {
    return null;
  }
}

/** Un joueur retiré de l'effectif (ou supprimé) doit se choisir à nouveau */
const findPlayer = (snapshot: Snapshot | null, id: string) =>
  snapshot?.data.players.find((p) => p.id === id && p.active) ?? null;

function useHash() {
  const [hash, setHash] = useState(location.hash);
  useEffect(() => {
    const update = () => {
      setHash(location.hash);
      window.scrollTo(0, 0);
    };
    window.addEventListener('hashchange', update);
    return () => window.removeEventListener('hashchange', update);
  }, []);
  return hash;
}

const message = (e: unknown) =>
  e instanceof AppError ? e.message : 'Une erreur inattendue est survenue.';

export function App() {
  const [code, setCode] = useState(() => localStorage.getItem(CODE_KEY) ?? '');
  const [snapshot, setSnapshot] = useState<Snapshot | null>(() => (code ? readCache() : null));
  const [offline, setOffline] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ text: string; ok: boolean; id: number } | null>(null);
  const [pending, setPending] = useState<{ question: Question; answer: (yes: boolean) => void }>();
  const [loginError, setLoginError] = useState('');
  const [playerId, setPlayerId] = useState(() => localStorage.getItem(PLAYER_KEY) ?? '');
  const codeRef = useRef(code);
  const busyRef = useRef(false);
  const requestRef = useRef(0);
  const hash = useHash();
  const landed = useRef(false);
  const isPlayer = snapshot?.session.role === 'viewer';
  const player = isPlayer ? findPlayer(snapshot, playerId) : null;
  const ownTeam = snapshot?.session.teamId ?? player?.teamId;

  // À la réouverture de l'application, on arrive directement sur son équipe
  useEffect(() => {
    if (landed.current || !snapshot) return;
    landed.current = true;
    if (!location.hash && ownTeam) location.replace(`#/equipe/${ownTeam}`);
  }, [snapshot, ownTeam]);

  const rememberPlayer = useCallback((id: string) => {
    if (id) localStorage.setItem(PLAYER_KEY, id);
    else localStorage.removeItem(PLAYER_KEY);
    setPlayerId(id);
  }, []);

  const toast = useCallback(
    (text: string, ok = false) => setNotice({ text, ok, id: Date.now() }),
    [],
  );
  const answer = useCallback(
    (yes: boolean) => {
      pending?.answer(yes);
      setPending(undefined);
    },
    [pending],
  );
  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(null), 3000);
    return () => clearTimeout(t);
  }, [notice]);

  const apply = useCallback((next: Snapshot) => {
    setSnapshot(next);
    setOffline(false);
    localStorage.setItem(CACHE_KEY, JSON.stringify(next));
  }, []);

  const logout = useCallback((error = '') => {
    codeRef.current = '';
    localStorage.removeItem(CODE_KEY);
    localStorage.removeItem(CACHE_KEY);
    setCode('');
    setSnapshot(null);
    setOffline(false);
    setLoginError(error);
    location.hash = '';
  }, []);

  const refresh = useCallback(async () => {
    const current = codeRef.current;
    if (!current) return;
    const request = ++requestRef.current;
    // Une réponse dépassée (déconnexion ou rechargement plus récent) est ignorée
    const stale = () => current !== codeRef.current || request !== requestRef.current;
    try {
      const next = await backend.load(current);
      if (!stale()) apply(next);
    } catch (e) {
      if (stale()) return;
      if (e instanceof AppError && e.code === 'CODE_INVALIDE') logout(e.message);
      else if (e instanceof AppError && e.code === 'HORS_LIGNE') setOffline(true);
      else toast(message(e));
    }
  }, [apply, logout, toast]);

  useEffect(() => {
    refresh();
    const onVisible = () => document.visibilityState === 'visible' && refresh();
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('online', refresh);
    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('online', refresh);
    };
  }, [refresh]);

  async function login(input: string) {
    setBusy(true);
    setLoginError('');
    try {
      const next = await backend.load(input);
      codeRef.current = input;
      localStorage.setItem(CODE_KEY, input);
      setCode(input);
      apply(next);
      // Demande au navigateur de ne pas effacer la connexion pour libérer de la place
      navigator.storage?.persist?.().catch(() => {});
      // Un trésorier, ou un joueur déjà connu, arrive directement sur son équipe
      const mine =
        next.session.role === 'viewer' ? findPlayer(next, playerId)?.teamId : next.session.teamId;
      location.hash = mine ? `#/equipe/${mine}` : '';
    } catch (e) {
      setLoginError(message(e));
    } finally {
      setBusy(false);
    }
  }

  if (!snapshot) {
    return (
      <Login
        demo={backend.demo}
        busy={busy || (!!code && !offline)}
        error={loginError || (code && offline ? new AppError('HORS_LIGNE').message : '')}
        onSubmit={login}
      />
    );
  }

  const state: AppState = {
    snapshot,
    code,
    busy,
    toast,
    player,
    changePlayer: () => {
      rememberPlayer('');
      location.hash = '';
    },
    confirm: (question) => new Promise((resolve) => setPending({ question, answer: resolve })),
    canEdit: (teamId) =>
      snapshot.session.role === 'admin' ||
      (snapshot.session.role === 'manager' && snapshot.session.teamId === teamId),
    async act(action, success) {
      if (busyRef.current) return false; // évite les doubles saisies
      busyRef.current = true;
      setBusy(true);
      try {
        await action();
        await refresh();
        if (success) toast(success, true);
        return true;
      } catch (e) {
        toast(message(e));
        await refresh();
        return false;
      } finally {
        busyRef.current = false;
        setBusy(false);
      }
    },
  };

  const [, route, teamId, tab] = hash.split('/');
  const team = route === 'equipe' ? snapshot.data.teams.find((t) => t.id === teamId) : undefined;

  // Déconnexion volontaire : on oublie aussi le joueur.
  // (Si le code du club change, le joueur reste mémorisé et revient directement.)
  const quit = () => {
    rememberPlayer('');
    logout();
  };

  return (
    <AppContext.Provider value={state}>
      {backend.demo && <div className="banner">Démo · données sur cet appareil</div>}
      {offline && <div className="banner warn">Hors ligne : dernières données connues</div>}
      {isPlayer && !player ? (
        <Welcome
          onRefresh={refresh}
          onQuit={quit}
          onChoose={(chosen) => {
            rememberPlayer(chosen.id);
            location.hash = `#/equipe/${chosen.teamId}`;
            toast(`Salut ${chosen.name} !`, true);
          }}
        />
      ) : team ? (
        <TeamScreen key={team.id} team={team} tab={tab} />
      ) : (
        <Home onLogout={quit} onRefresh={refresh} />
      )}
      {pending && <ConfirmDialog question={pending.question} onAnswer={answer} />}
      {notice && (
        <div key={notice.id} className={notice.ok ? 'toast ok' : 'toast'} role="status">
          <span>
            <Icon name={notice.ok ? 'check' : 'close'} size={16} />
          </span>
          {notice.text}
        </div>
      )}
    </AppContext.Provider>
  );
}
