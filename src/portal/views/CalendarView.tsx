import React, { useEffect, useMemo, useState } from 'react';
import { AlarmClock, Calendar as CalendarIcon, ChevronLeft, ChevronRight, Clock, ExternalLink, Loader2 } from 'lucide-react';
import {
  downloadContestIcs,
  fetchContestsList,
  formatContestDate,
  formatDuration,
  type CfContest,
} from '../../shared/contestApi';

interface CalendarViewProps {
  onNavigate: (url: string) => void;
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function dayKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function getContestTone(name: string): 'div1' | 'div2' | 'div34' | 'edu' | 'other' {
  if (/educational/i.test(name)) return 'edu';
  if (/div\.?\s*[34]/i.test(name)) return 'div34';
  if (/div\.?\s*1\b/i.test(name) && !/div\.?\s*2/i.test(name)) return 'div1';
  if (/div\.?\s*2/i.test(name)) return 'div2';
  return 'other';
}

export const CalendarView: React.FC<CalendarViewProps> = ({ onNavigate }) => {
  const [contests, setContests] = useState<CfContest[]>([]);
  const [loading, setLoading] = useState(true);
  const [cursor, setCursor] = useState(() => {
    const n = new Date();
    return new Date(n.getFullYear(), n.getMonth(), 1);
  });
  const [selectedIso, setSelectedIso] = useState(() => dayKey(new Date()));

  useEffect(() => {
    let cancelled = false;
    fetchContestsList()
      .then((list) => {
        if (!cancelled) {
          setContests(list);
          setLoading(false);
        }
      })
      .catch(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const byDay = useMemo(() => {
    const map = new Map<string, CfContest[]>();
    for (const c of contests) {
      if (!c.startTimeSeconds) continue;
      const k = dayKey(new Date(c.startTimeSeconds * 1000));
      if (!map.has(k)) map.set(k, []);
      map.get(k)!.push(c);
    }
    return map;
  }, [contests]);

  const cells = useMemo(() => {
    const year = cursor.getFullYear();
    const month = cursor.getMonth();
    const first = new Date(year, month, 1);
    const startOffset = first.getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const arr: Array<{ date: Date; inMonth: boolean }> = [];

    for (let i = startOffset - 1; i >= 0; i--) {
      arr.push({ date: new Date(year, month, -i), inMonth: false });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      arr.push({ date: new Date(year, month, d), inMonth: true });
    }
    while (arr.length % 7 !== 0) {
      const nextIdx = arr.length - startOffset - daysInMonth + 1;
      arr.push({ date: new Date(year, month + 1, nextIdx), inMonth: false });
    }
    return arr;
  }, [cursor]);

  const todayIso = dayKey(new Date());
  const selectedContests = (byDay.get(selectedIso) ?? []).sort(
    (a, b) => (a.startTimeSeconds ?? 0) - (b.startTimeSeconds ?? 0)
  );
  const upcomingMonth = useMemo(() => {
    const nowSec = Math.floor(Date.now() / 1000);
    return contests
      .filter((c) => (c.startTimeSeconds ?? 0) >= nowSec - 7200)
      .sort((a, b) => (a.startTimeSeconds ?? 0) - (b.startTimeSeconds ?? 0))
      .slice(0, 6);
  }, [contests]);

  return (
    <main className="pt-container">
      <div className="pt-page-head">
        <div>
          <span className="pt-eyebrow">Schedule</span>
          <h1>Contest Calendar</h1>
          <p className="pt-subtitle">Upcoming and past Codeforces rounds mapped to your local timezone.</p>
        </div>

        <div className="pt-filter-inline">
          <button
            type="button"
            className="lf-btn lf-btn-sm"
            onClick={() => setCursor((c) => new Date(c.getFullYear(), c.getMonth() - 1, 1))}
            aria-label="Previous month"
          >
            <ChevronLeft size={15} />
          </button>
          <span className="pt-cal-month">
            {cursor.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}
          </span>
          <button
            type="button"
            className="lf-btn lf-btn-sm"
            onClick={() => setCursor((c) => new Date(c.getFullYear(), c.getMonth() + 1, 1))}
            aria-label="Next month"
          >
            <ChevronRight size={15} />
          </button>
          <button
            type="button"
            className="lf-btn lf-btn-sm"
            onClick={() => {
              const n = new Date();
              setCursor(new Date(n.getFullYear(), n.getMonth(), 1));
              setSelectedIso(dayKey(n));
            }}
          >
            Today
          </button>
        </div>
      </div>

      <div className="pt-two-col">
        <div className="pt-table-card pt-cal-card">
          {loading ? (
            <div className="pt-loading">
              <Loader2 size={20} className="lf-spin" />
              <span>Loading calendar…</span>
            </div>
          ) : (
            <>
              <div className="pt-cal-weekdays">
                {WEEKDAYS.map((w) => (
                  <div key={w}>{w}</div>
                ))}
              </div>
              <div className="pt-cal-grid">
                {cells.map(({ date, inMonth }) => {
                  const iso = dayKey(date);
                  const items = byDay.get(iso) ?? [];
                  return (
                    <button
                      key={iso}
                      type="button"
                      className={`pt-cal-cell${inMonth ? '' : ' muted'}${iso === todayIso ? ' today' : ''}${
                        iso === selectedIso ? ' selected' : ''
                      }`}
                      onClick={() => setSelectedIso(iso)}
                    >
                      <span className="pt-cal-num">{date.getDate()}</span>
                      <div className="pt-cal-dots">
                        {items.slice(0, 3).map((c) => (
                          <span key={c.id} className={`pt-cal-chip ${getContestTone(c.name)}`} title={c.name}>
                            {c.name.replace(/^Codeforces\s*/i, '').slice(0, 14)}
                          </span>
                        ))}
                        {items.length > 3 && <span className="pt-cal-more">+{items.length - 3}</span>}
                      </div>
                    </button>
                  );
                })}
              </div>
            </>
          )}
        </div>

        <aside className="pt-side-col">
          <div className="pt-card">
            <div className="pt-card-head">
              <CalendarIcon size={14} style={{ color: '#ffa116' }} />
              <span>{selectedIso}</span>
            </div>
            {selectedContests.length === 0 ? (
              <p className="pt-muted-note">No contests scheduled on this date.</p>
            ) : (
              <div className="pt-cal-day-list">
                {selectedContests.map((c) => (
                  <div key={c.id} className="pt-cal-event">
                    <div className={`pt-cal-event-bar ${getContestTone(c.name)}`} />
                    <div className="pt-cal-event-body">
                      <button
                        type="button"
                        className="pt-handle-link"
                        style={{ textAlign: 'left', fontSize: 13.5 }}
                        onClick={() =>
                          onNavigate(
                            c.phase === 'BEFORE'
                              ? `https://codeforces.com/contestRegistration/${c.id}`
                              : `https://codeforces.com/contest/${c.id}`
                          )
                        }
                      >
                        {c.name}
                      </button>
                      <div className="pt-cal-event-meta">
                        <Clock size={11} />
                        <span>{formatContestDate(c.startTimeSeconds)}</span>
                      </div>
                      <div className="pt-cal-event-actions">
                        <span className="pt-tag-chip">{formatDuration(c.durationSeconds)}</span>
                        {c.phase === 'BEFORE' && (
                          <button
                            type="button"
                            className="lf-btn lf-btn-sm"
                            onClick={() => downloadContestIcs(c)}
                            title="Download calendar reminder (.ics)"
                          >
                            <AlarmClock size={12} />
                            <span>Remind</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="pt-card">
            <div className="pt-card-head">Upcoming Rounds</div>
            <div className="pt-recent-list">
              {upcomingMonth.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  className="pt-recent-item"
                  onClick={() =>
                    onNavigate(
                      c.phase === 'BEFORE'
                        ? `https://codeforces.com/contestRegistration/${c.id}`
                        : `https://codeforces.com/contest/${c.id}`
                    )
                  }
                >
                  <span className="pt-recent-title">{c.name}</span>
                  <span className="pt-recent-sub">{formatContestDate(c.startTimeSeconds)}</span>
                </button>
              ))}
            </div>
            <button
              type="button"
              className="pt-link-btn"
              style={{ marginTop: 10, display: 'inline-flex', alignItems: 'center', gap: 4 }}
              onClick={() => onNavigate('https://codeforces.com/contests')}
            >
              <span>All Contests</span>
              <ExternalLink size={11} />
            </button>
          </div>
        </aside>
      </div>
    </main>
  );
};
