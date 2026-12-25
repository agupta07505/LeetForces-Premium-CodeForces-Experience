import React, { useMemo, useState } from 'react';
import type { CfUserRatingEntry } from '../shared/contestApi';
import { getCfRankColor } from '../shared/contestApi';

/* ── Contest Rating Line Chart ── */
export const RatingLineChart: React.FC<{ entries: CfUserRatingEntry[] }> = ({ entries }) => {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const sorted = useMemo(
    () => [...entries].sort((a, b) => a.ratingUpdateTimeSeconds - b.ratingUpdateTimeSeconds),
    [entries]
  );

  if (sorted.length === 0) {
    return <div className="pf-chart-empty">No rated contests yet</div>;
  }

  const W = 420;
  const H = 92;
  const padX = 10;
  const padY = 12;

  const ratings = sorted.map((e) => e.newRating);
  const minR = Math.min(...ratings) - 80;
  const maxR = Math.max(...ratings) + 80;
  const spanR = Math.max(120, maxR - minR);

  const pts = sorted.map((e, i) => {
    const x =
      sorted.length === 1
        ? W / 2
        : padX + (i / (sorted.length - 1)) * (W - padX * 2);
    const y = padY + (1 - (e.newRating - minR) / spanR) * (H - padY * 2);
    return { x, y, entry: e };
  });

  const pathD = pts
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    .join(' ');
  const last = pts[pts.length - 1];
  const active = hoverIdx != null ? pts[hoverIdx] : last;
  const startYear = new Date(sorted[0].ratingUpdateTimeSeconds * 1000).getFullYear();
  const endYear = new Date(sorted[sorted.length - 1].ratingUpdateTimeSeconds * 1000).getFullYear();

  return (
    <div className="pf-line-chart-wrap">
      <svg viewBox={`0 0 ${W} ${H}`} className="pf-line-svg" role="img" aria-label="Contest rating chart">
        {/* Subtle reference lines */}
        <line
          x1={padX}
          y1={H * 0.35}
          x2={W - padX}
          y2={H * 0.35}
          stroke="var(--border-strong)"
          strokeDasharray="3 4"
        />
        <line
          x1={padX}
          y1={H * 0.72}
          x2={W - padX}
          y2={H * 0.72}
          stroke="var(--border)"
          strokeDasharray="2 4"
        />

        {/* Line path */}
        <path
          d={pathD}
          fill="none"
          stroke="#f59e0b"
          strokeWidth="2"
          strokeLinejoin="round"
          strokeLinecap="round"
        />

        {/* Interactive points */}
        {pts.map((p, i) => {
          const isFocus = i === (hoverIdx ?? pts.length - 1);
          return (
            <g
              key={p.entry.contestId}
              onMouseEnter={() => setHoverIdx(i)}
              onMouseLeave={() => setHoverIdx(null)}
              style={{ cursor: 'pointer' }}
            >
              <circle cx={p.x} cy={p.y} r="9" fill="transparent" />
              <circle
                cx={p.x}
                cy={p.y}
                r={isFocus ? 4 : 2.2}
                fill={isFocus ? '#f59e0b' : 'var(--bg-panel)'}
                stroke="#f59e0b"
                strokeWidth="1.6"
              />
            </g>
          );
        })}
      </svg>

      <div className="pf-line-meta">
        <span>{startYear}</span>
        <span className="pf-line-tooltip">
          {active.entry.contestName.slice(0, 26)} ·{' '}
          <strong style={{ color: getCfRankColor(active.entry.newRating) }}>
            {active.entry.newRating}
          </strong>{' '}
          ({active.entry.newRating - active.entry.oldRating >= 0 ? '+' : ''}
          {active.entry.newRating - active.entry.oldRating})
        </span>
        <span>{endYear}</span>
      </div>
    </div>
  );
};

