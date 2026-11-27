import { useState } from 'react';
import { DEMO_CODES } from '../lib/demo';

export function Login({
  demo,
  busy,
  error,
  onSubmit,
}: {
  demo: boolean;
  busy: boolean;
  error: string;
  onSubmit: (code: string) => void;
}) {
  const [code, setCode] = useState('');

  return (
    <main className="login">
      <img src="./icon-192.png" alt="" width="96" height="96" />
      <h1>BMB Cagnotte</h1>
      <p className="muted">La cagnotte des équipes séniors</p>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (code.trim()) onSubmit(code.trim());
        }}
      >
        <label>
          Ton code d’accès
          <input
            value={code}
            onChange={(e) => setCode(e.target.value)}
            placeholder="XXXXX-XXXXX"
            autoCapitalize="characters"
            autoCorrect="off"
            spellCheck={false}
          />
        </label>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <button className="primary" disabled={busy || !code.trim()}>
          {busy ? 'Connexion…' : 'Entrer'}
        </button>
      </form>
      {demo && (
        <section className="card demo">
          <h2>Essayer la démo</h2>
          <button onClick={() => onSubmit(DEMO_CODES.club)}>Joueur (consultation)</button>
          <button onClick={() => onSubmit(DEMO_CODES.manager)}>
            Trésorier des Séniors Garçons 1
          </button>
          <button onClick={() => onSubmit(DEMO_CODES.admin)}>Administrateur du club</button>
        </section>
      )}
    </main>
  );
}
