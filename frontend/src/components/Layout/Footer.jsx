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
    <footer className="bg-slate-950 border-t border-slate-800 mt-auto">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
        <div className="flex flex-col gap-8 md:flex-row md:items-start md:justify-between">
          <div>
            <p className="text-2xl font-extrabold tracking-tight text-white">
              Career<span className="text-blue-400">Bridge</span>
            </p>
            <p className="mt-2 max-w-sm text-sm text-gray-400">
              AI-assisted job matching for candidates and employers. One account,
              one place for jobs, applications and interview preparation.
            </p>
          </div>
          <nav aria-label="Footer" className="flex flex-wrap gap-x-6 gap-y-2">
            {links.map((link) => (
              <Link
                key={link.to}
                to={link.to}
                className="text-sm text-gray-300 hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-950 rounded"
              >
                {link.label}
              </Link>
            ))}
          </nav>
        </div>
        <p className="mt-8 text-center text-xs text-gray-500">
          © {new Date().getFullYear()} CareerBridge. All rights reserved.
        </p>
      </div>
    </footer>
  );
}

export default Footer;
