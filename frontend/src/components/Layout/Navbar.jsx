import React, { useContext, useEffect, useState } from "react";
import { Context } from "../../main";
import { Link, NavLink, useNavigate } from "react-router-dom";
import api from "../../utils/api";
import toast from "react-hot-toast";
import { GiHamburgerMenu } from "react-icons/gi";
import { AiOutlineClose } from "react-icons/ai";
import { Bell, Search, Command } from "lucide-react";
import { motion } from "framer-motion";
import Avatar from "../ui/Avatar";
import Dropdown from "../ui/Dropdown";
import ThemeToggle from "../site/ThemeToggle";

const NavItem = ({ to, children, end = false }) => (
  <NavLink
    to={to}
    end={end}
    className={({ isActive }) =>
      `relative px-1 py-2 text-sm font-medium transition-colors ${
        isActive
          ? "text-[var(--cb-text)]"
          : "text-[var(--cb-text-muted)] hover:text-[var(--cb-text)]"
      }`
    }
  >
    {({ isActive }) => (
      <>
        {children}
        {isActive ? (
          <motion.span
            layoutId="nav-underline"
            className="absolute -bottom-0.5 left-0 right-0 h-0.5 rounded-full bg-[var(--cb-brand-500)]"
            transition={{ type: "spring", stiffness: 420, damping: 34 }}
          />
        ) : null}
      </>
    )}
  </NavLink>
);

