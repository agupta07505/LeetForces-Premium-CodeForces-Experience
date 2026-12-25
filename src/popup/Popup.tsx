import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  ExternalLink,
  FolderOpen,
  Play,
  RefreshCw,
  XCircle,
} from 'lucide-react';
import {
  DEFAULT_SETTINGS,
  loadRecentProblems,
  loadSettings,
  saveSettings,
  type RecentProblemEntry,
} from '../shared/storage';
import type { CompanionHealth, UserSettings } from '../shared/types';
import { checkCompanionHealth } from '../shared/runner';
import { getDifficultyInfo } from '../shared/difficulty';

export const Popup: React.FC = () => {
  const [settings, setSettings] = useState<UserSettings>(DEFAULT_SETTINGS);
  const [recent, setRecent] = useState<RecentProblemEntry[]>([]);
  const [health, setHealth] = useState<CompanionHealth | null>(null);
  const [onCfProblem, setOnCfProblem] = useState(false);

  useEffect(() => {
    loadSettings().then(async (s) => {
      setSettings(s);
      document.documentElement.setAttribute('data-theme', s.theme);
      const h = await checkCompanionHealth(s.companionUrl, s.companionToken);
      setHealth(h);
    });
    loadRecentProblems().then((list) => setRecent(list.slice(0, 6)));
    chrome.tabs.query({ active: true, currentWindow: true }).then((tabs) => {
      const url = tabs[0]?.url ?? '';
      setOnCfProblem(/codeforces\.com\/(problemset\/problem|contest\/\d+\/problem|gym\/\d+\/problem)/i.test(url));
    });
  }, []);

  const toggleAutoOpen = async () => {
    const next = { ...settings, autoOpenOnCF: !settings.autoOpenOnCF };
    setSettings(next);
    await saveSettings(next);
  };

  const toggleTheme = async () => {
    const next = { ...settings, theme: settings.theme === 'amoled' ? ('light' as const) : ('amoled' as const) };
    setSettings(next);
    document.documentElement.setAttribute('data-theme', next.theme);
    await saveSettings(next);
  };

  return (
    <div className="lf-popup">
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <span className="lf-brand">
          <img src="./icons/icon32.png" alt="LeetForces" className="lf-brand-img" />
          <span>LeetForces</span>
        </span>
        <button type="button" className="lf-btn lf-btn-sm" onClick={() => void toggleTheme()}>
          {settings.theme === 'amoled' ? 'AMOLED' : 'Light'}
        </button>
      </div>

      {onCfProblem && (
        <button
          type="button"
          className="lf-btn lf-btn-primary"
          style={{ height: 34 }}
          onClick={() => {
            chrome.runtime.sendMessage({ type: 'REOPEN_OVERLAY_ON_ACTIVE_TAB' });
            window.close();
          }}
        >
          <Play size={13} />
          <span>Open Workspace</span>
        </button>
      )}

      <div className="lf-popup-card">
        <div className="lf-toggle-row">
          <span style={{ fontSize: 12 }}>Auto-open</span>
          <input
            type="checkbox"
            checked={settings.autoOpenOnCF}
            onChange={() => void toggleAutoOpen()}
          />
        </div>

        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 12 }}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
            {health?.ok ? (
              <>
                <CheckCircle2 size={13} style={{ color: 'var(--green)' }} />
                <span>Runner Online</span>
              </>
            ) : (
              <>
                <XCircle size={13} style={{ color: 'var(--text-muted)' }} />
                <span>Runner Offline</span>
              </>
            )}
          </span>
          <button
            type="button"
            className="lf-btn lf-btn-sm"
            onClick={async () => {
              const h = await checkCompanionHealth(settings.companionUrl, settings.companionToken);
              setHealth(h);
            }}
          >
            <RefreshCw size={11} />
          </button>
        </div>

        <div style={{ display: 'flex', gap: 6 }}>
          <button
            type="button"
            className="lf-btn lf-btn-sm"
            style={{ flex: 1 }}
            onClick={() => chrome.runtime.sendMessage({ type: 'OPEN_FOLDER_PICKER' })}
          >
            <FolderOpen size={11} />
            <span>PC Folder</span>
          </button>
          <a
            className="lf-btn lf-btn-sm"
            href="https://codeforces.com/problemset"
            target="_blank"
            rel="noopener noreferrer"
          >
            <ExternalLink size={11} />
            <span>Problems</span>
          </a>
          <a
            className="lf-btn lf-btn-sm"
            href="https://codeforces.com/contests"
            target="_blank"
            rel="noopener noreferrer"
          >
            <span>Contests</span>
          </a>
        </div>
      </div>

      <div className="lf-popup-card">
        <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
          Recent Problems
        </div>
        {recent.length === 0 ? (
          <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
            Open a Codeforces problem to start solving with LeetForces.
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
            {recent.map((r) => {
              const diff = getDifficultyInfo(r.rating);
              return (
                <a
                  key={r.problemKey}
                  className="lf-recent-item"
                  href={r.url}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    <strong>
                      {r.contestId}
                      {r.index}
                    </strong>{' '}
                    {r.title.replace(/^[A-Z0-9]+\.\s*/i, '')}
                  </span>
                  <span
                    className={`lf-badge ${
                      r.lastVerdict === 'AC' ? 'badge-ac' : diff.badgeClass
                    }`}
                    style={{ fontSize: 10, padding: '1px 6px' }}
                  >
                    {r.lastVerdict === 'AC' ? 'AC' : diff.label}
                  </span>
                </a>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
