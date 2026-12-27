import React, { useEffect, useRef, useState } from 'react';
import { BookOpen, Calendar, ChevronDown, Code2, GraduationCap, HelpCircle, Search, Settings, Users } from 'lucide-react';
import type { AppTheme } from '../types';
import { ProfileMenu } from '../../workspace/components/ProfileMenu';
import { UpdateBanner } from './UpdateBanner';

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

const MORE_ITEMS = [
  { label: 'Catalog', desc: 'Study guides & topics', url: 'https://codeforces.com/catalog', icon: BookOpen },
  { label: 'Edu Courses', desc: 'ITMO Academy lessons', url: 'https://codeforces.com/edu/courses', icon: GraduationCap },
  { label: 'Groups', desc: 'Teams & private sets', url: 'https://codeforces.com/groups', icon: Users },
  { label: 'Calendar', desc: 'Monthly contest schedule', url: 'https://codeforces.com/calendar', icon: Calendar },
  { label: 'API Docs', desc: 'REST API reference', url: 'https://codeforces.com/apiHelp', icon: Code2 },
  { label: 'Help', desc: 'Rules & FAQ', url: 'https://codeforces.com/help', icon: HelpCircle },
];

export const SiteHeader: React.FC<SiteHeaderProps> = ({
  active,
  theme,
  userHandle,
  isEmbedded,
  originalUrl,
  onNavigate,
  onToggleTheme,
  onCloseOverlay,
}) => {
  const [jump, setJump] = useState('');
  const [moreOpen, setMoreOpen] = useState(false);
  const [simpleMode, setSimpleMode] = useState(false);
  const moreRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    try {
      chrome.storage.local.get('lf_settings_v1').then((res) => {
        const s = res.lf_settings_v1 as { simpleMode?: boolean } | undefined;
        setSimpleMode(Boolean(s?.simpleMode));
      });
      const onChanged = (changes: Record<string, chrome.storage.StorageChange>, area: string) => {
        if (area !== 'local' || !changes.lf_settings_v1?.newValue) return;
        const s = changes.lf_settings_v1.newValue as { simpleMode?: boolean };
        setSimpleMode(Boolean(s?.simpleMode));
      };
      chrome.storage.onChanged.addListener(onChanged);
      return () => chrome.storage.onChanged.removeListener(onChanged);
    } catch {
      return undefined;
    }
  }, []);

  useEffect(() => {
    if (!moreOpen) return;
    const onDown = (ev: MouseEvent) => {
      if (!moreRef.current?.contains(ev.target as Node)) setMoreOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [moreOpen]);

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
            onClick={() => onNavigate(simpleMode ? 'https://codeforces.com/problemset' : 'https://codeforces.com/')}
            title={simpleMode ? 'LeetForces Problems' : 'LeetForces Home'}
          >
            <img src="./icons/icon32.png" alt="LeetForces" className="lf-brand-img" />
            <span>LeetForces</span>
          </button>

          <nav className="lf-site-nav" aria-label="Primary navigation">
            {(simpleMode ? NAV_ITEMS.filter((i) => i.key === 'problems') : NAV_ITEMS).map((item) => (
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
            {!simpleMode && (
              <div className="lf-site-more-wrap" ref={moreRef}>
                <button
                  type="button"
                  className={`lf-site-nav-item lf-site-more-btn${moreOpen ? ' open' : ''}`}
                  onClick={() => setMoreOpen((v) => !v)}
                  aria-expanded={moreOpen}
                >
                  <span>More</span>
                  <ChevronDown size={13} />
                </button>
                {moreOpen && (
                  <div className="lf-site-more-menu" role="menu">
                    {MORE_ITEMS.map((m) => {
                      const Icon = m.icon;
                      return (
                        <button
                          key={m.url}
                          type="button"
                          className="lf-site-more-row"
                          role="menuitem"
                          onClick={() => {
                            setMoreOpen(false);
                            onNavigate(m.url);
                          }}
                        >
                          <Icon size={15} className="lf-site-more-ico" />
                          <span className="lf-site-more-txt">
                            <strong>{m.label}</strong>
                            <small>{m.desc}</small>
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </nav>
        </div>

        <div className="lf-site-header-right">
          {!simpleMode && (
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
          )}

          <button
            type="button"
            className="lf-btn lf-btn-icon"
            onClick={() => handleOpenSettings()}
            title="Settings"
            aria-label="Settings"
          >
            <Settings size={15} />
          </button>

          <ProfileMenu
            userHandle={userHandle}
            theme={theme}
            isEmbedded={isEmbedded}
            simpleMode={simpleMode}
            problemUrl={originalUrl}
            onToggleTheme={onToggleTheme}
            onNavigateUrl={onNavigate}
            onCloseOverlay={onCloseOverlay}
          />
        </div>
      </div>
      <UpdateBanner />
    </header>
  );
};