const Navbar = () => {
  const [show, setShow] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const { isAuthorized, setIsAuthorized, user, setUser, setGreeting } = useContext(Context);
  const navigateTo = useNavigate();

  const [notifOpen, setNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);

  const isEmployer = user?.role === "Employer";

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const fetchNotifications = async () => {
    try {
      const res = await api.get("/notifications");
      setNotifications(res.data.notifications || []);
      setUnreadCount(res.data.unreadCount || 0);
    } catch {
      // Badge stays as-is if the fetch fails (e.g. session expired).
    }
  };

  useEffect(() => {
    if (isAuthorized) {
      fetchNotifications();
    } else {
      setNotifications([]);
      setUnreadCount(0);
      setNotifOpen(false);
    }
  }, [isAuthorized]);

  useEffect(() => {
    const handleOutsideClick = (event) => {
      if (!event.target.closest || !event.target.closest("[data-notif-bell]")) {
        setNotifOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutsideClick);
    return () => document.removeEventListener("mousedown", handleOutsideClick);
  }, []);

  const toggleNotifications = () => {
    setNotifOpen((open) => {
      const next = !open;
      if (next) fetchNotifications();
      return next;
    });
  };

  const markAllRead = async () => {
    try {
      await api.put("/notifications/read-all");
      setNotifications((items) => items.map((n) => ({ ...n, read: true })));
      setUnreadCount(0);
    } catch {
      toast.error("Could not mark notifications as read.");
    }
  };

  const handleLogout = async () => {
    try {
      const response = await api.get("/user/logout");
      toast.success(response.data.message);
    } catch (error) {
      toast.error(error.response?.data?.message || "Logged out.");
    } finally {
      setUser({});
      setGreeting(null);
      setIsAuthorized(false);
      navigateTo("/login");
    }
  };

  const notificationsBell = isAuthorized ? (
    <div className="relative" data-notif-bell="">
      <button
        onClick={toggleNotifications}
        aria-label={unreadCount > 0 ? `Notifications (${unreadCount} unread)` : "Notifications"}
        aria-expanded={notifOpen}
        className="relative inline-flex h-9 w-9 items-center justify-center rounded-full border border-[var(--cb-border)] text-[var(--cb-text-muted)] transition-colors hover:text-[var(--cb-brand-500)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--cb-brand-500)]"
      >
        <Bell size={18} />
        {unreadCount > 0 && (
          <span
            className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[var(--cb-danger)] text-white text-[10px] font-bold flex items-center justify-center"
            aria-hidden="true"
          >
            {unreadCount > 9 ? "9+" : unreadCount}
          </span>
        )}
      </button>

      {notifOpen && (
        <motion.div
          initial={{ opacity: 0, y: -6 }}
          animate={{ opacity: 1, y: 0 }}
          className="absolute right-0 mt-2 w-80 max-w-[calc(100vw-2rem)] overflow-hidden rounded-xl border border-[var(--cb-border)] bg-[var(--cb-surface-elevated)] shadow-xl z-50"
        >
          <div className="flex items-center justify-between border-b border-[var(--cb-border)] px-4 py-3">
            <h4 className="text-sm font-bold text-[var(--cb-text)]">Notifications</h4>
            {unreadCount > 0 && (
              <button
                onClick={markAllRead}
                className="text-xs font-medium text-[var(--cb-brand-500)] hover:underline focus:outline-none"
              >
                Mark all as read
              </button>
            )}
          </div>
          <div className="max-h-80 overflow-y-auto">
            {notifications.length === 0 ? (
              <p className="px-4 py-6 text-center text-sm text-[var(--cb-text-muted)]">
                You're all caught up.
              </p>
            ) : (
              <ul>
                {notifications.map((n) => (
                  <li
                    key={n._id}
                    className={`border-b border-[var(--cb-border)]/60 px-4 py-3 last:border-0 ${
                      n.read ? "" : "bg-[var(--cb-brand-500)]/5"
                    }`}
                  >
                    <div className="flex items-start gap-2">
                      {!n.read && (
                        <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-[var(--cb-brand-500)]" aria-hidden="true" />
                      )}
                      <div className={n.read ? "pl-4" : ""}>
                        <Link
                          to={
                            n.application
                              ? `/applications/me?application=${n.application}`
                              : isEmployer && n.job
                                ? `/applications/me?jobId=${n.job}`
                                : "/applications/me"
                          }
                          onClick={() => setNotifOpen(false)}
                          className="block text-sm text-[var(--cb-text)] hover:text-[var(--cb-brand-500)] hover:underline"
                        >
                          {n.message}
                        </Link>
                        <p className="mt-0.5 text-xs text-[var(--cb-text-faint)]">
                          {new Date(n.createdAt).toLocaleString([], {
                            month: "short",
                            day: "numeric",
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </p>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </motion.div>
      )}
    </div>
  ) : null;

  const profileMenu = isAuthorized ? (
    <Dropdown
      align="right"
      trigger={({ open, toggle }) => (
        <button
          type="button"
          onClick={toggle}
          aria-expanded={open}
          aria-haspopup="menu"
          aria-label="Account menu"
          className="flex items-center gap-2 rounded-full p-1 pr-2 transition-colors hover:bg-[var(--cb-surface-muted)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--cb-brand-500)]"
        >
          <Avatar name={user?.name || user?.email || "User"} size="sm" />
          <span className="hidden max-w-[9rem] truncate text-sm font-medium text-[var(--cb-text)] xl:block">
            {user?.name || "Account"}
          </span>
        </button>
      )}
    >
      <div className="border-b border-[var(--cb-border)] px-4 py-3">
        <p className="truncate text-sm font-semibold text-[var(--cb-text)]">{user?.name || "Account"}</p>
        <p className="truncate text-xs text-[var(--cb-text-muted)]">{user?.role || user?.email}</p>
      </div>
      <Link to={isEmployer ? "/recruiter/dashboard" : "/candidate/dashboard"} className="block px-4 py-2 text-sm text-[var(--cb-text)] hover:bg-[var(--cb-surface-muted)]">
        Dashboard
      </Link>
      <Link to="/applications/me" className="block px-4 py-2 text-sm text-[var(--cb-text)] hover:bg-[var(--cb-surface-muted)]">
        {isEmployer ? "Applicants" : "My applications"}
      </Link>
      <Link to="/profile" className="block px-4 py-2 text-sm text-[var(--cb-text)] hover:bg-[var(--cb-surface-muted)]">
        My profile
      </Link>
      {isEmployer ? (
        <Link to="/job/me" className="block px-4 py-2 text-sm text-[var(--cb-text)] hover:bg-[var(--cb-surface-muted)]">My jobs</Link>
      ) : (
        <Link to="/job/saved" className="block px-4 py-2 text-sm text-[var(--cb-text)] hover:bg-[var(--cb-surface-muted)]">Saved jobs</Link>
      )}
      <button type="button" onClick={handleLogout} className="w-full px-4 py-2 text-left text-sm text-[var(--cb-danger)] hover:bg-[var(--cb-danger)]/10">
        Log out
      </button>
    </Dropdown>
  ) : null;

  const desktopLinks = (
    <>
      <NavItem to="/" end>Home</NavItem>
      <NavItem to="/job/getall">All jobs</NavItem>
      {isAuthorized ? (
        <>
          <NavItem to="/applications/me">{isEmployer ? "Applicants" : "Applications"}</NavItem>
          {isEmployer ? (
            <>
              <NavItem to="/recruiter/dashboard">Dashboard</NavItem>
              <NavItem to="/job/post">Post job</NavItem>
            </>
          ) : (
            <>
              <NavItem to="/candidate/dashboard">Dashboard</NavItem>
              <NavItem to="/job/saved">Saved jobs</NavItem>
            </>
          )}
        </>
      ) : null}
    </>
  );

  return (
    <nav
      className={`fixed inset-x-0 top-0 z-[var(--cb-z-nav)] transition-all duration-300 ${
        scrolled
          ? "border-b border-[var(--cb-border)] bg-[var(--cb-surface)]/80 backdrop-blur-xl shadow-sm"
          : "border-b border-transparent bg-transparent"
      }`}
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex h-16 items-center justify-between">
          {/* Logo */}
          <Link
            to="/"
            aria-label="CareerBridge home"
            className="flex items-center gap-2 rounded focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--cb-brand-500)]"
          >
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-[var(--cb-brand-500)] to-[var(--cb-accent-500)] text-white shadow-sm">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <path d="M3 17c4-7 14-7 18 0" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                <circle cx="4" cy="17" r="1.6" fill="currentColor" />
                <circle cx="20" cy="17" r="1.6" fill="currentColor" />
              </svg>
            </span>
            <span className="text-xl font-bold tracking-tight text-[var(--cb-text)] font-display">
              Career<span className="text-[var(--cb-brand-500)]">Bridge</span>
            </span>
          </Link>

          {/* Desktop links */}
          <div className="hidden items-center gap-3 lg:flex xl:gap-6">
            {desktopLinks}
            <button
              type="button"
              onClick={() => window.dispatchEvent(new KeyboardEvent("keydown", { key: "k", metaKey: true }))}
              className="hidden items-center gap-1.5 rounded-full border border-[var(--cb-border)] px-3 py-1.5 text-xs text-[var(--cb-text-muted)] transition-colors hover:text-[var(--cb-brand-500)] lg:flex"
              aria-label="Open command palette"
            >
              <Search size={14} />
              <span className="hidden xl:inline">Search</span>
              <kbd className="hidden xl:inline rounded border border-[var(--cb-border)] px-1 text-[10px]">⌘K</kbd>
            </button>
          </div>

          {/* Right actions */}
          <div className="hidden items-center gap-2.5 lg:flex">
            {notificationsBell}
            <ThemeToggle />
            {isAuthorized ? (
              <>
                {profileMenu}
                <button
                  onClick={handleLogout}
                  className="ml-1 inline-flex items-center justify-center rounded-full bg-[var(--cb-brand-500)] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[var(--cb-brand-600)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--cb-brand-500)] focus-visible:ring-offset-2"
                >
                  Logout
                </button>
              </>
            ) : (
              <>
                <Link
                  to="/login"
                  className="inline-flex items-center justify-center rounded-full border border-[var(--cb-border)] px-4 py-2 text-sm font-semibold text-[var(--cb-text)] transition-colors hover:border-[var(--cb-brand-500)] hover:text-[var(--cb-brand-500)]"
                >
                  Login
                </Link>
                <Link
                  to="/register"
                  className="inline-flex items-center justify-center rounded-full bg-[var(--cb-brand-500)] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[var(--cb-brand-600)]"
                >
                  Register
                </Link>
              </>
            )}
          </div>

          {/* Mobile actions */}
          <div className="flex items-center gap-2 lg:hidden">
            {notificationsBell}
            <ThemeToggle />
            <button
              onClick={() => setShow(!show)}
              className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-[var(--cb-border)] text-[var(--cb-text)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--cb-brand-500)]"
              aria-label={show ? "Close menu" : "Open menu"}
              aria-expanded={show}
            >
              {show ? <AiOutlineClose size={20} /> : <GiHamburgerMenu size={20} />}
            </button>
          </div>
        </div>
      </div>

      {/* Mobile menu */}
      {show && (
        <motion.div
          initial={{ opacity: 0, height: 0 }}
          animate={{ opacity: 1, height: "auto" }}
          className="overflow-hidden border-b border-[var(--cb-border)] bg-[var(--cb-surface)] lg:hidden"
        >
          <div className="flex flex-col gap-1 px-3 py-3">
            <button
              type="button"
              onClick={() => {
                setShow(false);
                window.dispatchEvent(new KeyboardEvent("keydown", { key: "k", metaKey: true }));
              }}
              className="flex items-center gap-2 rounded-lg border border-[var(--cb-border)] px-3 py-2.5 text-sm text-[var(--cb-text-muted)]"
            >
              <Command size={16} /> Command palette
            </button>
            <Link to="/" onClick={() => setShow(false)} className="rounded-lg px-3 py-2.5 text-sm font-medium text-[var(--cb-text)] hover:bg-[var(--cb-surface-muted)]">Home</Link>
            <Link to="/job/getall" onClick={() => setShow(false)} className="rounded-lg px-3 py-2.5 text-sm font-medium text-[var(--cb-text)] hover:bg-[var(--cb-surface-muted)]">All jobs</Link>
            {isAuthorized ? (
              <>
                <Link to="/applications/me" onClick={() => setShow(false)} className="rounded-lg px-3 py-2.5 text-sm font-medium text-[var(--cb-text)] hover:bg-[var(--cb-surface-muted)]">
                  {isEmployer ? "Applicants" : "My applications"}
                </Link>
                <Link to={isEmployer ? "/recruiter/dashboard" : "/candidate/dashboard"} onClick={() => setShow(false)} className="rounded-lg px-3 py-2.5 text-sm font-medium text-[var(--cb-text)] hover:bg-[var(--cb-surface-muted)]">Dashboard</Link>
                {isEmployer ? (
                  <>
                    <Link to="/job/post" onClick={() => setShow(false)} className="rounded-lg px-3 py-2.5 text-sm font-medium text-[var(--cb-text)] hover:bg-[var(--cb-surface-muted)]">Post job</Link>
                    <Link to="/job/me" onClick={() => setShow(false)} className="rounded-lg px-3 py-2.5 text-sm font-medium text-[var(--cb-text)] hover:bg-[var(--cb-surface-muted)]">My jobs</Link>
                  </>
                ) : (
                  <Link to="/job/saved" onClick={() => setShow(false)} className="rounded-lg px-3 py-2.5 text-sm font-medium text-[var(--cb-text)] hover:bg-[var(--cb-surface-muted)]">Saved jobs</Link>
                )}
                <Link to="/profile" onClick={() => setShow(false)} className="rounded-lg px-3 py-2.5 text-sm font-medium text-[var(--cb-text)] hover:bg-[var(--cb-surface-muted)]">My profile</Link>
                <button
                  onClick={() => {
                    handleLogout();
                    setShow(false);
                  }}
                  className="mt-2 w-full rounded-lg bg-[var(--cb-brand-500)] px-3 py-2.5 text-sm font-semibold text-white hover:bg-[var(--cb-brand-600)]"
                >
                  Logout
                </button>
              </>
            ) : (
              <div className="mt-2 flex gap-2">
                <Link to="/login" onClick={() => setShow(false)} className="flex-1 rounded-full border border-[var(--cb-border)] px-4 py-2 text-center text-sm font-semibold text-[var(--cb-text)]">
                  Login
                </Link>
                <Link to="/register" onClick={() => setShow(false)} className="flex-1 rounded-full bg-[var(--cb-brand-500)] px-4 py-2 text-center text-sm font-semibold text-white">
                  Register
                </Link>
              </div>
            )}
          </div>
        </motion.div>
      )}
    </nav>
  );
};

export default Navbar;
