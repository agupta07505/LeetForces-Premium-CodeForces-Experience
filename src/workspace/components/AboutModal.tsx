import React, { useState } from 'react';
import {
  Check,
  Code2,
  Copy,
  ExternalLink,
  GitBranch,
  Globe,
  Mail,
  MessageSquare,
  Scale,
  Share2,
  X,
} from 'lucide-react';

interface AboutModalProps {
  onClose: () => void;
}

const AUTHOR = {
  name: 'Animesh Gupta',
  handle: 'agupta07505',
  role: 'Android & Full-Stack Developer · CSE (Data Science), IIIT Bhopal',
  website: 'https://www.agupta07505.me/',
  github: 'https://github.com/agupta07505/LeetForces-Premium-CodeForces-Experience',
  docs: 'https://agupta07505.github.io/LeetForces-Premium-CodeForces-Experience/',
  linkedin: 'https://www.linkedin.com/in/agupta07505',
  leetcode: 'https://leetcode.com/u/agupta07505/',
  email: 'agupta.07505@gmail.com',
  licenseUrl: 'https://www.gnu.org/licenses/gpl-3.0.en.html',
};

const SHARE_TEXT =
  'Check out LeetForces — a minimal open-source Chrome extension turning Codeforces into a LeetCode-style workspace: https://github.com/agupta07505/LeetForces-Premium-CodeForces-Experience';

export const AboutModal: React.FC<AboutModalProps> = ({ onClose }) => {
  const [copiedEmail, setCopiedEmail] = useState(false);
  const [sharedMsg, setSharedMsg] = useState('');

  const copyText = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
    }
  };

  const handleCopyEmail = async () => {
    await copyText(AUTHOR.email);
    setCopiedEmail(true);
    setTimeout(() => setCopiedEmail(false), 1500);
  };

  const handleShare = async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: 'LeetForces — Codeforces to LeetCode Extension',
          text: SHARE_TEXT,
          url: AUTHOR.github,
        });
        return;
      } catch {
        // Fallback to copy
      }
    }
    await copyText(SHARE_TEXT);
    setSharedMsg('Share link copied to clipboard!');
    setTimeout(() => setSharedMsg(''), 2000);
  };

  return (
    <div className="lf-modal-backdrop" onClick={onClose}>
      <div className="lf-modal" style={{ maxWidth: 480 }} onClick={(e) => e.stopPropagation()}>
        <div className="lf-modal-header">
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 9 }}>
            <img src="./icons/icon32.png" alt="LeetForces" className="lf-brand-img" />
            <span>About LeetForces</span>
            <span className="lf-badge badge-unrated" style={{ fontSize: 10.5 }}>
              v1.0.0
            </span>
          </div>
          <button type="button" className="lf-btn lf-btn-icon" onClick={onClose} aria-label="Close">
            <X size={16} />
          </button>
        </div>

        <div className="lf-modal-body" style={{ gap: 14 }}>
          <div className="lf-setting-card">
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
              <div>
                <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--text-primary)' }}>
                  {AUTHOR.name}
                </div>
                <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2 }}>
                  {AUTHOR.role}
                </div>
              </div>
              <span className="lf-badge badge-easy">
                <Scale size={11} />
                <span>GPL-3.0</span>
              </span>
            </div>

            <div className="lf-link-grid">
              <a className="lf-btn" href={AUTHOR.website} target="_blank" rel="noopener noreferrer">
                <Globe size={13} />
                <span>Portfolio</span>
              </a>
              <a className="lf-btn" href={AUTHOR.github} target="_blank" rel="noopener noreferrer">
                <GitBranch size={13} />
                <span>GitHub</span>
              </a>
              <a className="lf-btn" href={AUTHOR.linkedin} target="_blank" rel="noopener noreferrer">
                <ExternalLink size={13} />
                <span>LinkedIn</span>
              </a>
              <a className="lf-btn" href={AUTHOR.leetcode} target="_blank" rel="noopener noreferrer">
                <Code2 size={13} />
                <span>LeetCode</span>
              </a>
            </div>

            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 8,
                padding: '7px 10px',
                borderRadius: 7,
                background: 'var(--bg-input)',
                border: '1px solid var(--border)',
                fontSize: 12,
              }}
            >
              <a
                href={`mailto:${AUTHOR.email}?subject=LeetForces`}
                style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: 'var(--text-primary)' }}
              >
                <Mail size={13} style={{ color: 'var(--text-secondary)' }} />
                <span>{AUTHOR.email}</span>
              </a>
              <button type="button" className="lf-btn lf-btn-sm" onClick={() => void handleCopyEmail()}>
                {copiedEmail ? <Check size={11} /> : <Copy size={11} />}
                <span>{copiedEmail ? 'Copied' : 'Copy'}</span>
              </button>
            </div>
          </div>

          <div className="lf-setting-card">
            <h4>Open Source · GPL-3.0</h4>
            <p style={{ margin: 0, fontSize: 12.5, color: 'var(--text-secondary)', lineHeight: 1.55 }}>
              Free and open source under{' '}
              <a href={AUTHOR.licenseUrl} target="_blank" rel="noopener noreferrer">
                GPL-3.0
              </a>
              . Feedback and pull requests are welcome.
            </p>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              <button type="button" className="lf-btn lf-btn-primary" onClick={() => void handleShare()}>
                <Share2 size={13} />
                <span>Share</span>
              </button>
              <a
                className="lf-btn"
                href={`mailto:${AUTHOR.email}?subject=LeetForces%20Feedback`}
              >
                <MessageSquare size={13} />
                <span>Feedback</span>
              </a>
              <a className="lf-btn" href={AUTHOR.docs} target="_blank" rel="noopener noreferrer">
                <Globe size={13} />
                <span>Docs</span>
              </a>
              <a className="lf-btn" href={AUTHOR.github} target="_blank" rel="noopener noreferrer">
                <GitBranch size={13} />
                <span>Contribute</span>
              </a>
            </div>
            {sharedMsg && (
              <div style={{ fontSize: 12, color: 'var(--green)', fontWeight: 500 }}>
                {sharedMsg}
              </div>
            )}
          </div>
        </div>

        <div className="lf-modal-footer">
          <button type="button" className="lf-btn" onClick={onClose}>
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
