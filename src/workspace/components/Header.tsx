import React from 'react';
import {
  CloudUpload,
  Loader2,
  Pause,
  Play,
  Settings,
} from 'lucide-react';
import type { SyncStatus, TimerState } from '../../shared/types';

interface HeaderProps {
  hasProblem: boolean;
  showTimer: boolean;
  isRunning: boolean;
  isSubmitting: boolean;
  canSubmitSamePage: boolean;
  timer: TimerState;
  displaySeconds: number;
  syncStatus: SyncStatus;
  onRun: () => void;
  onSubmit: () => void;
  onToggleTimer: () => void;
  onOpenSettings: () => void;
  onGoProblemset: () => void;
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
  timer,
  displaySeconds,
  syncStatus,
  onRun,
  onSubmit,
  onToggleTimer,
  onOpenSettings,
  onGoProblemset,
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
          className="lf-brand-btn"
          onClick={onGoProblemset}
          title="Go to Codeforces Problemset"
        >
          <img
            src="./icons/icon32.png"
            alt="LeetForces"
            className="lf-brand-img"
          />
          <span className="lf-hide-mobile">LeetForces</span>
        </button>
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

        <button
          type="button"
          className="lf-btn lf-btn-icon lf-settings-btn"
          onClick={onOpenSettings}
          title="Settings"
          aria-label="Settings"
        >
          <Settings size={16} />
          {needsDot && <span className={`lf-status-dot ${syncStatus.state}`} />}
        </button>
      </div>
    </header>
  );
};
