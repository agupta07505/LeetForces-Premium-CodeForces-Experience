import React from 'react';
import { X } from 'lucide-react';

interface ShortcutsModalProps {
  onClose: () => void;
}

const SHORTCUTS = [
  { keys: 'Ctrl / Cmd + Enter', desc: 'Run all testcases' },
  { keys: "Ctrl / Cmd + '", desc: 'Run all testcases (LeetCode style)' },
  { keys: 'Ctrl / Cmd + Shift + Enter', desc: 'Submit to Codeforces (same page)' },
  { keys: 'Ctrl / Cmd + B', desc: 'Hide / Show problem description' },
  { keys: 'Ctrl / Cmd + `', desc: 'Expand / Collapse testcase console' },
  { keys: 'Ctrl / Cmd + S', desc: 'Save immediately to browser & PC folder' },
  { keys: 'Alt + T', desc: 'Start / Pause problem timer' },
  { keys: 'Ctrl / Cmd + Shift + D', desc: 'Toggle AMOLED Dark / Light theme' },
  { keys: '?', desc: 'Open this shortcuts sheet' },
];

export const ShortcutsModal: React.FC<ShortcutsModalProps> = ({ onClose }) => {
  return (
    <div className="lf-modal-backdrop" onClick={onClose}>
      <div className="lf-modal" style={{ maxWidth: 460 }} onClick={(e) => e.stopPropagation()}>
        <div className="lf-modal-header">
          <span>Keyboard Shortcuts</span>
          <button type="button" className="lf-btn lf-btn-icon" onClick={onClose}>
            <X size={16} />
          </button>
        </div>
        <div className="lf-modal-body" style={{ gap: 10 }}>
          {SHORTCUTS.map((s) => (
            <div
              key={s.keys}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 12,
                padding: '6px 0',
                borderBottom: '1px solid var(--border)',
                fontSize: 12.5,
              }}
            >
              <span style={{ color: 'var(--text-secondary)' }}>{s.desc}</span>
              <kbd className="lf-kbd">{s.keys}</kbd>
            </div>
          ))}
        </div>
        <div className="lf-modal-footer">
          <button type="button" className="lf-btn lf-btn-primary" onClick={onClose}>
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
