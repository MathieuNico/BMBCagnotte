import { useCallback, useEffect, useRef, useState } from 'react';
import { AppContext, type AppState } from './context';
import { backend } from './lib/backend';
import { AppError } from './lib/errors';
import type { Snapshot } from './lib/types';
import { Home } from './screens/Home';
import { Login } from './screens/Login';
import { TeamScreen } from './screens/Team';

const CODE_KEY = 'bmb-code';
const CACHE_KEY = 'bmb-cache';

function readCache(): Snapshot | null {
  try {
    return JSON.parse(localStorage.getItem(CACHE_KEY) ?? 'null');
  } catch {
    return null;
  }
}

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
  const [notice, setNotice] = useState('');
  const [loginError, setLoginError] = useState('');
  const codeRef = useRef(code);
  const busyRef = useRef(false);
  const requestRef = useRef(0);
  const hash = useHash();

  const toast = useCallback((text: string) => setNotice(text), []);
  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(''), 3500);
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
      // Un responsable arrive directement sur son équipe
      location.hash = next.session.teamId ? `#/equipe/${next.session.teamId}` : '';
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
        if (success) toast(success);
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

  return (
    <AppContext.Provider value={state}>
      {backend.demo && (
        <div className="banner">Mode démo : les données restent sur cet appareil</div>
      )}
      {offline && <div className="banner warn">Hors ligne : dernières données connues</div>}
      {team ? (
        <TeamScreen key={team.id} team={team} tab={tab} />
      ) : (
        <Home onLogout={() => logout()} onRefresh={refresh} />
      )}
      {notice && (
        <div className="toast" role="status">
          {notice}
        </div>
      )}
    </AppContext.Provider>
  );
}
