import React, { useContext } from "react";
import { NavLink } from "react-router-dom";
import { Home, Briefcase, LayoutDashboard, FileText, User } from "lucide-react";
import { Context } from "../../main";

/** Mobile bottom navigation for logged-in users. Hidden on tablet and above. */
const MobileNav = () => {
  const { isAuthorized, user } = useContext(Context);
  if (!isAuthorized) return null;

  const isEmployer = user?.role === "Employer";
  const links = [
    { to: "/", label: "Home", icon: Home, end: true },
    { to: "/job/getall", label: "Jobs", icon: Briefcase },
    {
      to: isEmployer ? "/recruiter/dashboard" : "/candidate/dashboard",
      label: "Dashboard",
      icon: LayoutDashboard,
    },
    { to: "/applications/me", label: isEmployer ? "Applicants" : "Applications", icon: FileText },
    { to: "/profile", label: "Profile", icon: User },
  ];

  return (
    <nav
      aria-label="Primary mobile navigation"
      className="fixed bottom-0 left-0 right-0 z-50 border-t border-[var(--cb-border)] bg-[var(--cb-surface)]/95 backdrop-blur-md pb-[env(safe-area-inset-bottom)] md:hidden"
    >
      <ul className="mx-auto flex max-w-md items-stretch justify-between px-2">
        {links.map(({ to, label, icon: Icon, end }) => (
          <li key={to} className="flex-1">
            <NavLink
              to={to}
              end={end}
              className={({ isActive }) =>
                `flex flex-col items-center gap-0.5 py-2 text-[11px] font-medium transition-colors ${
                  isActive
                    ? "text-[var(--cb-brand-500)]"
                    : "text-[var(--cb-text-muted)] hover:text-[var(--cb-text)]"
                }`
              }
            >
              <Icon size={19} aria-hidden="true" />
              {label}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  );
};

export default MobileNav;
