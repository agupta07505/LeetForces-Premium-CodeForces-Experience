import type { RuntimeMessage } from '../shared/messages';

async function openSettingsPage(section?: string): Promise<void> {
  const baseUrl = chrome.runtime.getURL('settings/settings.html');
  const targetUrl = section ? `${baseUrl}#${encodeURIComponent(section)}` : baseUrl;
  const tabs = await chrome.tabs.query({});
  const existing = tabs.find((t) => t.url?.startsWith(baseUrl));
  if (existing?.id != null) {
    await chrome.tabs.update(existing.id, { url: targetUrl, active: true });
    if (existing.windowId != null) {
      await chrome.windows.update(existing.windowId, { focused: true });
    }
    return;
  }
  await chrome.tabs.create({ url: targetUrl });
}

chrome.runtime.onInstalled.addListener(() => {
  chrome.action.setBadgeBackgroundColor({ color: '#10b981' });
});

// Tapping the extension icon opens the full settings page directly
chrome.action.onClicked.addListener(() => {
  void openSettingsPage();
});

chrome.runtime.onMessage.addListener((message: RuntimeMessage, _sender, sendResponse) => {
  if (message.type === 'OPEN_SETTINGS_PAGE') {
    openSettingsPage(message.section)
      .then(() => sendResponse({ ok: true }))
      .catch((err) => sendResponse({ ok: false, error: String(err) }));
    return true;
  }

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
