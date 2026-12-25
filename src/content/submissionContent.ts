/**
 * Content script for Codeforces submission pages:
 *   /contest/<id>/submission/<subId>
 *   /problemset/submission/<id>/<subId>
 *   /gym/<id>/submission/<subId>
 *
 * When the user naturally views an Accepted submission with visible source code
 * (no anti-bot bypass — only runs on already-loaded DOM), offers a 1-click floating
 * pill to save it as the LeetForces Reference AC for custom testcase verification.
 */
(() => {
  const pre =
    document.querySelector<HTMLElement>('#program-source-text') ||
    document.querySelector<HTMLElement>('pre.program-source');
  const code = (pre?.textContent ?? '').replace(/\r\n/g, '\n').trim();
  if (code.length < 15) return;

  const textBody = document.querySelector<HTMLElement>('table.datatable')?.textContent ?? '';
  const isAccepted =
    /accepted|happy new year/i.test(textBody) ||
    Boolean(document.querySelector('.verdict-accepted'));
  if (!isAccepted) return;

  const path = window.location.pathname;
  const subMatch =
    path.match(/^\/(contest|gym)\/(\d+)\/submission\/(\d+)/) ||
    path.match(/^\/(problemset)\/submission\/(\d+)\/(\d+)/);
  if (!subMatch) return;
  const siteType = subMatch[1];
  const contestId = subMatch[2];
  const submissionId = Number(subMatch[3]);

  // Extract problem index from the submission metadata table
  const probLink = document.querySelector<HTMLAnchorElement>(
    'table.datatable a[href*="/problem/"]'
  );
  const idxMatch =
    probLink?.getAttribute('href')?.match(/\/problem\/([^/?#]+)/i) ||
    probLink?.textContent?.trim().match(/^\d+\s*([A-Za-z]\d*)\b/);
  const problemIndex = idxMatch ? idxMatch[1].toUpperCase() : '';
  if (!problemIndex) return;

  // Detect language from metadata table row
  const lowerInfo = textBody.toLowerCase();
  let lang: 'cpp' | 'python' | 'java' | 'javascript' = 'cpp';
  if (lowerInfo.includes('python') || lowerInfo.includes('pypy')) lang = 'python';
  else if (lowerInfo.includes('java') && !lowerInfo.includes('javascript')) lang = 'java';
  else if (lowerInfo.includes('javascript') || lowerInfo.includes('node') || lowerInfo.includes('v8')) {
    lang = 'javascript';
  }

  const author =
    document.querySelector<HTMLAnchorElement>('table.datatable a[href^="/profile/"]')?.textContent?.trim() ||
    undefined;

  const canonKey = `cf:${contestId}:${problemIndex}`;
  const siteKey = `${siteType}:${contestId}:${problemIndex}`;

  if (document.getElementById('leetforces-save-ac-pill')) return;
  const btn = document.createElement('button');
  btn.id = 'leetforces-save-ac-pill';
  btn.type = 'button';

  const icon = document.createElement('img');
  icon.src = chrome.runtime.getURL('icons/icon32.png');
  icon.alt = '';
  Object.assign(icon.style, {
    width: '18px',
    height: '18px',
    borderRadius: '4px',
    display: 'block',
  });

  const label = document.createElement('span');
  label.textContent = `Use as Reference AC (${contestId}${problemIndex})`;
  btn.append(icon, label);

  Object.assign(btn.style, {
    position: 'fixed',
    right: '20px',
    bottom: '20px',
    zIndex: '2147483635',
    display: 'inline-flex',
    alignItems: 'center',
    gap: '8px',
    padding: '10px 16px',
    borderRadius: '999px',
    border: '1px solid #e5e7eb',
    background: '#ffffff',
    color: '#111827',
    fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Helvetica, Arial, sans-serif',
    fontSize: '13px',
    fontWeight: '600',
    cursor: 'pointer',
    boxShadow: '0 8px 24px rgba(15, 23, 42, 0.16)',
  });

  btn.addEventListener('click', async () => {
    const entry = {
      submissionId,
      lang,
      code,
      author,
      url: window.location.href,
      fetchedAt: Date.now(),
    };
    try {
      await chrome.storage.local.set({
        [`lf_oracle_v1:${canonKey}`]: { problemKey: canonKey, ...entry },
        [`lf_oracle_v1:${siteKey}`]: { problemKey: siteKey, ...entry },
      });
      await chrome.storage.local.remove([
        `lf_oracle_out_v1:${canonKey}`,
        `lf_oracle_out_v1:${siteKey}`,
      ]);
      btn.style.background = '#01b328';
      btn.style.borderColor = '#01b328';
      btn.style.color = '#ffffff';
      label.textContent = 'Saved! Run custom cases in IDE';
    } catch {
      label.textContent = 'Failed to save';
    }
  });

  document.body.appendChild(btn);
})();
