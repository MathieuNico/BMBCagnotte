import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from 'react';
import { formatEuros } from '../lib/util';
import { Icon, type IconName } from './Icon';

const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Retard d'apparition en cascade pour les listes (voir .rise dans la feuille de style) */
export const stagger = (index: number) => ({ '--i': Math.min(index, 10) }) as CSSProperties;

/** Montant qui « compte » jusqu'à sa nouvelle valeur */
export function CountUp({ cents }: { cents: number }) {
  const [shown, setShown] = useState(0);
  const current = useRef(0);

  useEffect(() => {
    const origin = current.current;
    const set = (v: number) => {
      current.current = v;
      setShown(v);
    };
    if (calm()) {
      set(cents);
      return;
    }
    const start = performance.now();
    const unit = cents % 100 === 0 ? 100 : 1; // pas de centimes qui défilent inutilement
    let frame = requestAnimationFrame(function step(now) {
      const t = Math.min(1, Math.max(0, (now - start) / 800));
      const value = origin + (cents - origin) * (1 - (1 - t) ** 3);
      set(t < 1 ? Math.round(value / unit) * unit : cents);
      if (t < 1) frame = requestAnimationFrame(step);
    });
    // Filet de sécurité si le navigateur met les animations en pause
    const done = setTimeout(() => set(cents), 1000);
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(done);
    };
  }, [cents]);

  return (
    <span aria-label={formatEuros(cents)}>
      <span aria-hidden="true">{formatEuros(shown)}</span>
    </span>
  );
}

const TINTS = 6;

/** Pastille avec les initiales ; la teinte dépend de l'identifiant et reste donc stable */
export function Avatar({ id, name }: { id: string; name: string }) {
  const tint = [...id].reduce((t, c) => (t * 31 + c.charCodeAt(0)) >>> 0, 7) % TINTS;
  const words = name.trim().split(/\s+/);
  const initials =
    words.length > 1 ? words[0][0] + words[words.length - 1][0] : words[0].slice(0, 2);
  return (
    <span className={`avatar tint-${tint}`} aria-hidden="true">
      {initials.toUpperCase()}
    </span>
  );
}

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
  const [closing, setClosing] = useState(false);
  const close = useCallback(() => {
    if (calm()) return onClose();
    setClosing(true);
    setTimeout(onClose, 180);
  }, [onClose]);

  useEffect(() => {
    document.body.classList.add('locked');
    return () => document.body.classList.remove('locked');
  }, []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [close]);

  return (
    <div
      className={closing ? 'overlay closing' : 'overlay'}
      onClick={(e) => e.target === e.currentTarget && close()}
    >
      <div className="sheet" role="dialog" aria-modal="true" aria-label={title}>
        <header>
          <h2>{title}</h2>
          <button type="button" className="icon soft" onClick={close} aria-label="Fermer">
            <Icon name="close" size={18} />
          </button>
        </header>
        {children}
      </div>
    </div>
  );
}

export interface Question {
  title: string;
  text?: string;
  action: string;
}

export function ConfirmDialog({
  question,
  onAnswer,
}: {
  question: Question;
  onAnswer: (yes: boolean) => void;
}) {
  useEffect(() => {
    // En phase de capture : Échap ferme la question, pas le panneau situé dessous
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopImmediatePropagation();
      onAnswer(false);
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onAnswer]);

  return (
    <div
      className="overlay center"
      onClick={(e) => e.target === e.currentTarget && onAnswer(false)}
    >
      <div className="dialog" role="alertdialog" aria-modal="true" aria-label={question.title}>
        <h2>{question.title}</h2>
        {question.text && <p className="muted">{question.text}</p>}
        <div className="actions">
          <button autoFocus onClick={() => onAnswer(false)}>
            Annuler
          </button>
          <button className="primary" onClick={() => onAnswer(true)}>
            {question.action}
          </button>
        </div>
      </div>
    </div>
  );
}

export function Empty({
  icon,
  title,
  children,
}: {
  icon: IconName;
  title: string;
  children?: ReactNode;
}) {
  return (
    <div className="empty rise">
      <span>
        <Icon name={icon} size={30} />
      </span>
      <strong>{title}</strong>
      {children && <p>{children}</p>}
    </div>
  );
}
