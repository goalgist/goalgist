import Link from "next/link";

export function Brand() {
  return (
    <Link href="/" className="brand">
      <span className="brand-mark" aria-hidden="true" />
      GoalGist
    </Link>
  );
}

export function SiteHeader({ signedIn }: { signedIn: boolean }) {
  return (
    <header className="site-header">
      <Brand />
      <nav className="site-nav" aria-label="Main">
        {signedIn ? (
          <>
            <Link href="/goals">Your goals</Link>
            <form action="/auth/signout" method="post">
              <button className="text-button" type="submit">
                Sign out
              </button>
            </form>
          </>
        ) : (
          <Link href="/login">Sign in</Link>
        )}
      </nav>
    </header>
  );
}