/* ── Compact Rating Distribution / Recent Deltas Histogram ── */
export const RatingHistogram: React.FC<{ entries: CfUserRatingEntry[]; currentRating: number }> = ({
  entries,
  currentRating,
}) => {
  const buckets = useMemo(() => {
    const start = 800;
    const step = 200;
    const count = 14;
    const arr = Array.from({ length: count }, (_, i) => ({
      lo: start + i * step,
      hi: start + (i + 1) * step,
      val: 0,
      isCurrent: false,
    }));
    if (entries.length > 0) {
      for (const e of entries) {
        const idx = Math.max(0, Math.min(count - 1, Math.floor((e.newRating - start) / step)));
        arr[idx].val++;
      }
    }
    const curIdx = Math.max(0, Math.min(count - 1, Math.floor((currentRating - start) / step)));
    arr[curIdx].isCurrent = true;
    const maxV = Math.max(1, ...arr.map((b) => b.val));
    return { arr, maxV };
  }, [entries, currentRating]);

  return (
    <div className="pf-hist" aria-label="Rating distribution">
      {buckets.arr.map((b) => {
        const pct = b.val > 0 ? Math.max(14, (b.val / buckets.maxV) * 100) : b.isCurrent ? 28 : 8;
        return (
          <div
            key={b.lo}
            className={`pf-hist-bar${b.isCurrent ? ' current' : ''}`}
            style={{ height: `${pct}%` }}
            title={`${b.lo}–${b.hi}: ${b.val} contest(s)`}
          />
        );
      })}
    </div>
  );
};

/* ── Multi-Segment Solved Ring (Easy / Med. / Hard) ── */
export const SolvedRing: React.FC<{
  easySolved: number;
  easyTotal: number;
  medSolved: number;
  medTotal: number;
  hardSolved: number;
  hardTotal: number;
  totalSolved: number;
  totalProblems: number;
  attempting: number;
}> = ({
  easySolved,
  easyTotal,
  medSolved,
  medTotal,
  hardSolved,
  hardTotal,
  totalSolved,
  totalProblems,
  attempting,
}) => {
  const size = 128;
  const stroke = 7;
  const r = (size - stroke * 2) / 2;
  const C = 2 * Math.PI * r;
  const gap = 8;
  const segLen = (C - gap * 3) / 3;

  const easyFrac = easyTotal > 0 ? Math.min(1, easySolved / easyTotal) : 0;
  const medFrac = medTotal > 0 ? Math.min(1, medSolved / medTotal) : 0;
  const hardFrac = hardTotal > 0 ? Math.min(1, hardSolved / hardTotal) : 0;

  const arcs = [
    { color: '#00b8a3', track: 'rgba(0,184,163,0.16)', frac: easyFrac, offset: 0 },
    { color: '#ffa116', track: 'rgba(255,161,22,0.16)', frac: medFrac, offset: -(segLen + gap) },
    { color: '#ff375f', track: 'rgba(255,55,95,0.16)', frac: hardFrac, offset: -(segLen + gap) * 2 },
  ];

  return (
    <div className="pf-ring-wrap">
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <g transform={`rotate(-90 ${size / 2} ${size / 2})`}>
          {arcs.map((a, i) => (
            <React.Fragment key={i}>
              <circle
                cx={size / 2}
                cy={size / 2}
                r={r}
                fill="none"
                stroke={a.track}
                strokeWidth={stroke}
                strokeLinecap="round"
                strokeDasharray={`${segLen} ${C}`}
                strokeDashoffset={a.offset}
              />
              {a.frac > 0 && (
                <circle
                  cx={size / 2}
                  cy={size / 2}
                  r={r}
                  fill="none"
                  stroke={a.color}
                  strokeWidth={stroke}
                  strokeLinecap="round"
                  strokeDasharray={`${Math.max(2, segLen * a.frac)} ${C}`}
                  strokeDashoffset={a.offset}
                />
              )}
            </React.Fragment>
          ))}
        </g>
      </svg>
      <div className="pf-ring-center">
        <div className="pf-ring-num">
          <strong>{totalSolved}</strong>
          <span>/{totalProblems || '—'}</span>
        </div>
        <div className="pf-ring-sub">✓ Solved</div>
        <div className="pf-ring-att">{attempting} Attempting</div>
      </div>
    </div>
  );
};

