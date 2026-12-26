import React, { useEffect, useState } from 'react';
import { Download, Sparkles, X } from 'lucide-react';
import {
  checkForUpdate,
  dismissUpdateVersion,
  type UpdateCheckResult,
} from '../updateCheck';

export const UpdateBanner: React.FC = () => {
  const [info, setInfo] = useState<UpdateCheckResult | null>(null);

  useEffect(() => {
    let cancelled = false;
    checkForUpdate(false)
      .then((res) => {
        if (!cancelled && res.hasUpdate && !res.dismissed) {
          setInfo(res);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  if (!info || !info.latestVersion) return null;

  const handleDismiss = async () => {
    const v = info.latestVersion!;
    setInfo(null);
    await dismissUpdateVersion(v);
  };

  return (
    <div className="lf-update-popup" role="status" aria-live="polite">
      <span className="lf-update-ico" aria-hidden="true">
        <Sparkles size={16} />
      </span>
      <div className="lf-update-body">
        <div className="lf-update-title">
          Update available · v{info.latestVersion}
        </div>
        <div className="lf-update-sub">
          You&apos;re on v{info.currentVersion}. Download the latest release zip and reload the extension.
        </div>
        <div className="lf-update-actions">
          <a
            className="lf-btn lf-btn-sm lf-btn-primary"
            href={info.downloadUrl}
            target="_blank"
            rel="noopener noreferrer"
          >
            <Download size={12} />
            <span>Download v{info.latestVersion}</span>
          </a>
          <a
            className="lf-btn lf-btn-sm"
            href={info.releaseUrl}
            target="_blank"
            rel="noopener noreferrer"
          >
            <span>Release Notes</span>
          </a>
        </div>
      </div>
      <button
        type="button"
        className="lf-toast-close"
        aria-label="Dismiss update notification"
        onClick={() => void handleDismiss()}
      >
        <X size={13} />
      </button>
    </div>
  );
};
