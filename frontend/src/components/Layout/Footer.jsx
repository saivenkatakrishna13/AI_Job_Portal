import React, { useContext } from "react";
import { Link } from "react-router-dom";
import { Context } from "../../main";

// Footer for every visitor, including guests. Links change with the role so
// the next useful action is always one click away.
function Footer() {
  const { isAuthorized, user } = useContext(Context);
  const isEmployer = user?.role === "Employer";

  const links = !isAuthorized
    ? [
        { to: "/job/getall", label: "Browse jobs" },
        { to: "/login", label: "Sign in" },
        { to: "/register", label: "Create an account" },
      ]
    : isEmployer
      ? [
          { to: "/job/getall", label: "Browse jobs" },
          { to: "/job/post", label: "Post a job" },
          { to: "/job/me", label: "My jobs" },
          { to: "/applications/me", label: "Applicants" },
          { to: "/recruiter/dashboard", label: "Dashboard" },
        ]
      : [
          { to: "/job/getall", label: "Browse jobs" },
          { to: "/candidate/dashboard", label: "Upload résumé" },
          { to: "/applications/me", label: "My applications" },
          { to: "/profile", label: "Profile" },
        ];

  return (
    <footer className="mt-auto border-t border-[var(--cb-border)] bg-[var(--cb-surface)]">
      <div className="mx-auto max-w-7xl px-4 py-12 pb-24 sm:px-6 md:pb-12 lg:px-8">
        <div className="flex flex-col gap-8 md:flex-row md:items-start md:justify-between">
          <div>
            <p className="flex items-center gap-2 text-xl font-bold tracking-tight text-[var(--cb-text)] font-display">
              <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br from-[var(--cb-brand-500)] to-[var(--cb-accent-500)] text-white">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                  <path d="M3 17c4-7 14-7 18 0" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                  <circle cx="4" cy="17" r="1.6" fill="currentColor" />
                  <circle cx="20" cy="17" r="1.6" fill="currentColor" />
                </svg>
              </span>
              Career<span className="text-[var(--cb-brand-500)]">Bridge</span>
            </p>
            <p className="mt-2 max-w-sm text-sm text-[var(--cb-text-muted)]">
              AI-assisted job matching for candidates and employers. One account,
              one place for jobs, applications and interview preparation.
            </p>
          </div>
          <nav aria-label="Footer" className="flex flex-wrap gap-x-6 gap-y-2">
            {links.map((link) => (
              <Link
                key={link.to}
                to={link.to}
                className="rounded text-sm text-[var(--cb-text-muted)] hover:text-[var(--cb-text)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--cb-brand-500)]"
              >
                {link.label}
              </Link>
            ))}
          </nav>
        </div>
        <p className="mt-10 text-center text-xs text-[var(--cb-text-faint)]">
          © {new Date().getFullYear()} CareerBridge. All rights reserved.
        </p>
      </div>
    </footer>
  );
}

export default Footer;
