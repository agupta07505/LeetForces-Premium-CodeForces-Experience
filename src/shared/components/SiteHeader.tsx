import React, { useState } from 'react';
import { ExternalLink, Moon, Search, Settings, Sun } from 'lucide-react';
import type { AppTheme } from '../types';
import { ProfileMenu } from '../../workspace/components/ProfileMenu';

export type NavSection =
  | 'home'
  | 'problems'
  | 'contests'
  | 'gyms'
  | 'rankings'
  | 'submissions'
  | 'discuss'
  | 'profile'
  | 'none';

interface SiteHeaderProps {
  active: NavSection;
  theme: AppTheme;
  userHandle: string | null;
  isEmbedded: boolean;
  showOriginalCF?: boolean;
  originalUrl?: string;
  onNavigate: (url: string) => void;
  onToggleTheme: () => void;
  onCloseOverlay: () => void;
}

const NAV_ITEMS: Array<{ key: NavSection; label: string; url: string }> = [
  { key: 'home', label: 'Home', url: 'https://codeforces.com/' },
  { key: 'problems', label: 'Problems', url: 'https://codeforces.com/problemset' },
  { key: 'contests', label: 'Contests', url: 'https://codeforces.com/contests' },
  { key: 'gyms', label: 'Gyms', url: 'https://codeforces.com/gyms' },
  { key: 'rankings', label: 'Rankings', url: 'https://codeforces.com/ratings' },
  { key: 'submissions', label: 'Submissions', url: 'https://codeforces.com/problemset/status' },
  { key: 'discuss', label: 'Discuss', url: 'https://codeforces.com/top' },
];

export const SiteHeader: React.FC<SiteHeaderProps> = ({
  active,
  theme,
  userHandle,
  isEmbedded,
  showOriginalCF = true,
  originalUrl,
  onNavigate,
  onToggleTheme,
  onCloseOverlay,
}) => {
  const [jump, setJump] = useState('');

  const handleOpenSettings = (section?: string) => {
    try {
      chrome.runtime.sendMessage(
        section ? { type: 'OPEN_SETTINGS_PAGE', section } : { type: 'OPEN_SETTINGS_PAGE' }
      );
    } catch {
      // ignore outside extension runtime
    }
  };

  const handleJumpSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = jump.trim();
    if (!q) return;
    // Problem code shortcut like "4A" or "1950C"
    const probMatch = q.match(/^(\d+)\s*([a-zA-Z]\d*)$/);
    if (probMatch) {
      onNavigate(`https://codeforces.com/problemset/problem/${probMatch[1]}/${probMatch[2].toUpperCase()}`);
      setJump('');
      return;
    }
    // Contest ID shortcut like "2050"
    if (/^\d{1,5}$/.test(q)) {
      onNavigate(`https://codeforces.com/contest/${q}`);
      setJump('');
      return;
    }
    // Handle shortcut "@tourist" or plain username
    const handle = q.replace(/^@/, '');
    if (/^[a-zA-Z0-9._-]+$/.test(handle)) {
      onNavigate(`https://codeforces.com/profile/${encodeURIComponent(handle)}`);
      setJump('');
    }
  };

  return (
    <header className="lf-site-header">
      <div className="lf-site-header-inner">
        <div className="lf-site-header-left">
          <button
            type="button"
            className="lf-brand-btn"
            onClick={() => onNavigate('https://codeforces.com/problemset')}
            title="LeetForces Home"
          >
            <img src="./icons/icon32.png" alt="LeetForces" className="lf-brand-img" />
            <span>LeetForces</span>
          </button>

          <nav className="lf-site-nav" aria-label="Primary navigation">
            {NAV_ITEMS.map((item) => (
              <a
                key={item.key}
                className={`lf-site-nav-item${active === item.key ? ' active' : ''}`}
                href={item.url}
                onClick={(e) => {
                  e.preventDefault();
                  onNavigate(item.url);
                }}
              >
                {item.label}
              </a>
            ))}
          </nav>
        </div>

        <div className="lf-site-header-right">
          <form className="lf-site-jump" onSubmit={handleJumpSubmit} role="search">
            <Search size={13} className="lf-site-jump-ico" />
            <input
              type="text"
              value={jump}
              onChange={(e) => setJump(e.target.value)}
              placeholder="Jump: 4A, 2050, handle"
              aria-label="Jump to problem, contest, or user handle"
            />
          </form>

          <button
            type="button"
            className="lf-btn lf-btn-icon"
            onClick={() => handleOpenSettings()}
            title="Settings"
            aria-label="Settings"
          >
            <Settings size={15} />
          </button>

          <button
            type="button"
            className="lf-btn lf-btn-icon"
            onClick={onToggleTheme}
            title={`Switch to ${theme === 'amoled' ? 'Light' : 'AMOLED Dark'} mode`}
            aria-label="Toggle theme"
          >
            {theme === 'amoled' ? <Sun size={15} /> : <Moon size={15} />}
          </button>

          {isEmbedded && showOriginalCF && (
            <button
              type="button"
              className="lf-btn lf-btn-sm lf-site-orig-btn"
              onClick={onCloseOverlay}
              title="Switch back to original Codeforces page"
            >
              <ExternalLink size={12} />
              <span className="lf-hide-mobile">Original CF</span>
            </button>
          )}

          <ProfileMenu
            userHandle={userHandle}
            theme={theme}
            isEmbedded={isEmbedded}
            problemUrl={originalUrl}
            onToggleTheme={onToggleTheme}
            onOpenFullSettings={handleOpenSettings}
            onNavigateUrl={onNavigate}
            onCloseOverlay={onCloseOverlay}
          />
        </div>
      </div>
    </header>
  );
};
