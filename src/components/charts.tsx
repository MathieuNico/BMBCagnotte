// Graphiques en HTML/SVG, sans bibliothèque. Couleurs définies dans styles.css (--series-1 à 5).
import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { OTHER_LABEL, type Group } from '../lib/calc';
import { formatDate, formatEuros, formatMonth, parseDate, plural } from '../lib/util';
import { stagger } from './ui';

/** Carte d'un graphique, avec en option la version « tableau » des mêmes chiffres */
export function ChartCard({
  title,
  subtitle,
  table,
  index = 0,
  children,
}: {
  title: string;
  subtitle?: string;
  table?: { head: [string, string]; rows: [string, string][] };
  index?: number;
  children: ReactNode;
}) {
  const [asTable, setAsTable] = useState(false);
  return (
    <section className="card chart rise" style={stagger(index)}>
      <header>
        <div>
          <h3>{title}</h3>
          {subtitle && <p className="muted">{subtitle}</p>}
        </div>
        {table && (
          <button className="chip" aria-pressed={asTable} onClick={() => setAsTable(!asTable)}>
            {asTable ? 'Graphique' : 'Chiffres'}
          </button>
        )}
      </header>
      {asTable && table ? (
        <table>
          <thead>
            <tr>
              <th>{table.head[0]}</th>
              <th>{table.head[1]}</th>
            </tr>
          </thead>
          <tbody>
            {table.rows.map(([a, b]) => (
              <tr key={a}>
                <td>{a}</td>
                <td>{b}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        children
      )}
    </section>
  );
}

/** Graduations rondes (en centimes) couvrant le maximum */
function ticks(max: number): number[] {
  const raw = Math.max(max, 100) / 3;
  const power = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 5, 10].map((m) => m * power).find((s) => s >= raw)!;
  const count = Math.ceil(Math.max(max, 100) / step);
  return Array.from({ length: count + 1 }, (_, i) => i * step);
}

const DAY = 86_400_000;

/** Courbe de la cagnotte cumulée, avec repère au toucher */
export function AreaChart({ points }: { points: { date: string; total: number }[] }) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(300);
  const [active, setActive] = useState<number | null>(null);

  useLayoutEffect(() => {
    const el = box.current!;
    const measure = () => el.clientWidth && setWidth(el.clientWidth);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // La courbe part de zéro la veille de la première amende
  const first = parseDate(points[0].date).getTime() - DAY;
  const data = [{ time: first, total: 0, date: '' }].concat(
    points.map((p) => ({ time: parseDate(p.date).getTime(), total: p.total, date: p.date })),
  );

  const height = 180;
  const left = 40;
  const right = 10;
  const top = 12;
  const bottom = 24;
  const scale = ticks(data[data.length - 1].total);
  const max = scale[scale.length - 1];
  const span = data[data.length - 1].time - first || 1;
  const x = (time: number) => left + ((time - first) / span) * (width - left - right);
  const y = (value: number) => top + (1 - value / max) * (height - top - bottom);
  const line = data.map((p, i) => `${i ? 'L' : 'M'}${x(p.time)},${y(p.total)}`).join('');
  const base = y(0);
  const area = `${line}L${x(data[data.length - 1].time)},${base}L${x(first)},${base}Z`;
  const index = active ?? data.length - 1;
  const point = data[index];

  function move(clientX: number) {
    const px = clientX - box.current!.getBoundingClientRect().left;
    let best = 1;
    for (let i = 2; i < data.length; i++) {
      if (Math.abs(x(data[i].time) - px) < Math.abs(x(data[best].time) - px)) best = i;
    }
    setActive(best);
  }

  return (
    <div ref={box} className="area">
      <svg
        width={width}
        height={height}
        role="img"
        tabIndex={0}
        aria-label={`Cagnotte cumulée : ${formatEuros(data[data.length - 1].total)} au ${formatDate(data[data.length - 1].date)}`}
        onPointerMove={(e) => move(e.clientX)}
        onPointerDown={(e) => move(e.clientX)}
        onPointerLeave={() => setActive(null)}
        onBlur={() => setActive(null)}
        onKeyDown={(e) => {
          const step = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0;
          if (!step) return;
          e.preventDefault();
          setActive(Math.max(1, Math.min(data.length - 1, index + step)));
        }}
      >
        {scale.map((t) => (
          <g key={t}>
            <line
              className={t ? 'grid' : 'axis'}
              x1={left}
              x2={width - right}
              y1={y(t)}
              y2={y(t)}
            />
            <text x={left - 8} y={y(t) + 4} textAnchor="end">
              {t / 100} €
            </text>
          </g>
        ))}
        <text x={x(data[1].time)} y={height - 6} textAnchor="start">
          {formatDate(data[1].date)}
        </text>
        {data.length > 2 && (
          <text x={width - right} y={height - 6} textAnchor="end">
            {formatDate(data[data.length - 1].date)}
          </text>
        )}
        <path className="fill" d={area} />
        <path className="stroke" d={line} pathLength={1} />
        {active !== null && (
          <line className="cross" x1={x(point.time)} x2={x(point.time)} y1={top} y2={base} />
        )}
        <circle className="dot" cx={x(point.time)} cy={y(point.total)} r="5" />
      </svg>
      {active !== null && (
        <div
          className="tooltip"
          style={{ left: Math.max(52, Math.min(width - 52, x(point.time))) }}
          role="status"
        >
          <strong>{formatEuros(point.total)}</strong>
          <span>{formatDate(point.date)}</span>
        </div>
      )}
    </div>
  );
}

/** Colonnes par mois */
export function Columns({ data }: { data: { month: string; total: number; count: number }[] }) {
  const [active, setActive] = useState<number | null>(null);
  const max = Math.max(...data.map((d) => d.total), 1);
  const best = data.findIndex((d) => d.total === max);

  return (
    <div className="columns" onPointerLeave={() => setActive(null)}>
      {data.map((d, i) => {
        // Valeur affichée sur la plus haute, la dernière et celle qu'on touche
        const shown = active === null ? i === best || i === data.length - 1 : i === active;
        return (
          <button
            key={d.month}
            className="column"
            style={stagger(i)}
            aria-label={`${formatMonth(d.month)} : ${formatEuros(d.total)}, ${plural(d.count, 'amende')}`}
            onPointerEnter={() => setActive(i)}
            onFocus={() => setActive(i)}
            onBlur={() => setActive(null)}
            onClick={() => setActive(i)}
          >
            <span className="plot">
              <b className={shown ? '' : 'hidden'}>{formatEuros(d.total)}</b>
              <i style={{ height: `${(d.total / max) * 100}px` }} />
            </span>
            <small>{formatMonth(d.month, true)}</small>
          </button>
        );
      })}
    </div>
  );
}

/** Barres horizontales classées, une ligne par élément */
export function RankBars({
  rows,
}: {
  rows: { id: string; label: string; value: number; detail?: string; muted?: boolean }[];
}) {
  const max = Math.max(...rows.map((r) => r.value), 1);
  return (
    <ol className="ranks">
      {rows.map((r, i) => (
        <li key={r.id} style={stagger(i)} className={r.muted ? 'muted-row' : undefined}>
          <div>
            <span>
              {r.label}
              {r.detail && <small>{r.detail}</small>}
            </span>
            <strong>{formatEuros(r.value)}</strong>
          </div>
          <div className="track">
            <i style={{ width: `${(r.value / max) * 100}%` }} />
          </div>
        </li>
      ))}
    </ol>
  );
}

/** Répartition d'un total : une barre découpée et sa légende chiffrée */
export function ShareBar({ parts }: { parts: Group[] }) {
  const total = parts.reduce((t, p) => t + p.total, 0);
  const slot = (p: Group, i: number) =>
    p.label === OTHER_LABEL ? 'var(--series-other)' : `var(--series-${i + 1})`;
  const percent = (v: number) => `${Math.round((v / total) * 100)} %`;

  return (
    <>
      <div
        className="share"
        role="img"
        aria-label={parts.map((p) => `${p.label} ${percent(p.total)}`).join(', ')}
      >
        {parts.map((p, i) => (
          <i
            key={p.label}
            style={{ flexGrow: p.total, background: slot(p, i) }}
            title={`${p.label} : ${formatEuros(p.total)} (${percent(p.total)})`}
          />
        ))}
      </div>
      <ul className="legend">
        {parts.map((p, i) => (
          <li key={p.label} style={stagger(i)}>
            <i style={{ background: slot(p, i) }} />
            <span>
              {p.label}
              <small>
                {plural(p.count, 'amende')} · {percent(p.total)}
              </small>
            </span>
            <strong>{formatEuros(p.total)}</strong>
          </li>
        ))}
      </ul>
    </>
  );
}
