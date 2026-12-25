import type { RuntimeMessage } from '../shared/messages';

chrome.runtime.onInstalled.addListener(() => {
  chrome.action.setBadgeBackgroundColor({ color: '#10b981' });
});

chrome.runtime.onMessage.addListener((message: RuntimeMessage, _sender, sendResponse) => {
  if (message.type === 'OPEN_FOLDER_PICKER') {
    chrome.windows
      .create({
        url: chrome.runtime.getURL('folder-picker.html'),
        type: 'popup',
        width: 520,
        height: 360,
        focused: true,
      })
      .then(() => sendResponse({ ok: true }))
      .catch((err) => sendResponse({ ok: false, error: String(err) }));
    return true;
  }

  if (message.type === 'OPEN_WORKSPACE_TAB') {
    const qs = message.problemKey
      ? `?problemKey=${encodeURIComponent(message.problemKey)}`
      : '';
    chrome.tabs
      .create({ url: chrome.runtime.getURL(`workspace.html${qs}`) })
      .then(() => sendResponse({ ok: true }))
      .catch((err) => sendResponse({ ok: false, error: String(err) }));
    return true;
  }

  if (message.type === 'REOPEN_OVERLAY_ON_ACTIVE_TAB') {
    chrome.tabs
      .query({ active: true, currentWindow: true })
      .then(async (tabs) => {
        const tabId = tabs[0]?.id;
        if (!tabId) return sendResponse({ ok: false });
        await chrome.tabs.sendMessage(tabId, { type: 'REOPEN_OVERLAY' });
        sendResponse({ ok: true });
      })
      .catch((err) => sendResponse({ ok: false, error: String(err) }));
    return true;
  }

  if (message.type === 'FS_HANDLE_UPDATED') {
    // Broadcast to all extension frames/tabs so open workspaces reconnect instantly
    chrome.runtime.sendMessage(message).catch(() => {
      // No listeners open
    });
    sendResponse({ ok: true });
    return true;
  }

  return false;
});
