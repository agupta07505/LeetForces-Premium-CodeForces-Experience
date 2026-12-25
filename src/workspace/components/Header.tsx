import React from 'react';
import {
  ChevronLeft,
  ChevronRight,
  CloudUpload,
  List,
  Loader2,
  Pause,
  Play,
  Settings,
} from 'lucide-react';
import type { AppTheme, SyncStatus, TimerState } from '../../shared/types';
import { ProfileMenu } from './ProfileMenu';

interface HeaderProps {
  hasProblem: boolean;
  showTimer: boolean;
  isRunning: boolean;
  isSubmitting: boolean;
  canSubmitSamePage: boolean;
  canGoPrev: boolean;
  canGoNext: boolean;
  timer: TimerState;
  displaySeconds: number;
  syncStatus: SyncStatus;
  userHandle: string | null;
  theme: AppTheme;
  isEmbedded: boolean;
  problemUrl?: string;
  onRun: () => void;
  onSubmit: () => void;
  onToggleTimer: () => void;
  onToggleTheme: () => void;
  onOpenSettings: () => void;
  onOpenFullSettings: (section?: string) => void;
  onOpenNotes: () => void;
  onOpenSubmissions: () => void;
  onOpenShortcuts: () => void;
  onGoProblemset: () => void;
  onOpenProblemList: () => void;
  onNavigateUrl: (url: string) => void;
  onCloseOverlay: () => void;
  onGoPrev: () => void;
  onGoNext: () => void;
}

function formatClock(totalSec: number): string {
  const neg = totalSec < 0;
  const abs = Math.abs(Math.floor(totalSec));
  const h = Math.floor(abs / 3600);
  const m = Math.floor((abs % 3600) / 60);
  const s = abs % 60;
  const mm = String(m).padStart(2, '0');
  const ss = String(s).padStart(2, '0');
  return `${neg ? '-' : ''}${h > 0 ? `${h}:` : ''}${mm}:${ss}`;
}

export const Header: React.FC<HeaderProps> = ({
  hasProblem,
  showTimer,
  isRunning,
  isSubmitting,
  canSubmitSamePage,
  canGoPrev,
  canGoNext,
  timer,
  displaySeconds,
  syncStatus,
  userHandle,
  theme,
  isEmbedded,
  problemUrl,
  onRun,
  onSubmit,
  onToggleTimer,
  onToggleTheme,
  onOpenSettings,
  onOpenFullSettings,
  onOpenNotes,
  onOpenSubmissions,
  onOpenShortcuts,
  onGoProblemset,
  onOpenProblemList,
  onNavigateUrl,
  onCloseOverlay,
  onGoPrev,
  onGoNext,
}) => {
  const isOver = timer.mode === 'countdown' && displaySeconds < 0;
  const needsDot =
    syncStatus.state === 'permission-needed' ||
    syncStatus.state === 'error' ||
    syncStatus.state === 'saving';

  return (
    <header className="lf-header">
      <div className="lf-header-left">
        <button
          type="button"
          className="lf-brand-btn lf-brand-icon-only"
          onClick={onGoProblemset}
          title="Go to Problemset"
          aria-label="Go to Problemset"
        >
          <img
            src="./icons/icon32.png"
            alt="LeetForces"
            className="lf-brand-img"
          />
        </button>

        <span className="lf-header-div" aria-hidden="true" />

        <div className="lf-prob-nav">
          <button
            type="button"
            className="lf-prob-list-btn"
            onClick={onOpenProblemList}
            title="Open Problem List"
          >
            <List size={14} />
            <span className="lf-hide-mobile">Problem List</span>
          </button>

          <button
            type="button"
            className="lf-prob-arrow-btn"
            disabled={!canGoPrev}
            onClick={onGoPrev}
            title="Previous problem"
            aria-label="Previous problem"
          >
            <ChevronLeft size={15} />
          </button>

          <button
            type="button"
            className="lf-prob-arrow-btn"
            disabled={!canGoNext}
            onClick={onGoNext}
            title="Next problem"
            aria-label="Next problem"
          >
            <ChevronRight size={15} />
          </button>
        </div>
      </div>

      <div className="lf-header-center">
        <div className="lf-action-bar">
          <button
            type="button"
            className="lf-action-run"
            disabled={isRunning || !hasProblem}
            onClick={onRun}
            title="Run testcases (Ctrl+Enter)"
          >
            {isRunning ? <Loader2 size={13} className="lf-spin" /> : <Play size={13} fill="currentColor" />}
            <span>{isRunning ? 'Running' : 'Run'}</span>
          </button>

          <button
            type="button"
            className="lf-action-submit"
            disabled={isSubmitting || !hasProblem}
            onClick={onSubmit}
            title={
              canSubmitSamePage
                ? 'Submit to Codeforces (Ctrl+Shift+Enter)'
                : 'Copy code and open Codeforces submit page'
            }
          >
            {isSubmitting ? <Loader2 size={13} className="lf-spin" /> : <CloudUpload size={14} />}
            <span>{isSubmitting ? 'Submitting' : 'Submit'}</span>
          </button>
        </div>
      </div>

      <div className="lf-header-right">
        <button
          type="button"
          className="lf-btn lf-btn-icon lf-settings-btn"
          onClick={onOpenSettings}
          title="Editor Settings"
          aria-label="Editor Settings"
        >
          <Settings size={16} />
          {needsDot && <span className={`lf-status-dot ${syncStatus.state}`} />}
        </button>

        {showTimer && (
          <button
            type="button"
            className={`lf-timer-minimal${timer.running ? ' running' : ''}${isOver ? ' over' : ''}`}
            onClick={onToggleTimer}
            title={timer.running ? 'Pause timer (Alt+T)' : 'Start timer (Alt+T)'}
          >
            {timer.running ? <Pause size={12} /> : <Play size={12} />}
            <span>{formatClock(displaySeconds)}</span>
          </button>
        )}

        <ProfileMenu
          userHandle={userHandle}
          theme={theme}
          isEmbedded={isEmbedded}
          problemUrl={problemUrl}
          onToggleTheme={onToggleTheme}
          onOpenNotes={onOpenNotes}
          onOpenSubmissions={onOpenSubmissions}
          onOpenEditorSettings={onOpenSettings}
          onOpenFullSettings={onOpenFullSettings}
          onOpenShortcuts={onOpenShortcuts}
          onNavigateUrl={onNavigateUrl}
          onCloseOverlay={onCloseOverlay}
        />
      </div>
    </header>
  );
};
