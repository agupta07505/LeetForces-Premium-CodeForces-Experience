import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { SiteHeader, type NavSection } from '../shared/components/SiteHeader';
import {
  parsePortalRoute,
  type PortalDomPayload,
  type PortalRoute,
} from '../shared/portalApi';
import { DEFAULT_SETTINGS, loadSettings, saveSettings } from '../shared/storage';
import type { UserSettings } from '../shared/types';
import { HomeDiscussView } from './views/HomeDiscussView';
import { ContestDashboardView } from './views/ContestDashboardView';
import { ContestStandingsView } from './views/ContestStandingsView';
import { RatingsView } from './views/RatingsView';
import { SubmissionsView } from './views/SubmissionsView';
import { GymsView } from './views/GymsView';
import { CalendarView } from './views/CalendarView';
import { CatalogEduGroupsView } from './views/CatalogEduGroupsView';
import { DocsView } from './views/DocsView';

export const PortalApp: React.FC = () => {
  const params = useMemo(() => new URLSearchParams(window.location.search), []);
  const nonce = params.get('nonce') ?? '';
  const queryPath = params.get('path') ?? '/';
  const isEmbedded = window.self !== window.top && Boolean(nonce);

  const [settings, setSettings] = useState<UserSettings>(DEFAULT_SETTINGS);
  const [domPayload, setDomPayload] = useState<PortalDomPayload | null>(null);
  const [userHandle, setUserHandle] = useState<string | null>(null);

  const route: PortalRoute = useMemo(() => {
    return parsePortalRoute(domPayload?.pathname || queryPath) ?? { kind: 'home' };
  }, [domPayload?.pathname, queryPath]);

  const navigate = useCallback(
    (url: string) => {
      if (isEmbedded) {
        window.parent.postMessage({ channel: 'leetforces:pt:v1', nonce, type: 'NAVIGATE_URL', url }, '*');
      } else {
        window.location.href = url;
      }
    },
    [isEmbedded, nonce]
  );

  const closeOverlay = useCallback(() => {
    if (isEmbedded) {
      window.parent.postMessage({ channel: 'leetforces:pt:v1', nonce, type: 'CLOSE_OVERLAY' }, '*');
    }
  }, [isEmbedded, nonce]);

  useEffect(() => {
    loadSettings().then((s) => {
      setSettings(s);
      document.documentElement.setAttribute('data-theme', s.theme);
      if (s.cfHandle) setUserHandle((prev) => prev || s.cfHandle);
    });
  }, []);

  useEffect(() => {
    const onChanged = (
      changes: Record<string, chrome.storage.StorageChange>,
      area: string
    ) => {
      if (area !== 'local' || !changes.lf_settings_v1?.newValue) return;
      const next = { ...DEFAULT_SETTINGS, ...(changes.lf_settings_v1.newValue as UserSettings) };
      setSettings(next);
      document.documentElement.setAttribute('data-theme', next.theme);
      if (next.cfHandle) setUserHandle((prev) => prev || next.cfHandle);
    };
    chrome.storage.onChanged.addListener(onChanged);
    return () => chrome.storage.onChanged.removeListener(onChanged);
  }, []);

  useEffect(() => {
    if (!isEmbedded) return;
    const onMsg = (ev: MessageEvent) => {
      if (ev.source !== window.parent) return;
      if (ev.data?.channel === 'leetforces:pt:v1' && ev.data?.nonce === nonce && ev.data?.type === 'PT_INIT') {
        const p = ev.data.payload as PortalDomPayload;
        setDomPayload(p);
        if (p?.userHandle) setUserHandle(p.userHandle);
      }
    };
    window.addEventListener('message', onMsg);
    window.parent.postMessage({ channel: 'leetforces:pt:v1', nonce, type: 'PT_READY' }, '*');
    return () => window.removeEventListener('message', onMsg);
  }, [isEmbedded, nonce]);

  const toggleTheme = useCallback(async () => {
    const nextTheme = settings.theme === 'amoled' ? ('light' as const) : ('amoled' as const);
    const next = { ...settings, theme: nextTheme };
    setSettings(next);
    document.documentElement.setAttribute('data-theme', nextTheme);
    await saveSettings(next);
  }, [settings]);

  const activeNav: NavSection = useMemo(() => {
    switch (route.kind) {
      case 'home':
        return 'home';
      case 'discuss':
        return 'discuss';
      case 'gyms':
        return 'gyms';
      case 'ratings':
        return 'rankings';
      case 'submissions':
        return 'submissions';
      case 'contest':
      case 'standings':
        return route.siteType === 'gym' ? 'gyms' : 'contests';
      case 'calendar':
      case 'catalog':
      case 'edu':
      case 'groups':
      case 'docs':
        return 'none';
      default:
        return 'none';
    }
  }, [route]);

  const effectiveHandle = settings.cfHandle || userHandle || null;
  const originalUrl = `https://codeforces.com${domPayload?.pathname || queryPath}`;

  return (
    <div className="pt-shell">
      <SiteHeader
        active={activeNav}
        theme={settings.theme}
        userHandle={effectiveHandle}
        isEmbedded={isEmbedded}
        showOriginalCF={settings.showOriginalCFOnProblemset}
        originalUrl={originalUrl}
        onNavigate={navigate}
        onToggleTheme={() => void toggleTheme()}
        onCloseOverlay={closeOverlay}
      />

      <div className="pt-body">
        {(route.kind === 'home' || route.kind === 'discuss') && (
          <HomeDiscussView
            mode={route.kind === 'home' ? 'home' : route.mode}
            scrapedEntries={domPayload?.blogEntries}
            userHandle={effectiveHandle}
            onNavigate={navigate}
          />
        )}

        {route.kind === 'contest' && (
          <ContestDashboardView
            contestId={route.contestId}
            siteType={route.siteType}
            scrapedTitle={domPayload?.contestTitle}
            scrapedPhaseText={domPayload?.contestPhaseText}
            scrapedMaterials={domPayload?.contestMaterials}
            scrapedProblems={domPayload?.contestProblems}
            userHandle={effectiveHandle}
            onNavigate={navigate}
          />
        )}

        {route.kind === 'standings' && (
          <ContestStandingsView
            contestId={route.contestId}
            siteType={route.siteType}
            userHandle={effectiveHandle}
            onNavigate={navigate}
          />
        )}

        {route.kind === 'ratings' && (
          <RatingsView onNavigate={navigate} />
        )}

        {route.kind === 'submissions' && (
          <SubmissionsView
            scope={route.scope}
            siteType={route.siteType}
            contestId={route.contestId}
            routeHandle={route.handle}
            userHandle={effectiveHandle}
            onNavigate={navigate}
          />
        )}

        {route.kind === 'gyms' && (
          <GymsView onNavigate={navigate} />
        )}

        {route.kind === 'calendar' && (
          <CalendarView onNavigate={navigate} />
        )}

        {(route.kind === 'catalog' || route.kind === 'edu' || route.kind === 'groups') && (
          <CatalogEduGroupsView
            kind={route.kind}
            sections={domPayload?.catalogSections}
            cards={route.kind === 'edu' ? domPayload?.eduCards : domPayload?.groupCards}
            onNavigate={navigate}
          />
        )}

        {route.kind === 'docs' && (
          <DocsView
            section={route.section}
            title={domPayload?.pageTitle}
            docHtml={domPayload?.docHtml}
            docToc={domPayload?.docToc}
            onNavigate={navigate}
          />
        )}
      </div>
    </div>
  );
};