/* ── Hexagon Achievement Badge ── */
export const BadgeHex: React.FC<{
  label: string;
  sub: string;
  accent: string;
  dark: string;
}> = ({ label, sub, accent, dark }) => (
  <div className="pf-badge-item" title={`${label} — ${sub}`}>
    <svg width="54" height="58" viewBox="0 0 54 58" aria-hidden="true">
      <defs>
        <linearGradient id={`bg-${label.replace(/\W+/g, '')}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor={accent} />
          <stop offset="100%" stopColor={dark} />
        </linearGradient>
      </defs>
      <polygon
        points="27,3 50,16 50,42 27,55 4,42 4,16"
        fill={`url(#bg-${label.replace(/\W+/g, '')})`}
        stroke="rgba(255,255,255,0.45)"
        strokeWidth="2"
      />
      <polygon
        points="27,9 44,19 44,39 27,49 10,39 10,19"
        fill="rgba(0,0,0,0.22)"
      />
      <text
        x="27"
        y="31"
        textAnchor="middle"
        fill="#ffffff"
        fontSize="12"
        fontWeight="700"
        fontFamily="-apple-system, BlinkMacSystemFont, Segoe UI, sans-serif"
      >
        {label}
      </text>
      <text
        x="27"
        y="41"
        textAnchor="middle"
        fill="rgba(255,255,255,0.85)"
        fontSize="7"
        fontWeight="600"
        fontFamily="-apple-system, BlinkMacSystemFont, Segoe UI, sans-serif"
      >
        {sub}
      </text>
    </svg>
  </div>
);

/* ── 53-Week Submission Activity Heatmap ── */
export const SubmissionHeatmap: React.FC<{
  dayCounts: Record<string, number>;
  year: 'current' | number;
}> = ({ dayCounts, year }) => {
  const [tip, setTip] = useState<{ date: string; count: number; x: number; y: number } | null>(null);

  const { weeks, monthMarks } = useMemo(() => {
    const endDate = year === 'current' ? new Date() : new Date(year, 11, 31);
    const startDate =
      year === 'current'
        ? new Date(endDate.getFullYear(), endDate.getMonth(), endDate.getDate() - 364)
        : new Date(year, 0, 1);

    // Align start backwards to Sunday
    const cursor = new Date(startDate);
    cursor.setDate(cursor.getDate() - cursor.getDay());

    const wks: Array<Array<{ key: string; count: number; inRange: boolean; month: number }>> = [];
    const months: Array<{ col: number; label: string }> = [];
    const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    let lastMonth = -1;

    while (cursor <= endDate || cursor.getDay() !== 0) {
      const col: Array<{ key: string; count: number; inRange: boolean; month: number }> = [];
      for (let d = 0; d < 7; d++) {
        const iso = `${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, '0')}-${String(
          cursor.getDate()
        ).padStart(2, '0')}`;
        const inRange = cursor >= startDate && cursor <= endDate;
        if (inRange && d === 0 && cursor.getMonth() !== lastMonth) {
          months.push({ col: wks.length, label: monthNames[cursor.getMonth()] });
          lastMonth = cursor.getMonth();
        }
        col.push({ key: iso, count: inRange ? (dayCounts[iso] ?? 0) : 0, inRange, month: cursor.getMonth() });
        cursor.setDate(cursor.getDate() + 1);
      }
      wks.push(col);
      if (wks.length > 54) break;
    }

    return { weeks: wks, monthMarks: months };
  }, [dayCounts, year]);

  const levelOf = (n: number) => {
    if (n <= 0) return 0;
    if (n === 1) return 1;
    if (n <= 3) return 2;
    if (n <= 6) return 3;
    return 4;
  };

  return (
    <div className="pf-hm-wrap" onMouseLeave={() => setTip(null)}>
      <div className="pf-hm-grid">
        {weeks.map((col, ci) => (
          <div key={ci} className="pf-hm-col">
            {col.map((cell) => (
              <span
                key={cell.key}
                className={`pf-hm-cell l${cell.inRange ? levelOf(cell.count) : 'x'}`}
                onMouseEnter={(e) => {
                  if (!cell.inRange) return;
                  const rect = e.currentTarget.getBoundingClientRect();
                  setTip({ date: cell.key, count: cell.count, x: rect.left, y: rect.top });
                }}
              />
            ))}
          </div>
        ))}
      </div>
      <div className="pf-hm-months">
        {monthMarks.map((m) => (
          <span key={`${m.label}-${m.col}`} style={{ left: `${(m.col / Math.max(1, weeks.length)) * 100}%` }}>
            {m.label}
          </span>
        ))}
      </div>
      {tip && (
        <div
          className="pf-hm-tip"
          style={{ left: Math.min(window.innerWidth - 190, Math.max(12, tip.x - 60)), top: tip.y - 34 }}
        >
          <strong>{tip.count}</strong> submission{tip.count === 1 ? '' : 's'} on {tip.date}
        </div>
      )}
    </div>
  );
};
