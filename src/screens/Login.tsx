import { useState } from 'react';
import { Icon } from '../components/Icon';
import { stagger } from '../components/ui';
import { DEMO_CODES } from '../lib/demo';

const PROFILES = [
  { code: DEMO_CODES.club, title: 'Joueur', help: 'Consulter les cagnottes' },
  { code: DEMO_CODES.manager, title: 'Trésorier', help: 'Gérer les Séniors Garçons 1' },
  { code: DEMO_CODES.admin, title: 'Administrateur', help: 'Gérer tout le club' },
];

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
    <main className="login page">
      <div className="ball">
        <img src="./icon-192.png" alt="" width="92" height="92" />
        <i />
      </div>
      <h1>BMB Cagnotte</h1>
      <p className="muted">Les amendes de l’équipe, en toute transparence.</p>
      <form
        className="card rise"
        style={stagger(1)}
        onSubmit={(e) => {
          e.preventDefault();
          if (code.trim()) onSubmit(code.trim());
        }}
      >
        <label>
          Ton code d’accès
          <input
            className="code-input"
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
        <section className="demo">
          <h2>Ou essaie la démo</h2>
          {PROFILES.map((p, i) => (
            <button
              key={p.code}
              className="item rise"
              style={stagger(i + 2)}
              onClick={() => onSubmit(p.code)}
            >
              <span>
                <strong>{p.title}</strong>
                <small>{p.help}</small>
              </span>
              <Icon name="next" size={18} />
            </button>
          ))}
        </section>
      )}
    </main>
  );
}
