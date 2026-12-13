import React, { useContext, useEffect, useMemo, useRef, useState } from "react";
import api from "../../utils/api";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import toast from "react-hot-toast";
import { Context } from "../../main";
import {
  Search,
  Filter,
  MapPin,
  Banknote,
  Briefcase,
  ChevronRight,
  SlidersHorizontal,
  X,
  Bookmark,
  BookmarkCheck,
  CheckCircle2,
} from "lucide-react";
import { motion } from "framer-motion";
import { fadeIn, staggerContainer } from "../../utils/animations";
import Drawer from "../ui/Drawer";
import Pagination from "../ui/Pagination";
import Skeleton from "../ui/Skeleton";
import { MatchBadge } from "../ui/MatchMeter";
import { formatSalary } from "../../utils/format";

const PAGE_SIZE = 10;
// Sorting happens in the API, before pagination. Only orders that compare like
// units are offered: salary sorting across currencies is not honest.
const SORTS = [
  ["newest", "Newest first"],
  ["oldest", "Oldest first"],
  ["deadline", "Closing soon"],
];
const JOB_TYPES = [
  ["Full-time", "Full-time"],
  ["Part-time", "Part-time"],
  ["Contract", "Contract"],
  ["Internship", "Internship"],
];
const LEVELS = [
  ["Entry", "Entry Level"],
  ["Mid", "Mid Level"],
  ["Senior", "Senior Level"],
  ["Lead", "Lead Level"],
];

