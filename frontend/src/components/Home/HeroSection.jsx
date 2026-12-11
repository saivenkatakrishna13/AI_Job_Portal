import React, { Suspense, lazy, useContext, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { motion, useReducedMotion } from "framer-motion";
import { Context } from "../../main";
import { ThemeContext } from "../../context/ThemeContext";
import api from "../../utils/api";
import { Search, MapPin, Briefcase, Sparkles, ArrowRight, ShieldCheck } from "lucide-react";
import Hero3DFallback from "../site/Hero3DFallback";

// The 3D scene is lazy-loaded so three.js never enters the entry chunk.
const Hero3D = lazy(() => import("../site/Hero3D"));

const JOB_TYPES = ["", "Remote", "Internship", "Full-time"];
const QUICK_CHIPS = ["Remote", "Internship", "Full-time"];
const HEADLINE = "Find work that fits, and hire people who fit.";

const HeroSection = () => {
  const navigate = useNavigate();
  const reduced = useReducedMotion();
  const { isAuthorized, user } = useContext(Context);
  const { theme } = useContext(ThemeContext);
  const [keyword, setKeyword] = useState("");
  const [location, setLocation] = useState("");
  const [jobType, setJobType] = useState("");
  const [openJobs, setOpenJobs] = useState(null);

  useEffect(() => {
    let cancelled = false;
    api
      .get("/job/getall?limit=1")
      .then((res) => {
        if (!cancelled) setOpenJobs(res.data.totalJobs ?? 0);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  const goToJobs = (params) => {
    const query = new URLSearchParams(
      Object.fromEntries(Object.entries(params).filter(([, v]) => v))
    ).toString();
    navigate(`/job/getall${query ? `?${query}` : ""}`);
  };

  const handleSearch = (e) => {
    e.preventDefault();
    goToJobs({ search: keyword.trim(), location: location.trim(), jobType });
  };

  const isEmployer = isAuthorized && user?.role === "Employer";
  const isCandidate = isAuthorized && user?.role === "Job Seeker";
  const hasResume = Boolean(user?.resume?.url);

  return (
    <section
      aria-labelledby="hero-heading"
      className="relative overflow-hidden border-b border-[var(--cb-border)] bg-[var(--cb-bg)] pt-24 pb-16 sm:pt-28 sm:pb-20"
    >
      <div className="cb-aurora" aria-hidden="true" />
      <div className="cb-grid" aria-hidden="true" />

      <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-2">
          {/* Copy + search */}
          <div className="text-center lg:text-left">
            <motion.p
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              className="mb-6 inline-flex items-center gap-2 rounded-full border border-[var(--cb-border)] bg-[var(--cb-surface)]/70 px-3 py-1 text-xs font-semibold uppercase tracking-wide text-[var(--cb-brand-500)] backdrop-blur"
            >
              <Sparkles size={14} aria-hidden="true" /> Candidates and jobs, joined by AI
            </motion.p>

            <h1
              id="hero-heading"
              className="text-4xl font-bold leading-[1.08] tracking-tight text-[var(--cb-text)] sm:text-5xl lg:text-6xl"
            >
              {HEADLINE.split(" ").map((word, index) => (
                <motion.span
                  key={`${word}-${index}`}
                  initial={reduced ? false : { opacity: 0, y: 18 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.4, delay: index * 0.05, ease: [0.22, 1, 0.36, 1] }}
                  className={`mr-[0.28em] inline-block ${
                    ["fits,", "fit."].includes(word) ? "cb-text-gradient" : ""
                  }`}
                >
                  {word}
                </motion.span>
              ))}
            </h1>

            <motion.p
              initial={reduced ? false : { opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.3, duration: 0.4 }}
              className="mx-auto mt-6 max-w-2xl text-lg text-[var(--cb-text-muted)] lg:mx-0"
            >
              Upload one résumé. See a match score for every role, the skills you
              already cover, and exactly what to do next.
            </motion.p>

            {/* Search bar — wraps cleanly so no placeholder is ever cut off. */}
            <motion.form
              initial={reduced ? false : { opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.35, duration: 0.4 }}
              onSubmit={handleSearch}
              role="search"
              aria-label="Job search"
              className="cb-glow mt-8 flex flex-col gap-2 rounded-2xl border border-[var(--cb-border)] bg-[var(--cb-surface)] p-2.5 sm:flex-row sm:items-center"
            >
              <div className="flex min-w-0 flex-1 items-center gap-2 rounded-xl px-3 py-2 focus-within:ring-2 focus-within:ring-[var(--cb-brand-500)]">
                <Search size={18} className="shrink-0 text-[var(--cb-text-faint)]" aria-hidden="true" />
                <label htmlFor="hero-keyword" className="sr-only">Job title or keyword</label>
                <input
                  id="hero-keyword"
                  type="text"
                  value={keyword}
                  onChange={(e) => setKeyword(e.target.value)}
                  placeholder="Job title"
                  className="w-full min-w-0 border-0 bg-transparent text-sm text-[var(--cb-text)] outline-none placeholder:text-[var(--cb-text-faint)] sm:text-base"
                />
              </div>
              <div className="hidden h-8 w-px bg-[var(--cb-border)] sm:block" aria-hidden="true" />
              <div className="flex min-w-0 flex-1 items-center gap-2 rounded-xl px-3 py-2 focus-within:ring-2 focus-within:ring-[var(--cb-brand-500)]">
                <MapPin size={18} className="shrink-0 text-[var(--cb-text-faint)]" aria-hidden="true" />
                <label htmlFor="hero-location" className="sr-only">Location</label>
                <input
                  id="hero-location"
                  type="text"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  placeholder="Location"
                  className="w-full min-w-0 border-0 bg-transparent text-sm text-[var(--cb-text)] outline-none placeholder:text-[var(--cb-text-faint)] sm:text-base"
                />
              </div>
              <div className="hidden h-8 w-px bg-[var(--cb-border)] sm:block" aria-hidden="true" />
              <div className="flex items-center gap-2 rounded-xl px-3 py-2">
                <Briefcase size={18} className="shrink-0 text-[var(--cb-text-faint)]" aria-hidden="true" />
                <label htmlFor="hero-jobtype" className="sr-only">Job type</label>
                <select
                  id="hero-jobtype"
                  value={jobType}
                  onChange={(e) => setJobType(e.target.value)}
                  className="bg-transparent text-sm text-[var(--cb-text)] outline-none"
                >
                  {JOB_TYPES.map((type) => (
                    <option key={type} value={type}>
                      {type || "Any type"}
                    </option>
                  ))}
                </select>
              </div>
              <button
                type="submit"
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-[var(--cb-brand-500)] px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-[var(--cb-brand-600)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--cb-brand-500)] focus-visible:ring-offset-2"
              >
                Search
              </button>
            </motion.form>

            <div className="mt-4 flex flex-wrap justify-center gap-2 lg:justify-start">
              <span className="self-center text-sm text-[var(--cb-text-muted)]">Quick filters:</span>
              {QUICK_CHIPS.map((chip) => (
                <button
                  key={chip}
                  type="button"
                  onClick={() => goToJobs({ jobType: chip })}
                  className="rounded-full border border-[var(--cb-border)] px-4 py-1.5 text-sm font-medium text-[var(--cb-text-muted)] transition-colors hover:border-[var(--cb-brand-500)] hover:text-[var(--cb-brand-500)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--cb-brand-500)]"
                >
                  {chip}
                </button>
              ))}
            </div>

            {/* Role-aware CTAs. Guests see Browse + Sign in; no "Get Started" for members. */}
            <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row lg:justify-start">
              {isEmployer ? (
                <>
                  <Link
                    to="/job/post"
                    className="inline-flex items-center justify-center gap-2 rounded-xl bg-[var(--cb-brand-500)] px-6 py-3 font-semibold text-white transition-colors hover:bg-[var(--cb-brand-600)]"
                  >
                    Post a job <ArrowRight size={18} aria-hidden="true" />
                  </Link>
                  <Link
                    to="/job/me"
                    className="inline-flex items-center justify-center gap-2 rounded-xl border border-[var(--cb-border)] px-6 py-3 font-semibold text-[var(--cb-text)] transition-colors hover:border-[var(--cb-brand-500)] hover:text-[var(--cb-brand-500)]"
                  >
                    Manage my jobs
                  </Link>
                </>
              ) : isCandidate ? (
                <>
                  <Link
                    to="/job/getall"
                    className="inline-flex items-center justify-center gap-2 rounded-xl bg-[var(--cb-brand-500)] px-6 py-3 font-semibold text-white transition-colors hover:bg-[var(--cb-brand-600)]"
                  >
                    Browse jobs <ArrowRight size={18} aria-hidden="true" />
                  </Link>
                  <Link
                    to={hasResume ? "/applications/me" : "/candidate/dashboard"}
                    className="inline-flex items-center justify-center gap-2 rounded-xl border border-[var(--cb-border)] px-6 py-3 font-semibold text-[var(--cb-text)] transition-colors hover:border-[var(--cb-brand-500)] hover:text-[var(--cb-brand-500)]"
                  >
                    {hasResume ? "My applications" : "Upload a résumé"}
                  </Link>
                </>
              ) : (
                <>
                  <Link
                    to="/job/getall"
                    className="inline-flex items-center justify-center gap-2 rounded-xl bg-[var(--cb-brand-500)] px-6 py-3 font-semibold text-white transition-colors hover:bg-[var(--cb-brand-600)]"
                  >
                    Browse jobs <ArrowRight size={18} aria-hidden="true" />
                  </Link>
                  <Link
                    to="/login"
                    className="inline-flex items-center justify-center gap-2 rounded-xl border border-[var(--cb-border)] px-6 py-3 font-semibold text-[var(--cb-text)] transition-colors hover:border-[var(--cb-brand-500)] hover:text-[var(--cb-brand-500)]"
                  >
                    Sign in
                  </Link>
                </>
              )}
            </div>

            <p className="mt-6 text-sm text-[var(--cb-text-muted)]">
              {openJobs === null
                ? "Open roles from employers on CareerBridge."
                : `${openJobs} open role${openJobs === 1 ? "" : "s"} on CareerBridge right now.`}{" "}
              <Link to="/job/getall" className="font-semibold text-[var(--cb-brand-500)] hover:underline">
                Browse jobs
              </Link>
            </p>
          </div>

          {/* Signature 3D bridge + example cards */}
          <div className="relative h-[22rem] sm:h-[26rem] lg:h-[30rem]">
            <div className="absolute inset-0 overflow-hidden rounded-3xl border border-[var(--cb-border)] bg-[var(--cb-bg)]/40">
              <Suspense fallback={<Hero3DFallback />}>
                <Hero3D dark={theme === "dark"} />
              </Suspense>
            </div>

            {/* Example match card, clearly labelled. Sits top-right, away from the details card. */}
            <motion.div
              initial={reduced ? false : { opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.5, duration: 0.4 }}
              className="absolute right-3 top-4 w-56 rounded-2xl border border-[var(--cb-border)] bg-[var(--cb-surface)]/95 p-4 shadow-lg backdrop-blur sm:right-5 sm:top-6"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="rounded-full bg-[var(--cb-warning)]/15 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[var(--cb-warning)]">
                  Example
                </span>
                <span className="text-2xl font-bold text-[var(--cb-text)]">94%</span>
              </div>
              <p className="mt-2 text-sm font-semibold text-[var(--cb-text)]">Senior React Developer</p>
              <p className="mt-0.5 text-[11px] text-[var(--cb-text-muted)]">
                Illustrative sample, not a real result
              </p>
              <div className="mt-3 h-1.5 rounded-full bg-[var(--cb-surface-muted)]">
                <div className="h-1.5 w-[94%] rounded-full bg-gradient-to-r from-[var(--cb-brand-500)] to-[var(--cb-accent-500)]" />
              </div>
            </motion.div>

            {/* Details card, bottom-left, with enough gap to never overlap. */}
            <motion.div
              initial={reduced ? false : { opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.6, duration: 0.4 }}
              className="absolute bottom-4 left-3 w-56 rounded-2xl border border-[var(--cb-border)] bg-[var(--cb-surface)]/95 p-4 shadow-lg backdrop-blur sm:bottom-6 sm:left-5"
            >
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--cb-accent-500)]">
                  Skill gap
                </span>
                <span className="text-lg font-bold text-[var(--cb-text)]">2</span>
              </div>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {["Docker", "AWS"].map((skill) => (
                  <span
                    key={skill}
                    className="rounded-md border border-[var(--cb-danger)]/30 bg-[var(--cb-danger)]/10 px-2 py-0.5 text-xs font-medium text-[var(--cb-danger)]"
                  >
                    {skill}
                  </span>
                ))}
              </div>
              <p className="mt-2 flex items-center gap-1 text-[11px] text-[var(--cb-text-muted)]">
                <ShieldCheck size={12} /> From your résumé only
              </p>
            </motion.div>
          </div>
        </div>
      </div>
    </section>
  );
};

export default HeroSection;
