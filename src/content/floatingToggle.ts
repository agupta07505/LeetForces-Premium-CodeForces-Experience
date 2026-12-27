/**
 * Creates a matching pair of floating bottom-right toggle pills:
 *  - "Codeforces View" while the LeetForces overlay is active
 *  - "Open LeetForces" while native Codeforces is active
 * Both respect the user's `showToggleCFButton` setting (default true).
 */
export interface ViewToggleController {
  sync(overlayVisible: boolean, showToggleCF: boolean, theme: 'light' | 'amoled'): void;
}

export function createViewToggleController(
  openPillId: string,
  cfPillId: string,
  onOpenLeetForces: () => void,
  onOpenCodeforces: () => void
): ViewToggleController {
  let openPill: HTMLButtonElement | null = null;
  let cfPill: HTMLButtonElement | null = null;

  function applyPillStyle(btn: HTMLButtonElement, theme: 'light' | 'amoled', zIndex: string, compact: boolean) {
    const isDark = theme === 'amoled';
    Object.assign(btn.style, {
      position: 'fixed',
      right: compact ? '14px' : '20px',
      bottom: compact ? '10px' : '20px',
      zIndex,
      display: 'inline-flex',
      alignItems: 'center',
      gap: '6px',
      padding: compact ? '6px 12px' : '9px 15px',
      borderRadius: '999px',
      border: isDark ? '1px solid #2d2d37' : '1px solid #e5e7eb',
      background: isDark ? '#111116' : '#ffffff',
      color: isDark ? '#f5f5f7' : '#1f2937',
      fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Helvetica, Arial, sans-serif',
      fontSize: compact ? '12px' : '13px',
      fontWeight: '600',
      lineHeight: '1.2',
      cursor: 'pointer',
      boxShadow: isDark ? '0 8px 24px rgba(0, 0, 0, 0.55)' : '0 6px 20px rgba(15, 23, 42, 0.14)',
      transition: 'transform 0.12s ease, opacity 0.12s ease',
    });
  }

  function ensureOpenPill(): HTMLButtonElement {
    if (openPill && document.body.contains(openPill)) return openPill;
    const btn = document.createElement('button');
    btn.id = openPillId;
    btn.type = 'button';
    btn.title = 'Switch back to LeetForces view';
    try {
      const icon = document.createElement('img');
      icon.src = chrome.runtime.getURL('icons/icon32.png');
      icon.alt = '';
      Object.assign(icon.style, {
        width: '17px',
        height: '17px',
        borderRadius: '4px',
        display: 'block',
      });
      btn.appendChild(icon);
    } catch {
      // ignore outside extension runtime
    }
    const label = document.createElement('span');
    label.textContent = 'Open LeetForces';
    btn.appendChild(label);
    btn.addEventListener('click', onOpenLeetForces);
    document.body.appendChild(btn);
    openPill = btn;
    return btn;
  }

  function ensureCfPill(): HTMLButtonElement {
    if (cfPill && document.body.contains(cfPill)) return cfPill;
    const btn = document.createElement('button');
    btn.id = cfPillId;
    btn.type = 'button';
    btn.title = 'Toggle to original Codeforces view (can be disabled in Settings)';
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('width', '13');
    svg.setAttribute('height', '13');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '2');
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('stroke-linejoin', 'round');
    const p1 = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    p1.setAttribute('d', 'M15 3h6v6');
    const p2 = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    p2.setAttribute('d', 'M10 14 21 3');
    const p3 = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    p3.setAttribute('d', 'M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6');
    svg.append(p1, p2, p3);
    const label = document.createElement('span');
    label.textContent = 'Codeforces View';
    btn.append(svg, label);
    btn.addEventListener('click', onOpenCodeforces);
    document.body.appendChild(btn);
    cfPill = btn;
    return btn;
  }

  return {
    sync(overlayVisible: boolean, showToggleCF: boolean, theme: 'light' | 'amoled') {
      if (!document.body) return;
      if (overlayVisible) {
        if (openPill) openPill.style.display = 'none';
        if (showToggleCF) {
          const btn = ensureCfPill();
          applyPillStyle(btn, theme, '2147483644', true);
          btn.style.display = 'inline-flex';
        } else if (cfPill) {
          cfPill.style.display = 'none';
        }
      } else {
        if (cfPill) cfPill.style.display = 'none';
        const btn = ensureOpenPill();
        applyPillStyle(btn, theme, '2147483635', false);
        btn.style.display = 'inline-flex';
      }
    },
  };
}
