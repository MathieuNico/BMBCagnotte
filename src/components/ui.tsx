import { useEffect, type ReactNode } from 'react';
import { formatEuros } from '../lib/util';

/** Panneau qui monte depuis le bas de l'écran */
export function Sheet({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    document.body.classList.add('locked');
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.classList.remove('locked');
    };
  }, [onClose]);

  return (
    <div className="overlay" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="sheet" role="dialog" aria-modal="true" aria-label={title}>
        <header>
          <h2>{title}</h2>
          <button type="button" className="icon" onClick={onClose} aria-label="Fermer">
            ✕
          </button>
        </header>
        {children}
      </div>
    </div>
  );
}

export function Stat({ label, cents, tone }: { label: string; cents: number; tone?: string }) {
  return (
    <div className="stat">
      <span>{label}</span>
      <strong className={tone}>{formatEuros(cents)}</strong>
    </div>
  );
}

export function Progress({ cash, expected, goal }: { cash: number; expected: number; goal: number }) {
  const pct = (v: number) => `${Math.max(0, Math.min(100, (v / goal) * 100))}%`;
  return (
    <div
      className="progress"
      role="img"
      aria-label={`${formatEuros(cash)} en caisse sur un objectif de ${formatEuros(goal)}`}
    >
      <i className="expected" style={{ width: pct(expected) }} />
      <i className="cash" style={{ width: pct(cash) }} />
    </div>
  );
}

export function DueBadge({ due }: { due: number }) {
  if (due > 0) return <span className="badge bad">doit {formatEuros(due)}</span>;
  if (due < 0) return <span className="badge info">avance {formatEuros(-due)}</span>;
  return <span className="badge good">à jour</span>;
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="empty">{children}</p>;
}
