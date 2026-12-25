import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronRight,
  Contrast,
  ExternalLink,
  Flame,
  GitBranch,
  History,
  Keyboard,
  ListChecks,
  LogIn,
  NotebookPen,
  PieChart,
  Settings,
  SlidersHorizontal,
  Trophy,
  User,
} from 'lucide-react';
import { getCfRankColor } from '../../shared/contestApi';
import type { AppTheme } from '../../shared/types';

interface MiniProfileData {
  handle: string;
  firstName?: string;
  lastName?: string;
  rank?: string;
  rating?: number;
  maxRating?: number;
  photoUrl: string | null;
  streak: number;
  updatedAt: number;
}

interface CfUserInfoMini {
  handle: string;
  firstName?: string;
  lastName?: string;
  rank?: string;
  rating?: number;
  maxRating?: number;
  titlePhoto?: string;
  avatar?: string;
}

interface CfStatusMini {
  creationTimeSeconds: number;
}

export interface ProfileMenuProps {
  userHandle: string | null;
  theme: AppTheme;
  isEmbedded: boolean;
  problemUrl?: string;
  onToggleTheme: () => void;
  onOpenNotes?: () => void;
  onOpenSubmissions?: () => void;
  onOpenEditorSettings?: () => void;
  onOpenFullSettings: (section?: string) => void;
  onOpenShortcuts?: () => void;
  onNavigateUrl: (url: string) => void;
  onCloseOverlay: () => void;
}

const MINI_CACHE_PREFIX = 'lf_user_mini_v1:';
const MINI_CACHE_TTL_MS = 20 * 60 * 1000;

function normalizeCfPhoto(raw?: string): string | null {
  if (!raw || raw.includes('no-title')) return null;
  if (raw.startsWith('//')) return `https:${raw}`;
  return raw;
}

function capitalizeRank(rank?: string): string {
  if (!rank) return 'Unrated';
  return rank
    .split(/\s+/)
    .map((w) => (w ? w[0].toUpperCase() + w.slice(1) : w))
    .join(' ');
}

function computeCurrentStreak(submissions: CfStatusMini[]): number {
  const daySet = new Set<string>();
  for (const sub of submissions) {
    const d = new Date(sub.creationTimeSeconds * 1000);
    const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
      d.getDate()
    ).padStart(2, '0')}`;
    daySet.add(iso);
  }
  if (daySet.size === 0) return 0;

  let streak = 0;
  const now = new Date();
  const cursor = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  for (let i = 0; i < 400; i++) {
    const iso = `${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, '0')}-${String(
      cursor.getDate()
    ).padStart(2, '0')}`;
    if (daySet.has(iso)) {
      streak++;
    } else if (i === 0) {
      // Allow today to be empty if yesterday was active (matches ProfileApp)
    } else {
      break;
    }
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

async function fetchMiniProfile(handle: string): Promise<MiniProfileData | null> {
  const key = `${MINI_CACHE_PREFIX}${handle.toLowerCase()}`;
  try {
    const stored = await chrome.storage.local.get(key);
    const cached = stored[key] as MiniProfileData | undefined;
    if (cached && Date.now() - cached.updatedAt < MINI_CACHE_TTL_MS) {
      return cached;
    }
  } catch {
    // ignore storage errors
  }

  const encoded = encodeURIComponent(handle);
  const [infoRes, statusRes] = await Promise.all([
    fetch(`https://codeforces.com/api/user.info?handles=${encoded}`, { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null),
    fetch(`https://codeforces.com/api/user.status?handle=${encoded}&from=1&count=1000`, {
      cache: 'no-store',
    })
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null),
  ]);

  const info: CfUserInfoMini | undefined =
    infoRes?.status === 'OK' && Array.isArray(infoRes.result) ? infoRes.result[0] : undefined;
  const subs: CfStatusMini[] =
    statusRes?.status === 'OK' && Array.isArray(statusRes.result) ? statusRes.result : [];

  if (!info) return null;

  const data: MiniProfileData = {
    handle: info.handle || handle,
    firstName: info.firstName,
    lastName: info.lastName,
    rank: info.rank,
    rating: info.rating,
    maxRating: info.maxRating,
    photoUrl: normalizeCfPhoto(info.titlePhoto || info.avatar),
    streak: computeCurrentStreak(subs),
    updatedAt: Date.now(),
  };

  try {
    await chrome.storage.local.set({ [key]: data });
  } catch {
    // ignore quota errors
  }
  return data;
}

