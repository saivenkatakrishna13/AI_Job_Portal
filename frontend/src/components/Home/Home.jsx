import Lenis from "lenis";
import "lenis/dist/lenis.css";
import { useContext, useEffect } from "react";
import { Link } from "react-router-dom";
import { Context } from "../../main";
import HeroSection from "./HeroSection";
import FeaturedJobs from "./FeaturedJobs";
import PopularCategories from "./PopularCategories";
import FeatureBento from "./FeatureBento";
import FAQ from "./FAQ";
import ScrollProgress from "../site/ScrollProgress";
import { motion, useReducedMotion } from "framer-motion";
import { ArrowRight } from "lucide-react";

// Public landing page, kept short on purpose: search, current openings,
// category shortcuts, one labelled example and the questions people ask.
const Home = () => {
  const { authLoading, isAuthorized, user } = useContext(Context);
  const reduced = useReducedMotion();
  const isEmployer = isAuthorized && user?.role === "Employer";
  const isCandidate = isAuthorized && user?.role === "Job Seeker";
  const hasResume = Boolean(user?.resume?.url);

  useEffect(() => {
    if (authLoading) return;
    const desktop = window.matchMedia("(pointer: fine) and (prefers-reduced-motion: no-preference)");
    let scroll;
    const sync = () => {
      scroll?.destroy();
      scroll = desktop.matches ? new Lenis({
        autoRaf: true,
        lerp: 0.16,
        anchors: true,
        allowNestedScroll: true,
        prevent: node => node.closest?.("header, [role=dialog], select, textarea") ||
          document.body.style.overflow === "hidden",
      }) : null;
    };
    sync();
    desktop.addEventListener("change", sync);
    return () => {
      desktop.removeEventListener("change", sync);
      scroll?.destroy();
    };
  }, [authLoading]);

  if (authLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center" role="status" aria-label="Loading">
        <div className="h-12 w-12 animate-spin rounded-full border-b-2 border-[var(--cb-brand-500)]" />
      </div>
    );
  }

  return (
    <section className="homePage min-h-screen bg-[var(--cb-bg)]">
      <ScrollProgress />
      <HeroSection />
      <FeaturedJobs />
      <PopularCategories />
      <FeatureBento />
      <FAQ />

      {/* One closing band with the two real paths: find a job or hire. */}
      <div className="border-t border-[var(--cb-border)] bg-[var(--cb-surface)]">
        <motion.div
          initial={reduced ? false : { opacity: 0, y: 12 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.3 }}
          className="mx-auto flex max-w-5xl flex-col items-start gap-5 px-4 py-12 sm:px-6 md:flex-row md:items-center md:justify-between lg:px-8"
        >
          <div>
            <h2 className="font-display text-xl font-bold text-[var(--cb-text)] sm:text-2xl">
              {isEmployer
                ? "Fill your next role"
                : isCandidate
                  ? "Keep your search moving"
                  : "One account for both sides of hiring"}
            </h2>
            <p className="mt-1 text-sm text-[var(--cb-text-muted)]">
              {isEmployer
                ? "Post a job, review matched applicants and schedule interviews."
                : isCandidate
                  ? hasResume
                    ? "Browse jobs, check skill coverage and follow every application."
                    : "Upload a PDF résumé to see skill coverage for each job."
                  : "Find jobs that match your skills, or hire with clear evidence."}
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            {isEmployer ? (
              <>
                <Link
                  to="/job/post"
                  className="inline-flex items-center gap-2 rounded-lg bg-[var(--cb-brand-500)] px-5 py-2.5 font-semibold text-white hover:bg-[var(--cb-brand-600)]"
                >
                  Post a job <ArrowRight size={16} aria-hidden="true" />
                </Link>
                <Link
                  to="/applications/me"
                  className="inline-flex items-center rounded-lg border border-[var(--cb-border)] px-5 py-2.5 font-semibold text-[var(--cb-text)] hover:border-[var(--cb-brand-500)]"
                >
                  Review applicants
                </Link>
              </>
            ) : isCandidate ? (
              <>
                <Link
                  to="/job/getall"
                  className="inline-flex items-center gap-2 rounded-lg bg-[var(--cb-brand-500)] px-5 py-2.5 font-semibold text-white hover:bg-[var(--cb-brand-600)]"
                >
                  Find jobs <ArrowRight size={16} aria-hidden="true" />
                </Link>
                <Link
                  to={hasResume ? "/applications/me" : "/candidate/dashboard"}
                  className="inline-flex items-center rounded-lg border border-[var(--cb-border)] px-5 py-2.5 font-semibold text-[var(--cb-text)] hover:border-[var(--cb-brand-500)]"
                >
                  {hasResume ? "My applications" : "Upload a résumé"}
                </Link>
              </>
            ) : (
              <>
                <Link
                  to="/job/getall"
                  className="inline-flex items-center gap-2 rounded-lg bg-[var(--cb-brand-500)] px-5 py-2.5 font-semibold text-white hover:bg-[var(--cb-brand-600)]"
                >
                  Find a job <ArrowRight size={16} aria-hidden="true" />
                </Link>
                <Link
                  to="/register"
                  className="inline-flex items-center rounded-lg border border-[var(--cb-border)] px-5 py-2.5 font-semibold text-[var(--cb-text)] hover:border-[var(--cb-brand-500)]"
                >
                  Hire candidates
                </Link>
              </>
            )}
          </div>
        </motion.div>
      </div>
    </section>
  );
};

export default Home;