const Jobs = () => {
  const [jobs, setJobs] = useState([]);
  const [state, setState] = useState("loading"); // loading | ready | error
  const [totalJobs, setTotalJobs] = useState(null);
  const [totalPages, setTotalPages] = useState(1);
  const [errorMessage, setErrorMessage] = useState("");
  const { isAuthorized, user } = useContext(Context);
  // Which of these jobs the candidate saved or applied to. Loaded once, kept
  // in sync when a save is toggled, so the card never shows a stale state.
  const [savedIds, setSavedIds] = useState(() => new Set());
  const [appliedIds, setAppliedIds] = useState(() => new Set());
  const [pendingSave, setPendingSave] = useState(null);
  // Guards against a slow, older response overwriting a newer search.
  const requestRef = useRef(0);

  // The URL is the single source of truth for filters, so Back, Forward and a
  // shared link all reproduce the same list.
  const [searchParams, setSearchParams] = useSearchParams();
  const urlSearch = searchParams.get("search") || "";
  const urlCategory = searchParams.get("category") || "";
  const urlLocation = searchParams.get("location") || "";
  const urlJobType = searchParams.get("jobType") || "";
  const urlLevel = searchParams.get("experienceLevel") || "";

  // Text inputs keep local state while typing; selects write to the URL at
  // once. Both settle in the URL, which drives the request.
  const [search, setSearch] = useState(urlSearch);
  const [location, setLocation] = useState(urlLocation);

  // Paging and sort live in the URL too, so Back restores the same page.
  const urlSort = searchParams.get("sort") || "newest";
  const urlPage = Math.max(1, Number(searchParams.get("page")) || 1);
  const sort = SORTS.some(([value]) => value === urlSort) ? urlSort : "newest";
  const page = urlPage;
  const [filtersOpen, setFiltersOpen] = useState(false);
  const navigateTo = useNavigate();

  const setPage = (nextPage) => {
    const next = new URLSearchParams(searchParams);
    if (nextPage > 1) next.set("page", String(nextPage));
    else next.delete("page");
    setSearchParams(next);
  };

  const setSort = (nextSort) => {
    const next = new URLSearchParams(searchParams);
    if (nextSort && nextSort !== "newest") next.set("sort", nextSort);
    else next.delete("sort");
    next.delete("page");
    setSearchParams(next);
  };

  const setParam = (key, value) => {
    const next = new URLSearchParams(searchParams);
    if (value) next.set(key, value);
    else next.delete(key);
    // Any filter change starts again at page 1.
    next.delete("page");
    setSearchParams(next);
  };

  // Keep the text inputs correct when the URL changes (Back or a shared link).
  useEffect(() => {
    setSearch(urlSearch);
  }, [urlSearch]);
  useEffect(() => {
    setLocation(urlLocation);
  }, [urlLocation]);

  // Typing re-queries after a short pause, then updates the URL.
  useEffect(() => {
    if (search.trim() === urlSearch) return undefined;
    const timer = setTimeout(() => {
      const next = new URLSearchParams(searchParams);
      if (search.trim()) next.set("search", search.trim());
      else next.delete("search");
      setSearchParams(next);
    }, 450);
    return () => clearTimeout(timer);
  }, [search, urlSearch, searchParams, setSearchParams]);

  useEffect(() => {
    if (location.trim() === urlLocation) return undefined;
    const timer = setTimeout(() => {
      const next = new URLSearchParams(searchParams);
      if (location.trim()) next.set("location", location.trim());
      else next.delete("location");
      setSearchParams(next);
    }, 450);
    return () => clearTimeout(timer);
  }, [location, urlLocation, searchParams, setSearchParams]);

  // Every distinct category present in the live job list. Keeps the dropdown
  // in sync with real data instead of a hard-coded (and stale) option list.
  const [allCategories, setAllCategories] = useState([]);

  // Always offer the category we were deep-linked to, even if it isn't in the
  // first page of results, so the select never silently resets to blank.
  const categoryOptions = useMemo(() => {
    const set = new Set(allCategories);
    if (urlCategory) set.add(urlCategory);
    return Array.from(set).sort();
  }, [allCategories, urlCategory]);

  const buildQuery = (targetPage = page) => {
    const queryParams = new URLSearchParams();
    if (urlSearch) queryParams.append("search", urlSearch);
    if (urlCategory) queryParams.append("category", urlCategory);
    if (urlLocation) queryParams.append("location", urlLocation);
    if (urlJobType) queryParams.append("jobType", urlJobType);
    if (urlLevel) queryParams.append("experienceLevel", urlLevel);
    queryParams.append("sort", sort);
    queryParams.append("page", String(targetPage));
    queryParams.append("limit", String(PAGE_SIZE));
    return queryParams;
  };

  const fetchJobs = async () => {
    const requestId = requestRef.current + 1;
    requestRef.current = requestId;
    setState("loading");
    setErrorMessage("");
    try {
      const res = await api.get(`/job/getall?${buildQuery().toString()}`);
      // Ignore a late answer for an older search.
      if (requestRef.current !== requestId) return;
      setJobs(res.data.jobs || []);
      setTotalJobs(res.data.totalJobs ?? (res.data.jobs || []).length);
      setTotalPages(res.data.totalPages || 1);
      // Facet counts come from the API, so a category outside this page is
      // still offered in the dropdown.
      const facets = res.data.facets?.categories || [];
      setAllCategories(facets.map((entry) => entry.name));
      setState("ready");
    } catch (error) {
      if (requestRef.current !== requestId) return;
      setJobs([]);
      setState("error");
      setErrorMessage(
        error.response?.data?.message || "The job list could not be loaded. Check your connection and try again."
      );
    }
  };

  // Any URL change (typing, select, Back, page, sort) runs one request.
  const queryString = searchParams.toString();
  useEffect(() => {
    fetchJobs();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [queryString]);

  // Saved and applied state, so a result card tells the truth.
  useEffect(() => {
    if (!isAuthorized || user?.role !== "Job Seeker") {
      setSavedIds(new Set());
      setAppliedIds(new Set());
      return;
    }
    let cancelled = false;
    Promise.all([
      api.get("/job/saved").catch(() => null),
      api.get("/application/jobseeker/getall").catch(() => null),
    ]).then(([savedRes, appsRes]) => {
      if (cancelled) return;
      if (savedRes) setSavedIds(new Set((savedRes.data.jobs || []).map((job) => job._id)));
      if (appsRes) {
        setAppliedIds(
          new Set(
            (appsRes.data.applications || [])
              .filter((app) => app.status !== "Withdrawn")
              .map((app) => (typeof app.jobId === "object" ? app.jobId?._id : app.jobId))
              .filter(Boolean)
          )
        );
      }
    });
    return () => {
      cancelled = true;
    };
  }, [isAuthorized, user]);

  const toggleSave = async (jobId) => {
    if (!isAuthorized) {
      navigateTo("/login", { state: { from: `/job/${jobId}` } });
      return;
    }
    if (pendingSave) return;
    setPendingSave(jobId);
    const isSavedNow = savedIds.has(jobId);
    try {
      if (isSavedNow) {
        await api.delete(`/job/save/${jobId}`);
        setSavedIds((prev) => {
          const next = new Set(prev);
          next.delete(jobId);
          return next;
        });
      } else {
        await api.post(`/job/save/${jobId}`);
        setSavedIds((prev) => new Set(prev).add(jobId));
      }
    } catch (error) {
      toast.error(error.response?.data?.message || "Could not update the saved job.");
    } finally {
      setPendingSave(null);
    }
  };

  const handleSearch = (e) => {
    e?.preventDefault();
    const next = new URLSearchParams(searchParams);
    search.trim() ? next.set("search", search.trim()) : next.delete("search");
    location.trim() ? next.set("location", location.trim()) : next.delete("location");
    setSearchParams(next);
  };

  const clearAll = () => {
    setSearch("");
    setLocation("");
    setSearchParams(new URLSearchParams());
    setPage(1);
  };

  const activeFilters = [
    urlSearch && { key: "search", label: `“${urlSearch}”`, clear: () => setParam("search", "") },
    urlCategory && { key: "category", label: urlCategory, clear: () => setParam("category", "") },
    urlLocation && { key: "location", label: urlLocation, clear: () => setParam("location", "") },
    urlJobType && { key: "jobType", label: urlJobType, clear: () => setParam("jobType", "") },
    urlLevel && {
      key: "experienceLevel",
      label: (LEVELS.find(([value]) => value === urlLevel) || [null, urlLevel])[1],
      clear: () => setParam("experienceLevel", ""),
    },
  ].filter(Boolean);
  const filtersActive = activeFilters.length > 0;

  // The API already sorted and paged. The page shows exactly what it returned.
  const pages = totalPages;
  const pagedJobs = jobs;

  // Shared between the desktop sidebar and the mobile Drawer so both stay in
  // sync with exactly the same controls.
  const filterControls = (
    <div className="space-y-6">
      {/* No categories with open jobs means no empty section to show. */}
      {categoryOptions.length > 0 && (
        <div>
          <label htmlFor="filter-category" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
            Category
          </label>
          <select
            id="filter-category"
            value={urlCategory}
            onChange={(e) => setParam("category", e.target.value)}
            className="w-full rounded-lg border-gray-300 dark:border-gray-600 bg-gray-50 dark:bg-gray-700 border px-3 py-2 text-sm text-gray-900 dark:text-white focus:ring-2 focus:ring-blue-500 transition-colors"
          >
            <option value="">All Categories</option>
            {categoryOptions.map((name) => (
              <option key={name} value={name}>{name}</option>
            ))}
          </select>
        </div>
      )}

      <div>
        <label htmlFor="filter-location" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
          Location
        </label>
        <div className="relative">
          <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
            <MapPin className="h-4 w-4 text-gray-400 dark:text-gray-500" />
          </div>
          <input
            id="filter-location"
            type="text"
            value={location}
            onChange={(e) => setLocation(e.target.value)}
            placeholder="e.g. Remote, NY"
            className="block w-full pl-9 rounded-lg border-gray-300 dark:border-gray-600 bg-gray-50 dark:bg-gray-700 border px-3 py-2 text-sm text-gray-900 dark:text-white focus:ring-2 focus:ring-blue-500 transition-colors"
          />
        </div>
      </div>

      <div>
        <label htmlFor="filter-type" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
          Job Type
        </label>
        <select
          id="filter-type"
          value={urlJobType}
          onChange={(e) => setParam("jobType", e.target.value)}
          className="w-full rounded-lg border-gray-300 dark:border-gray-600 bg-gray-50 dark:bg-gray-700 border px-3 py-2 text-sm text-gray-900 dark:text-white focus:ring-2 focus:ring-blue-500 transition-colors"
        >
          <option value="">Any Type</option>
          {JOB_TYPES.map(([value, label]) => (
            <option key={value} value={value}>{label}</option>
          ))}
        </select>
      </div>

      <div>
        <label htmlFor="filter-level" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
          Experience Level
        </label>
        <select
          id="filter-level"
          value={urlLevel}
          onChange={(e) => setParam("experienceLevel", e.target.value)}
          className="w-full rounded-lg border-gray-300 dark:border-gray-600 bg-gray-50 dark:bg-gray-700 border px-3 py-2 text-sm text-gray-900 dark:text-white focus:ring-2 focus:ring-blue-500 transition-colors"
        >
          <option value="">Any Level</option>
          {LEVELS.map(([value, label]) => (
            <option key={value} value={value}>{label}</option>
          ))}
        </select>
      </div>

      <button
        onClick={handleSearch}
        className="w-full bg-blue-50 dark:bg-blue-900/30 text-blue-700 dark:text-blue-400 hover:bg-blue-100 dark:hover:bg-blue-900/50 font-bold py-2 px-4 rounded-lg transition-colors border border-blue-200 dark:border-blue-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
      >
        Apply Filters
      </button>
      {activeFilters.length > 0 && (
        <button
          onClick={clearAll}
          className="w-full text-sm font-medium text-gray-500 dark:text-gray-400 hover:text-gray-800 dark:hover:text-gray-200"
        >
          Clear all
        </button>
      )}
    </div>
  );

  return (
    <section className="min-h-screen bg-[var(--cb-bg)] py-16 px-4 sm:px-6 lg:px-8 mt-16">
      <div className="max-w-7xl mx-auto">
        <motion.div
          variants={fadeIn("up")}
          initial="hidden"
          animate="show"
          className="text-center mb-10"
        >
          <h1 className="text-4xl font-bold text-[var(--cb-text)] tracking-tight sm:text-5xl font-display">
            Explore Opportunities
          </h1>
          <p className="mt-4 text-xl text-[var(--cb-text-muted)]">
            Discover your next career move with AI-powered matching.
          </p>
        </motion.div>

        {/* Search Bar */}
        <motion.form
          variants={fadeIn("up", 0.1)}
          initial="hidden"
          animate="show"
          onSubmit={handleSearch}
          className="mb-6"
          role="search"
          aria-label="Job search"
        >
          <div className="flex rounded-full border border-[var(--cb-border)] bg-[var(--cb-surface)] shadow-sm focus-within:ring-2 focus-within:ring-[var(--cb-brand-500)]">
            <div className="relative flex-grow min-w-0">
              <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                <Search className="h-5 w-5 text-gray-400 dark:text-gray-500" />
              </div>
              <input
                type="text"
                aria-label="Search jobs by title or keyword"
                placeholder="Search jobs…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="block w-full min-w-0 bg-[var(--cb-surface)] pl-11 pr-4 py-4 border-transparent focus:ring-0 text-[var(--cb-text)] placeholder:text-[var(--cb-text-faint)] sm:text-lg"
              />
            </div>
            <button
              type="submit"
              className="shrink-0 rounded-r-full bg-blue-600 hover:bg-blue-700 dark:bg-blue-500 dark:hover:bg-blue-600 text-white font-bold py-4 px-6 sm:px-8 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2"
            >
              Search
            </button>
          </div>
        </motion.form>

        {/* Active filter chips + result count + sort */}
        <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => setFiltersOpen(true)}
              className="lg:hidden inline-flex items-center gap-2 rounded-full border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 px-4 py-2 text-sm font-medium text-gray-700 dark:text-gray-200"
            >
              <SlidersHorizontal size={15} /> Filters
            </button>
            {activeFilters.map((filter) => (
              <span
                key={filter.key}
                className="inline-flex items-center gap-1 rounded-full bg-blue-50 dark:bg-blue-900/30 px-3 py-1 text-xs font-medium text-blue-700 dark:text-blue-300 border border-blue-100 dark:border-blue-800"
              >
                {filter.label}
                <button
                  onClick={filter.clear}
                  aria-label={`Remove ${filter.label} filter`}
                  className="rounded-full p-0.5 hover:bg-blue-100 dark:hover:bg-blue-900/60"
                >
                  <X size={12} />
                </button>
              </span>
            ))}
            {activeFilters.length > 0 && (
              <button
                onClick={clearAll}
                className="text-xs font-semibold text-gray-500 dark:text-gray-400 hover:text-gray-800 dark:hover:text-gray-200 underline"
              >
                Clear all
              </button>
            )}
          </div>

          <div className="flex items-center justify-between gap-3 sm:justify-end">
            <p className="text-sm text-gray-500 dark:text-gray-400" aria-live="polite">
              {state === "loading"
                ? "Searching…"
                : state === "error"
                  ? "Could not load"
                  : `${totalJobs ?? jobs.length} open ${(totalJobs ?? jobs.length) === 1 ? "role" : "roles"}`}
            </p>
            <label htmlFor="job-sort" className="sr-only">Sort jobs</label>
            <select
              id="job-sort"
              value={sort}
              onChange={(e) => setSort(e.target.value)}
              className="rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 px-3 py-2 text-sm text-gray-700 dark:text-gray-200"
            >
              {SORTS.map(([value, label]) => (
                <option key={value} value={value}>{label}</option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex flex-col lg:flex-row gap-8">
          {/* Filters Sidebar (desktop) */}
          <motion.aside
            variants={fadeIn("right", 0.2)}
            initial="hidden"
            animate="show"
            className="hidden lg:block w-full lg:w-1/4"
            aria-label="Job filters"
          >
            <div className="sticky top-24 rounded-2xl border border-[var(--cb-border)] bg-[var(--cb-surface)] p-6 shadow-sm">
              <div className="flex items-center mb-6 border-b border-gray-100 dark:border-gray-700 pb-4">
                <Filter className="h-5 w-5 text-gray-500 dark:text-gray-400 mr-2" />
                <h2 className="text-lg font-bold text-gray-900 dark:text-white">Filters</h2>
              </div>
              {filterControls}
            </div>
          </motion.aside>

          {/* Job Listings */}
          <motion.div
            variants={fadeIn("left", 0.3)}
            initial="hidden"
            animate="show"
            className="w-full lg:w-3/4"
          >
            {state === "loading" ? (
              <div className="grid grid-cols-1 gap-6" aria-busy="true" aria-label="Loading jobs">
                {Array.from({ length: 3 }).map((_, index) => (
                  <div key={index} className="rounded-2xl border border-[var(--cb-border)] bg-[var(--cb-surface)] p-6 space-y-4">
                    <Skeleton className="h-6 w-2/3" />
                    <Skeleton className="h-4 w-1/2" />
                    <div className="flex gap-2">
                      <Skeleton className="h-6 w-16 rounded-md" />
                      <Skeleton className="h-6 w-20 rounded-md" />
                    </div>
                  </div>
                ))}
              </div>
            ) : state === "error" ? (
              <div role="alert" className="rounded-2xl border border-[var(--cb-danger)]/40 bg-[var(--cb-surface)] p-10 text-center shadow-sm">
                <h3 className="text-lg font-semibold text-red-700 dark:text-red-400">Could not load jobs</h3>
                <p className="mt-2 text-sm text-gray-600 dark:text-gray-400">{errorMessage}</p>
                <button
                  onClick={fetchJobs}
                  className="mt-6 inline-flex items-center px-5 py-2.5 rounded-lg text-sm font-bold text-white bg-blue-600 hover:bg-blue-700 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2"
                >
                  Try again
                </button>
              </div>
            ) : jobs.length === 0 ? (
              <div className="rounded-2xl border border-[var(--cb-border)] bg-[var(--cb-surface)] p-10 text-center shadow-sm">
                <Briefcase className="mx-auto h-12 w-12 text-gray-400 dark:text-gray-500 mb-4" />
                {filtersActive ? (
                  <>
                    <h3 className="text-lg font-medium text-gray-900 dark:text-white mb-2">No jobs match these filters</h3>
                    <p className="text-gray-500 dark:text-gray-400">
                      Remove a filter, or clear all filters, to see every open role.
                    </p>
                    <button
                      onClick={clearAll}
                      className="mt-6 inline-flex items-center px-5 py-2.5 rounded-lg text-sm font-bold text-white bg-blue-600 hover:bg-blue-700 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2"
                    >
                      Clear filters
                    </button>
                  </>
                ) : (
                  <>
                    <h3 className="text-lg font-medium text-gray-900 dark:text-white mb-2">No jobs published yet</h3>
                    <p className="text-gray-500 dark:text-gray-400">
                      Employers have not posted an open role yet. New listings appear here as soon as they are published.
                    </p>
                    {user?.role === "Employer" ? (
                      <Link
                        to="/job/post"
                        className="mt-6 inline-flex items-center px-5 py-2.5 rounded-lg text-sm font-bold text-white bg-blue-600 hover:bg-blue-700 transition-colors"
                      >
                        Post the first job
                      </Link>
                    ) : (
                      <Link
                        to="/"
                        className="mt-6 inline-flex items-center px-5 py-2.5 rounded-lg text-sm font-bold text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-900/30 border border-blue-200 dark:border-blue-800 hover:bg-blue-100 dark:hover:bg-blue-900/50 transition-colors"
                      >
                        Back to home
                      </Link>
                    )}
                  </>
                )}
              </div>
            ) : (
              <>
                <motion.div
                  variants={staggerContainer(0.1)}
                  initial="hidden"
                  animate="show"
                  className="grid grid-cols-1 gap-6"
                >
                  {pagedJobs.map((element) => {
                    const canApply = user?.role === "Job Seeker";
                    const alreadyApplied = appliedIds.has(element._id);
                    const saved = savedIds.has(element._id);
                    return (
                      <motion.article
                        variants={fadeIn("up")}
                        className="cb-spotlight group relative flex flex-col justify-between overflow-hidden rounded-2xl border border-[var(--cb-border)] bg-[var(--cb-surface)] p-6 hover:border-[var(--cb-brand-500)]/50 md:flex-row md:items-center"
                        key={element._id}
                      >
                        <div className="flex-grow">
                          <div className="flex flex-wrap justify-between items-start gap-2 mb-2">
                            <h3 className="text-xl font-bold text-gray-900 dark:text-white group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors">
                              {element.title}
                            </h3>
                            <div className="flex flex-wrap items-center gap-2">
                              {alreadyApplied && (
                                <span className="inline-flex items-center gap-1 rounded-full border border-[var(--cb-success)]/40 bg-[var(--cb-success-soft)] px-2.5 py-1 text-xs font-semibold text-[var(--cb-success)]">
                                  <CheckCircle2 className="h-3 w-3" aria-hidden="true" /> Applied
                                </span>
                              )}
                              {canApply && <MatchBadge match={element.match} />}
                            </div>
                          </div>
                          {element.companyName && (
                            <p className="mb-1 text-sm font-medium text-gray-600 dark:text-gray-300">{element.companyName}</p>
                          )}

                          <div className="flex flex-wrap items-center gap-y-2 text-sm text-gray-600 dark:text-gray-300 mb-4">
                            <span className="flex items-center mr-4"><MapPin className="w-4 h-4 mr-1 text-gray-400 dark:text-gray-500" />{[element.city, element.country].filter(Boolean).join(", ")}</span>
                            <span className="flex items-center mr-4"><Banknote className="w-4 h-4 mr-1 text-gray-400 dark:text-gray-500" />{formatSalary(element)}</span>
                            <span className="bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300 px-2 py-0.5 rounded text-xs transition-colors">{element.jobType || "Full-time"}</span>
                            {element.workMode && (
                              <span className="bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300 px-2 py-0.5 rounded text-xs ml-2 transition-colors">{element.workMode}</span>
                            )}
                            <span className="bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300 px-2 py-0.5 rounded text-xs ml-2 transition-colors">{element.experienceLevel || "Entry"}</span>
                            {element.deadline && (
                              <span className="ml-2 text-xs text-amber-700 dark:text-amber-400">
                                Apply by {new Date(element.deadline).toLocaleDateString()}
                              </span>
                            )}
                          </div>

                          <div className="flex flex-wrap gap-2 mt-4">
                            {element.requiredSkills && element.requiredSkills.map((skill, index) => (
                              <span key={index} className="px-2 py-1 bg-blue-50 dark:bg-blue-900/30 text-blue-700 dark:text-blue-400 text-xs font-medium rounded-md border border-blue-100 dark:border-blue-800 transition-colors">
                                {skill}
                              </span>
                            ))}
                          </div>
                        </div>

                        <div className="mt-6 md:mt-0 md:ml-6 flex-shrink-0 flex items-center gap-2">
                          {canApply && (
                            <button
                              type="button"
                              onClick={() => toggleSave(element._id)}
                              aria-pressed={saved}
                              aria-label={saved ? `Remove ${element.title} from saved jobs` : `Save ${element.title}`}
                              disabled={pendingSave === element._id}
                              className={`inline-flex items-center justify-center rounded-lg border px-3 py-2.5 text-sm font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--cb-brand-500)] disabled:opacity-60 ${
                                saved
                                  ? "border-[var(--cb-brand-500)] bg-[var(--cb-brand-500)]/10 text-[var(--cb-brand-500)]"
                                  : "border-[var(--cb-border)] text-[var(--cb-text-muted)] hover:text-[var(--cb-text)]"
                              }`}
                            >
                              {saved ? <BookmarkCheck className="h-4 w-4" /> : <Bookmark className="h-4 w-4" />}
                            </button>
                          )}
                          <Link
                            to={`/job/${element._id}`}
                            state={{ from: `/job/getall?${searchParams.toString()}` }}
                            className="inline-flex items-center justify-center px-5 py-2.5 border border-transparent text-sm font-medium rounded-lg text-white bg-blue-600 hover:bg-blue-700 dark:bg-blue-500 dark:hover:bg-blue-600 transition-colors shadow-sm"
                          >
                            View details <ChevronRight className="ml-1 w-4 h-4" />
                          </Link>
                        </div>
                      </motion.article>
                    );
                  })}
                </motion.div>

                <Pagination page={page} pages={pages} onChange={setPage} className="mt-10" />
              </>
            )}
          </motion.div>
        </div>
      </div>

      {/* Mobile filters */}
      <Drawer open={filtersOpen} onClose={() => setFiltersOpen(false)} title="Filters" side="left">
        {filterControls}
      </Drawer>
    </section>
  );
};

export default Jobs;
