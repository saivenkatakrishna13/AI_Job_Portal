import { useContext, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { motion, useReducedMotion } from "framer-motion";
import { Context } from "../../main";
import MatchPreview from "./MatchPreview";
import "./landing.css";
import api from "../../utils/api";
import { Search, MapPin, Briefcase, Sparkles, ArrowRight, ArrowDown } from "lucide-react";
const JOB_TYPES = ["", "Remote", "Internship", "Full-time"];
const QUICK_CHIPS = ["Remote", "Internship", "Full-time"];


const HeroSection = () => {
  const navigate = useNavigate();
  const reduced = useReducedMotion();
  const { isAuthorized, user } = useContext(Context);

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
      className="cb-landing relative overflow-hidden bg-[var(--cb-bg)] pt-24 pb-12 sm:pt-32 sm:pb-16"
    >
      <div className="cb-aurora" aria-hidden="true" />
      <div className="cb-grid" aria-hidden="true" />

      <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-[1.2fr_1fr]">
          {/* Copy + search */}
          <div className="relative z-10 min-w-0 text-center lg:text-left">
            <motion.p
              initial={reduced ? false : { opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              className="mb-6 inline-flex items-center gap-2 rounded-full border border-[var(--cb-border)] bg-[var(--cb-surface)]/70 px-3 py-1 text-xs font-semibold tracking-wide text-[var(--ink)] backdrop-blur"
            >
              <Sparkles size={14} aria-hidden="true" /> {isEmployer ? "Recruiter workspace" : "AI-assisted job search"}
            </motion.p>

            <h1
              id="hero-heading"
              className="text-[clamp(2.35rem,5.1vw,4.5rem)] font-bold leading-[1.06] tracking-[-0.055em] text-[var(--cb-text)]"
            >
              {isEmployer ? "Find talent for" : "Find work that"}<br />
              <span className="cb-flow-text">{isEmployer ? "your next role." : "fits your skills."}</span>
            </h1>
            <p className="mx-auto mt-5 max-w-lg text-base leading-relaxed text-[var(--cb-text-muted)] sm:text-lg lg:mx-0">
              {isEmployer
                ? "Publish a role, compare applicants’ skills and coordinate interviews in one place."
                : "Compare your résumé with job requirements, see which skills match and practice for your interview."}
            </p>

            {!isEmployer && (
              <>
                <motion.form
                  initial={reduced ? false : { opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.35, duration: 0.4 }}
                  onSubmit={handleSearch}
                  role="search"
                  aria-label="Job search"
                  className="cb-glow mt-8 flex flex-col gap-2 rounded-2xl border border-[var(--cb-border)] bg-[var(--cb-surface)] p-2.5 sm:flex-row sm:items-center lg:max-xl:text-sm"
                >
                  <div className="flex min-w-0 flex-1 items-center gap-2 rounded-xl px-2 py-2 focus-within:ring-2 focus-within:ring-[var(--cb-brand-500)]">
                    <Search size={18} className="shrink-0 text-[var(--cb-text-faint)]" aria-hidden="true" />
                    <label htmlFor="hero-keyword" className="sr-only">Job title or keyword</label>
                    <input
                      id="hero-keyword"
                      type="text"
                      value={keyword}
                      onChange={(e) => setKeyword(e.target.value)}
                      placeholder="Job title"
                      className="w-full min-w-0 border-0 bg-transparent text-sm text-[var(--cb-text)] outline-none placeholder:text-[var(--cb-text-faint)] sm:text-base lg:max-xl:text-sm"
                    />
                  </div>
                  <div className="hidden h-8 w-px bg-[var(--cb-border)] sm:block" aria-hidden="true" />
                  <div className="flex min-w-0 flex-1 items-center gap-2 rounded-xl px-2 py-2 focus-within:ring-2 focus-within:ring-[var(--cb-brand-500)]">
                    <MapPin size={18} className="shrink-0 text-[var(--cb-text-faint)]" aria-hidden="true" />
                    <label htmlFor="hero-location" className="sr-only">Location</label>
                    <input
                      id="hero-location"
                      type="text"
                      value={location}
                      onChange={(e) => setLocation(e.target.value)}
                      placeholder="Location"
                      className="w-full min-w-0 border-0 bg-transparent text-sm text-[var(--cb-text)] outline-none placeholder:text-[var(--cb-text-faint)] sm:text-base lg:max-xl:text-sm"
                    />
                  </div>
                  <div className="hidden h-8 w-px bg-[var(--cb-border)] sm:block" aria-hidden="true" />
                  <div className="flex items-center gap-2 rounded-xl px-2 py-2 focus-within:ring-2 focus-within:ring-[var(--cb-brand-500)]">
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
                    className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#365bd6] px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-[var(--cb-brand-600)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--cb-brand-500)] focus-visible:ring-offset-2"
                  >
                    Search
                  </button>
                </motion.form>

                <div className="mt-4 flex flex-wrap justify-center gap-2 lg:justify-start">
                  <span className="hidden sm:block self-center text-sm text-[var(--cb-text-muted)]">Quick filters</span>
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

              </>
            )}
            <div className="mt-8 flex flex-wrap items-center justify-center gap-5 lg:justify-start">
              {isEmployer ? (
                <>
                  <Link to="/job/post" className="cb-primary">Post a job <ArrowRight size={16} /></Link>
                  <Link to="/job/me">Manage my jobs</Link>
                  <Link to="/applications/me">Review applicants</Link>
                </>
              ) : (
                <>
                  <Link to="/job/getall" className="cb-link">
                    {openJobs > 0 ? `Browse ${openJobs} open ${openJobs === 1 ? "job" : "jobs"}` : "Browse jobs"}
                    <ArrowRight size={16} />
                  </Link>
                  {isCandidate ? (
                    <Link to={hasResume ? "/applications/me" : "/candidate/dashboard"}>
                      {hasResume ? "My applications" : "Upload a résumé"}
                    </Link>
                  ) : <Link to="/register">Hiring? Create an account</Link>}
                </>
              )}
            </div>
          </div>
          <MatchPreview />
        </div>
        <a href="#latest-jobs" className="cb-link cb-jump">
          <ArrowDown size={15} /> Latest jobs
        </a>
      </div>
    </section>
  );
};

export default HeroSection;
