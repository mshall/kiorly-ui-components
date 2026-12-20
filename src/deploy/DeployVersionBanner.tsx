import { useEffect, useMemo, useRef, useState } from "react";
import { Button } from "../react/Button";
import { useMergedProps, useStrings } from "../react/provider";
import type { StringMap } from "../strings";
import { createDeployWatcher, createUnsavedInputTracker, isTrackableBuild, reloadToLatest, startDeployWatch, stripReloadParam, type DeployWatcher, type UnsavedInputTracker } from "./deploy-version";

export interface DeployVersionBannerProps {
  /** The running bundle's build id (e.g. `import.meta.env.VITE_BUILD_ID`). Local, unbuilt ids (`dev-*`) never show the banner. */
  buildId?: string;
  /** Turn the whole watcher off (development, tests). Default true. */
  enabled?: boolean;
  /** Change this when the route changes (e.g. the pathname) to trigger a throttled check. */
  routeKey?: string;
  /** Inject a watcher (tests, shared instance). */
  watcher?: DeployWatcher | null;
  /** Wording overrides (keys `deploy.*`); defaults come from the shared pack. */
  strings?: StringMap;
}

const shared = new Map<string, DeployWatcher>();
function watcherFor(buildId: string): DeployWatcher | null {
  if (!isTrackableBuild(buildId)) return null;
  let w = shared.get(buildId);
  if (!w) {
    let storage: Storage | null = null;
    try { storage = window.sessionStorage; } catch { /* blocked */ }
    stripReloadParam();
    w = createDeployWatcher({ clientBuildId: buildId, storage, online: () => navigator.onLine !== false });
    shared.set(buildId, w);
  }
  return w;
}

/** "A new version is available" card. Never reloads by itself: the user chooses, and unsaved typed input asks once more first. Renders nothing until a newer deployment is detected. */
export function DeployVersionBanner(raw: DeployVersionBannerProps) {
  const { buildId = "", enabled = true, routeKey, watcher: injected, strings } = useMergedProps("DeployVersionBanner", raw);
  const t = useStrings(strings);
  const watcher = useMemo(() => (injected !== undefined ? injected : enabled && typeof window !== "undefined" ? watcherFor(buildId) : null), [injected, enabled, buildId]);
  const [pending, setPending] = useState<string | null>(() => watcher?.getPending() ?? null);
  const [confirming, setConfirming] = useState(false);
  const tracker = useRef<UnsavedInputTracker | null>(null);

  useEffect(() => {
    if (!watcher) return undefined;
    const off = watcher.subscribe((s) => { setPending(s.pendingBuildId); setConfirming(false); });
    const stop = startDeployWatch(watcher);
    tracker.current = createUnsavedInputTracker();
    return () => { off(); stop(); tracker.current?.dispose(); tracker.current = null; };
  }, [watcher]);
  useEffect(() => { void watcher?.check("route"); }, [watcher, routeKey]);

  if (!watcher || !pending) return null;
  return (
    <div className="kui-deploy">
      <div role="status" aria-live="polite" className="kui-deploy__card">
        <svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="kui-deploy__icon"><path d="M21 12a9 9 0 1 1-3-6.7" /><path d="M21 4v5h-5" /></svg>
        <p className="kui-deploy__text">
          <span className="kui-deploy__title">{t("deploy.title")}</span>
          <span className="kui-deploy__message">{confirming ? t("deploy.unsaved") : t("deploy.message")}</span>
        </p>
        <div className="kui-deploy__actions">
          <Button variant="outline" size="sm" onClick={() => watcher.dismiss()}>{t("deploy.later")}</Button>
          <Button size="sm" onClick={() => { if (!confirming && tracker.current?.hasUnsaved()) { setConfirming(true); return; } void reloadToLatest(pending); }}>{confirming ? t("deploy.reloadAnyway") : t("deploy.reload")}</Button>
        </div>
      </div>
    </div>
  );
}
