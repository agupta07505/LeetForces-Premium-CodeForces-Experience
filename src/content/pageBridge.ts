/**
 * Tiny read-only MAIN-world bridge that reads already-initialized
 * Codeforces session form variables (csrf_token, _ftaa, _bfaa, tta)
 * so the content script can submit using the user's active session.
 * Never generates or spoofs anti-bot tokens.
 */
(() => {
  const MSG_REQ = 'leetforces:read-cf-tokens';
  const MSG_RES = 'leetforces:cf-tokens-res';

  function readTokens() {
    const w = window as unknown as Record<string, unknown>;
    const cf = (w.Codeforces ?? null) as Record<string, unknown> | null;

    const metaCsrf = document.querySelector<HTMLMetaElement>('meta[name="X-Csrf-Token"]')?.content ?? null;
    const inputCsrf = document.querySelector<HTMLInputElement>('input[name="csrf_token"]')?.value ?? null;
    const cfCsrf =
      cf && typeof cf.getCsrfToken === 'function'
        ? String((cf.getCsrfToken as () => string)() ?? '')
        : null;

    const ftaa =
      (typeof w._ftaa === 'string' && w._ftaa) ||
      document.querySelector<HTMLInputElement>('input[name="ftaa"]')?.value ||
      null;

    const bfaa =
      (typeof w._bfaa === 'string' && w._bfaa) ||
      document.querySelector<HTMLInputElement>('input[name="bfaa"]')?.value ||
      null;

    let tta: string | null = null;
    if (cf && cf.tta != null) {
      tta = String(cf.tta);
    } else {
      const ttaInput = document.querySelector<HTMLInputElement>('input[name="_tta"]');
      if (ttaInput?.value) tta = ttaInput.value;
    }

    return {
      csrfToken: inputCsrf || cfCsrf || metaCsrf || null,
      ftaa,
      bfaa,
      tta,
    };
  }

  window.addEventListener('message', (event) => {
    if (event.source !== window) return;
    if (event.data && event.data.type === MSG_REQ) {
      window.postMessage({ type: MSG_RES, requestId: event.data.requestId, tokens: readTokens() }, window.location.origin);
    }
  });
})();