export const ProfileMenu: React.FC<ProfileMenuProps> = ({
  userHandle,
  theme,
  isEmbedded,
  problemUrl,
  onToggleTheme,
  onOpenNotes,
  onOpenSubmissions,
  onOpenEditorSettings,
  onOpenFullSettings,
  onOpenShortcuts,
  onNavigateUrl,
  onCloseOverlay,
}) => {
  const [open, setOpen] = useState(false);
  const [mini, setMini] = useState<MiniProfileData | null>(null);
  const [imgFailed, setImgFailed] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  const cleanHandle = userHandle?.trim() || null;

  useEffect(() => {
    setImgFailed(false);
    if (!cleanHandle) {
      setMini(null);
      return;
    }
    let cancelled = false;
    void fetchMiniProfile(cleanHandle).then((data) => {
      if (!cancelled && data) {
        setMini(data);
        setImgFailed(false);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [cleanHandle]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (ev: MouseEvent) => {
      if (!wrapRef.current?.contains(ev.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const effectiveHandle = mini?.handle || cleanHandle;
  const displayName = useMemo(() => {
    if (mini) {
      const full = [mini.firstName, mini.lastName].filter(Boolean).join(' ').trim();
      if (full) return full;
      return mini.handle;
    }
    return cleanHandle || 'Sign in to Codeforces';
  }, [cleanHandle, mini]);

  const initial = useMemo(() => {
    const base = displayName.trim();
    return base ? base[0].toUpperCase() : '?';
  }, [displayName]);

  const rankColor = mini?.rating != null ? getCfRankColor(mini.rating) : undefined;
  const profileUrl = effectiveHandle
    ? `https://codeforces.com/profile/${encodeURIComponent(effectiveHandle)}`
    : 'https://codeforces.com/enter';

  const photoSrc = !imgFailed && mini?.photoUrl ? mini.photoUrl : null;
  const streakCount = mini?.streak ?? null;

  const closeAnd = (fn: () => void) => {
    setOpen(false);
    fn();
  };

  return (
    <div className="lf-pm-wrap" ref={wrapRef}>
      {effectiveHandle && streakCount !== null && (
        <button
          type="button"
          className={`lf-streak-pill${streakCount > 0 ? ' active' : ''}`}
          onClick={() => onNavigateUrl(profileUrl)}
          title={
            streakCount > 0
              ? `${streakCount}-day submission streak · View profile`
              : 'No active streak · View profile'
          }
          aria-label={`${streakCount} day streak`}
        >
          <Flame size={15} fill={streakCount > 0 ? 'currentColor' : 'none'} />
          <span>{streakCount}</span>
        </button>
      )}

      <button
        type="button"
        className={`lf-avatar-trigger${open ? ' open' : ''}`}
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={effectiveHandle ? `${displayName} menu` : 'Account menu'}
        title={effectiveHandle ? displayName : 'Account & Settings'}
      >
        {photoSrc ? (
          <img
            src={photoSrc}
            alt={displayName}
            className="lf-avatar-img"
            onError={() => setImgFailed(true)}
          />
        ) : effectiveHandle ? (
          <span
            className="lf-avatar-fallback"
            style={rankColor ? { background: rankColor } : undefined}
          >
            {initial}
          </span>
        ) : (
          <span className="lf-avatar-fallback guest">
            <User size={14} />
          </span>
        )}
      </button>

      {open && (
        <div className="lf-pm-popover" role="menu" aria-label="User menu">
          <button
            type="button"
            className="lf-pm-head"
            onClick={() => closeAnd(() => onNavigateUrl(profileUrl))}
            role="menuitem"
          >
            <div className="lf-pm-head-avatar">
              {photoSrc ? (
                <img
                  src={photoSrc}
                  alt={displayName}
                  className="lf-avatar-img"
                  onError={() => setImgFailed(true)}
                />
              ) : effectiveHandle ? (
                <span
                  className="lf-avatar-fallback lg"
                  style={rankColor ? { background: rankColor } : undefined}
                >
                  {initial}
                </span>
              ) : (
                <span className="lf-avatar-fallback lg guest">
                  <User size={22} />
                </span>
              )}
            </div>
            <div className="lf-pm-head-meta">
              <div className="lf-pm-head-name">{displayName}</div>
              {effectiveHandle ? (
                <div className="lf-pm-head-sub" style={rankColor ? { color: rankColor } : undefined}>
                  @{effectiveHandle}
                  {mini?.rating != null
                    ? ` · ${capitalizeRank(mini.rank)} (${mini.rating})`
                    : ' · Codeforces Profile'}
                </div>
              ) : (
                <div className="lf-pm-head-sub muted">
                  Connect Codeforces handle for profile &amp; streak
                </div>
              )}
            </div>
          </button>

          <div className="lf-pm-grid">
            <button
              type="button"
              className="lf-pm-tile"
              onClick={() => closeAnd(() => onNavigateUrl('https://codeforces.com/problemset'))}
              role="menuitem"
            >
              <span className="lf-pm-tile-ico green">
                <ListChecks size={19} />
              </span>
              <span className="lf-pm-tile-lbl">Problems</span>
            </button>

            <button
              type="button"
              className="lf-pm-tile"
              onClick={() => closeAnd(() => onNavigateUrl('https://codeforces.com/contests'))}
              role="menuitem"
            >
              <span className="lf-pm-tile-ico amber">
                <Trophy size={19} />
              </span>
              <span className="lf-pm-tile-lbl">Contests</span>
            </button>

            <button
              type="button"
              className="lf-pm-tile"
              onClick={() =>
                closeAnd(() => {
                  if (onOpenNotes) {
                    onOpenNotes();
                  } else {
                    onNavigateUrl('https://codeforces.com/gyms');
                  }
                })
              }
              role="menuitem"
            >
              <span className="lf-pm-tile-ico blue">
                <NotebookPen size={19} />
              </span>
              <span className="lf-pm-tile-lbl">{onOpenNotes ? 'Notes' : 'Gyms'}</span>
            </button>

            <button
              type="button"
              className="lf-pm-tile"
              onClick={() => closeAnd(() => onNavigateUrl(profileUrl))}
              role="menuitem"
            >
              <span className="lf-pm-tile-ico teal">
                <PieChart size={19} />
              </span>
              <span className="lf-pm-tile-lbl">Progress</span>
            </button>

            <button
              type="button"
              className="lf-pm-tile"
              onClick={() =>
                closeAnd(() => {
                  if (onOpenSubmissions) {
                    onOpenSubmissions();
                  } else {
                    onNavigateUrl(
                      effectiveHandle
                        ? `https://codeforces.com/submissions/${encodeURIComponent(effectiveHandle)}`
                        : 'https://codeforces.com/problemset/status'
                    );
                  }
                })
              }
              role="menuitem"
            >
              <span className="lf-pm-tile-ico orange">
                <History size={19} />
              </span>
              <span className="lf-pm-tile-lbl">Submissions</span>
            </button>
          </div>

          <div className="lf-pm-list">
            {onOpenEditorSettings && (
              <button
                type="button"
                className="lf-pm-row"
                onClick={() => closeAnd(onOpenEditorSettings)}
                role="menuitem"
              >
                <SlidersHorizontal size={16} className="lf-pm-row-ico" />
                <span className="lf-pm-row-lbl">Editor Settings</span>
              </button>
            )}

            <button
              type="button"
              className="lf-pm-row"
              onClick={() => closeAnd(() => onOpenFullSettings())}
              role="menuitem"
            >
              <Settings size={16} className="lf-pm-row-ico" />
              <span className="lf-pm-row-lbl">{onOpenEditorSettings ? 'All Settings' : 'Settings'}</span>
            </button>

            <button
              type="button"
              className="lf-pm-row"
              onClick={() => closeAnd(() => onOpenFullSettings('github'))}
              role="menuitem"
            >
              <GitBranch size={16} className="lf-pm-row-ico" />
              <span className="lf-pm-row-lbl">GitHub Auto-Save</span>
            </button>

            {onOpenShortcuts && (
              <button
                type="button"
                className="lf-pm-row"
                onClick={() => closeAnd(onOpenShortcuts)}
                role="menuitem"
              >
                <Keyboard size={16} className="lf-pm-row-ico" />
                <span className="lf-pm-row-lbl">Shortcuts</span>
              </button>
            )}

            <button
              type="button"
              className="lf-pm-row"
              onClick={onToggleTheme}
              role="menuitem"
            >
              <Contrast size={16} className="lf-pm-row-ico" />
              <span className="lf-pm-row-lbl">Appearance</span>
              <span className="lf-pm-row-meta">{theme === 'light' ? 'Light' : 'AMOLED'}</span>
              <ChevronRight size={14} className="lf-pm-row-chev" />
            </button>

            {isEmbedded ? (
              <button
                type="button"
                className="lf-pm-row"
                onClick={() => closeAnd(onCloseOverlay)}
                role="menuitem"
              >
                <ExternalLink size={16} className="lf-pm-row-ico" />
                <span className="lf-pm-row-lbl">Original Codeforces</span>
              </button>
            ) : (
              <button
                type="button"
                className="lf-pm-row"
                onClick={() =>
                  closeAnd(() =>
                    window.open(
                      problemUrl || 'https://codeforces.com/problemset',
                      '_blank',
                      'noopener,noreferrer'
                    )
                  )
                }
                role="menuitem"
              >
                <ExternalLink size={16} className="lf-pm-row-ico" />
                <span className="lf-pm-row-lbl">Open on Codeforces</span>
              </button>
            )}

            {!effectiveHandle && (
              <button
                type="button"
                className="lf-pm-row"
                onClick={() => closeAnd(() => onNavigateUrl('https://codeforces.com/enter'))}
                role="menuitem"
              >
                <LogIn size={16} className="lf-pm-row-ico" />
                <span className="lf-pm-row-lbl">Sign in to Codeforces</span>
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
