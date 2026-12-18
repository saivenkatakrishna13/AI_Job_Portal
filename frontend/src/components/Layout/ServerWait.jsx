import { useEffect, useState, useSyncExternalStore } from "react";
import { LoaderCircle, X } from "lucide-react";
import { getWaitStart, subscribeToWait } from "../../utils/serverWait";

function WaitNotice({ start }) {
  const [seconds, setSeconds] = useState(0);
  const [hidden, setHidden] = useState(false);

  useEffect(() => {
    if (hidden) return;
    // Measure elapsed time even if the browser throttles a background tab.
    const tick = () => setSeconds(Math.floor((performance.now() - start) / 1000));
    const interval = window.setInterval(tick, 1000);
    return () => window.clearInterval(interval);
  }, [start, hidden]);

  if (hidden || seconds < 3) return null;
  const elapsed = [Math.floor(seconds / 60), seconds % 60]
    .map(value => String(value).padStart(2, "0")).join(":");

  return (
    <aside aria-label="Server connection" className="fixed bottom-24 left-1/2 z-[65] w-[min(26rem,calc(100%-2rem))] -translate-x-1/2 rounded-2xl border border-[var(--cb-border)] bg-[var(--cb-surface-elevated)] p-4 text-[var(--cb-text)] shadow-[var(--cb-shadow-lg)] sm:bottom-6">
      <div className="flex items-center gap-2">
        <LoaderCircle aria-hidden="true" className="size-5 shrink-0 text-[var(--cb-brand-500)] motion-safe:animate-spin" />
        <strong className="text-sm">Waiting for the server</strong>
        <span role="timer" aria-label="Time elapsed" className="ml-auto rounded-lg bg-[var(--cb-surface-muted)] px-2 py-1 font-mono text-sm font-semibold tabular-nums">
          {elapsed}
        </span>
        <button type="button" aria-label="Dismiss connection notice" onClick={() => setHidden(true)}
          className="grid size-8 shrink-0 place-items-center rounded-lg text-[var(--cb-text-muted)] hover:bg-[var(--cb-surface-muted)]">
          <X size={16} />
        </button>
      </div>
      <p role="status" className="mt-1 text-sm leading-relaxed text-[var(--cb-text-muted)]">
        {seconds < 60
          ? "After a quiet period, the server can take about a minute to wake up. This page will update automatically."
          : "The server is taking longer than usual. We’re still waiting for a response. No need to refresh."}
      </p>
    </aside>
  );
}

export default function ServerWait() {
  const start = useSyncExternalStore(subscribeToWait, getWaitStart);
  return start === null ? null : <WaitNotice key={start} start={start} />;
}
