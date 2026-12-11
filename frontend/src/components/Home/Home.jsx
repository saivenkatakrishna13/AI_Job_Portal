import React, { useContext } from "react";
import { Link } from "react-router-dom";
import { Context } from "../../main";
import HeroSection from "./HeroSection";
import StatsStrip from "./StatsStrip";
import FeaturedJobs from "./FeaturedJobs";
import HowItWorks from "./HowItWorks";
import FeatureBento from "./FeatureBento";
import RoleTabs from "./RoleTabs";
import PopularCategories from "./PopularCategories";
import FAQ from "./FAQ";
import RecentlyViewed from "../site/RecentlyViewed";
import ScrollProgress from "../site/ScrollProgress";
import { motion, useReducedMotion } from "framer-motion";
import { ArrowRight } from "lucide-react";

// Public landing page. Logged-out visitors see the full page with Register
// CTAs instead of being redirected to /login.
const Home = () => {
  const { authLoading, isAuthorized, user } = useContext(Context);
  const reduced = useReducedMotion();
  const isEmployer = isAuthorized && user?.role === "Employer";
  const isCandidate = isAuthorized && user?.role === "Job Seeker";
  const hasResume = Boolean(user?.resume?.url);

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
      <StatsStrip />
      <FeaturedJobs />
      <RecentlyViewed />
      <HowItWorks />
      <FeatureBento />
      <RoleTabs />
      <PopularCategories />
      <FAQ />

      {/* Final CTA band */}
      <div className="relative overflow-hidden border-t border-[var(--cb-border)] bg-gradient-to-br from-[var(--cb-brand-600)] via-[var(--cb-brand-500)] to-[var(--cb-accent-500)]">
        <div className="relative mx-auto max-w-4xl px-4 py-16 text-center sm:px-6 lg:px-8">
          <motion.div
            initial={reduced ? false : { opacity: 0, y: 14 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.3 }}
          >
            <h2 className="text-3xl font-bold tracking-tight text-white sm:text-4xl">
              {isEmployer
                ? "Ready to fill your next role?"
                : isCandidate
                  ? "Ready to move your application forward?"
                  : "Ready to cross the bridge to your next role?"}
            </h2>
            <p className="mx-auto mt-4 max-w-2xl text-lg text-white/80">
              {isEmployer
                ? "Post a job, review AI-scored applicants and move each one through the pipeline."
                : isCandidate
                  ? hasResume
                    ? "Your résumé is on file. Browse jobs, check your match and follow every application in one place."
                    : "Upload a PDF résumé to get a score, a match for each job and interview practice questions."
                  : "Create a free account, upload a résumé and get a match score for each job — or post a role and start hiring."}
            </p>
            <div className="mt-8 flex flex-wrap justify-center gap-4">
              {isEmployer ? (
                <>
                  <Link
                    to="/job/post"
                    className="inline-flex items-center justify-center gap-2 rounded-xl bg-white px-8 py-3.5 font-semibold text-[var(--cb-brand-600)] shadow transition-colors hover:bg-white/90"
                  >
                    Post a job <ArrowRight size={18} aria-hidden="true" />
                  </Link>
                  <Link
                    to="/job/me"
                    className="inline-flex items-center justify-center rounded-xl border-2 border-white px-8 py-3.5 font-semibold text-white transition-colors hover:bg-white/10"
                  >
                    Manage my jobs
                  </Link>
                </>
              ) : isCandidate ? (
                <>
                  <Link
                    to="/job/getall"
                    className="inline-flex items-center justify-center gap-2 rounded-xl bg-white px-8 py-3.5 font-semibold text-[var(--cb-brand-600)] shadow transition-colors hover:bg-white/90"
                  >
                    Browse jobs <ArrowRight size={18} aria-hidden="true" />
                  </Link>
                  <Link
                    to={hasResume ? "/applications/me" : "/candidate/dashboard"}
                    className="inline-flex items-center justify-center rounded-xl border-2 border-white px-8 py-3.5 font-semibold text-white transition-colors hover:bg-white/10"
                  >
                    {hasResume ? "My applications" : "Upload a résumé"}
                  </Link>
                </>
              ) : (
                <>
                  <Link
                    to="/register"
                    className="inline-flex items-center justify-center gap-2 rounded-xl bg-white px-8 py-3.5 font-semibold text-[var(--cb-brand-600)] shadow transition-colors hover:bg-white/90"
                  >
                    Create a free account <ArrowRight size={18} aria-hidden="true" />
                  </Link>
                  <Link
                    to="/job/getall"
                    className="inline-flex items-center justify-center rounded-xl border-2 border-white px-8 py-3.5 font-semibold text-white transition-colors hover:bg-white/10"
                  >
                    Browse jobs
                  </Link>
                </>
              )}
            </div>
          </motion.div>
        </div>
      </div>
    </section>
  );
};

export default Home;
