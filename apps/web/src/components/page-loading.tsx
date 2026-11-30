import { Brand } from "./site-header";

/** Shown instantly while a page's signed-in content loads. */
export function PageLoading() {
  return (
    <div className="page">
      <header className="site-header">
        <Brand />
      </header>
      <p className="hint" role="status">
        Loading…
      </p>
    </div>
  );
}
