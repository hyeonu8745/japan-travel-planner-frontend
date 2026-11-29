import { useEffect, useState } from "react";
import "./entryLoading.css";

export default function EntryLoading({ children, immediate = false, completing = false }) {
  const [visible, setVisible] = useState(immediate);
  useEffect(() => {
    if (immediate) return;
    const timer = setTimeout(() => setVisible(true), 250);
    return () => clearTimeout(timer);
  }, [immediate]);

  return <main className="entry-loading" role="status">
    {visible && <div className="entry-loading-content">
      <img src="/assets/brand/tabi-favicon.svg" alt="타비" width="48" height="48" />
      <p>{children}</p>
      <div className={immediate ? "entry-loading-fill" : "entry-loading-track"} data-complete={completing} aria-hidden="true"><i /></div>
    </div>}
  </main>;
}

export function PageEntry({ ready, onEntered, children }) {
  const [minimumElapsed, setMinimumElapsed] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setMinimumElapsed(true), 500);
    return () => clearTimeout(timer);
  }, []);
  const completing = minimumElapsed && ready;
  useEffect(() => {
    if (!completing) return;
    const timer = setTimeout(() => onEntered(true), 200);
    return () => clearTimeout(timer);
  }, [completing, onEntered]);

  return <EntryLoading immediate completing={completing}>{children}</EntryLoading>;
}
