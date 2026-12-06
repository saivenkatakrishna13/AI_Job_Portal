import React, { useContext, useEffect, useMemo, useState } from "react";
import api from "../../utils/api";
import { Link, useSearchParams } from "react-router-dom";
import { Context } from "../../main";
import {
  Search,
  Filter,
  MapPin,
  DollarSign,
  Sparkles,
  Briefcase,
  ChevronRight,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { motion } from "framer-motion";
import { fadeIn, staggerContainer } from "../../utils/animations";
import useDebounce from "../../hooks/useDebounce";
import Drawer from "../ui/Drawer";
import Pagination from "../ui/Pagination";
import Skeleton from "../ui/Skeleton";

const PAGE_SIZE = 6;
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
  const [loading, setLoading] = useState(true);
  const { isAuthorized, user } = useContext(Context);

  // Landing-page hero (and category chips) link here with query params;
  // seed the filters from the URL so those links actually filter the list.
  const [searchParams] = useSearchParams();

  // Filter States
  const [search, setSearch] = useState(searchParams.get("search") || "");
  const [category, setCategory] = useState(searchParams.get("category") || "");
  const [location, setLocation] = useState(searchParams.get("location") || "");
  const [jobType, setJobType] = useState(searchParams.get("jobType") || "");
  const [experienceLevel, setExperienceLevel] = useState(
    searchParams.get("experienceLevel") || ""
  );

  // Presentation-only state (master prompt §8 F6): sort, paging, mobile filters.
  const [sort, setSort] = useState("newest");
  const [page, setPage] = useState(1);
  const [filtersOpen, setFiltersOpen] = useState(false);

  // Text inputs re-query on their own after a short pause; selects keep the
  // explicit "Apply Filters" button exactly as before.
  const debouncedSearch = useDebounce(search, 350);
  const debouncedLocation = useDebounce(location, 350);

  // Every distinct category present in the live job list. Keeps the dropdown
  // in sync with real data instead of a hard-coded (and stale) option list.
  const [allCategories, setAllCategories] = useState([]);

  // Always offer the category we were deep-linked to, even if it isn't in the
  // first page of results, so the select never silently resets to blank.
  const categoryOptions = useMemo(() => {
    const set = new Set(allCategories);
    if (category) set.add(category);
    return Array.from(set).sort();
  }, [allCategories, category]);

  const fetchJobs = async () => {
    setLoading(true);
    try {
      const queryParams = new URLSearchParams();
      if (search) queryParams.append("search", search);
      if (category) queryParams.append("category", category);
      if (location) queryParams.append("location", location);
      if (jobType) queryParams.append("jobType", jobType);
      if (experienceLevel) queryParams.append("experienceLevel", experienceLevel);

      const res = await api.get(`/job/getall?limit=100&${queryParams.toString()}`);
      setJobs(res.data.jobs || []);
    } catch (error) {
      console.log(error);
    } finally {
      setLoading(false);
    }
  };

  // Load the full category list once (independent of active filters) so the
  // dropdown reflects every category an employer has actually posted.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await api.get("/job/getall?limit=1000");
        if (cancelled) return;
        const counts = {};
        for (const job of res.data.jobs || []) {
          if (!job.category) continue;
          counts[job.category] = (counts[job.category] || 0) + 1;
        }
        setAllCategories(
          Object.entries(counts)
            .sort((a, b) => b[1] - a[1])
            .map(([name]) => name)
        );
      } catch (error) {
        // Non-fatal: dropdown just stays empty / deep-link only.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // Debounced text filters drive their own query (mounted run included).
  useEffect(() => {
    fetchJobs();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debouncedSearch, debouncedLocation]);

  const handleSearch = (e) => {
    e.preventDefault();
    fetchJobs();
  };

  // Any filter or sort change starts from the first page.
  useEffect(() => {
    setPage(1);
  }, [debouncedSearch, debouncedLocation, category, jobType, experienceLevel, sort]);

  const clearAll = () => {
    setSearch("");
    setCategory("");
    setLocation("");
    setJobType("");
    setExperienceLevel("");
    setPage(1);
  };

  const activeFilters = [
    search && { key: "search", label: `“${search}”`, clear: () => setSearch("") },
    category && { key: "category", label: category, clear: () => setCategory("") },
    location && { key: "location", label: location, clear: () => setLocation("") },
    jobType && { key: "jobType", label: jobType, clear: () => setJobType("") },
    experienceLevel && {
      key: "experienceLevel",
      label: (LEVELS.find(([value]) => value === experienceLevel) || [null, experienceLevel])[1],
      clear: () => setExperienceLevel(""),
    },
  ].filter(Boolean);

  const sortedJobs = useMemo(() => {
    const list = [...jobs];
    if (sort === "salary") {
      list.sort(
        (a, b) =>
          Number(b.fixedSalary || b.salaryTo || 0) -
          Number(a.fixedSalary || a.salaryTo || 0)
      );
    } else if (sort === "oldest") {
      list.sort((a, b) => new Date(a.createdAt || 0) - new Date(b.createdAt || 0));
    } else {
      list.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
    }
    return list;
  }, [jobs, sort]);

  const pages = Math.max(1, Math.ceil(sortedJobs.length / PAGE_SIZE));
  const pagedJobs = sortedJobs.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  const getMatchScore = (job) => {
    if (!user?.resumeAnalysis?.technicalSkills || !job.requiredSkills || job.requiredSkills.length === 0) {
      return null;
    }
    const userSkills = user.resumeAnalysis.technicalSkills.map((s) => s.toLowerCase());
    const jobSkills = job.requiredSkills.map((s) => s.toLowerCase());
    const matchCount = jobSkills.filter((s) => userSkills.includes(s)).length;
    return Math.round((matchCount / jobSkills.length) * 100);
  };

  // Shared between the desktop sidebar and the mobile Drawer so both stay in
  // sync with exactly the same controls.
  const filterControls = (
    <div className="space-y-6">
      <div>
        <label htmlFor="filter-category" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
          Category
        </label>
        <select
          id="filter-category"
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          className="w-full rounded-lg border-gray-300 dark:border-gray-600 bg-gray-50 dark:bg-gray-700 border px-3 py-2 text-sm text-gray-900 dark:text-white focus:ring-2 focus:ring-blue-500 transition-colors"
        >
          <option value="">All Categories</option>
          {categoryOptions.map((name) => (
            <option key={name} value={name}>{name}</option>
          ))}
        </select>
      </div>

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
          value={jobType}
          onChange={(e) => setJobType(e.target.value)}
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
          value={experienceLevel}
          onChange={(e) => setExperienceLevel(e.target.value)}
          className="w-full rounded-lg border-gray-300 dark:border-gray-600 bg-gray-50 dark:bg-gray-700 border px-3 py-2 text-sm text-gray-900 dark:text-white focus:ring-2 focus:ring-blue-500 transition-colors"
        >
          <option value="">Any Level</option>
          {LEVELS.map(([value, label]) => (
            <option key={value} value={value}>{label}</option>
          ))}
        </select>
      </div>

      <button
        onClick={fetchJobs}
        className="w-full bg-blue-50 dark:bg-blue-900/30 text-blue-700 dark:text-blue-400 hover:bg-blue-100 dark:hover:bg-blue-900/50 font-bold py-2 px-4 rounded-lg transition-colors border border-blue-200 dark:border-blue-800"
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
    <section className="min-h-screen bg-gray-50 dark:bg-gray-900 transition-colors duration-300 py-12 px-4 sm:px-6 lg:px-8 mt-16">
      <div className="max-w-7xl mx-auto">
        <motion.div
          variants={fadeIn("up")}
          initial="hidden"
          animate="show"
          className="text-center mb-10"
        >
          <h1 className="text-4xl font-extrabold text-gray-900 dark:text-white tracking-tight sm:text-5xl">
            Explore Opportunities
          </h1>
          <p className="mt-4 text-xl text-gray-500 dark:text-gray-400">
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
          <div className="flex shadow-md rounded-full bg-white dark:bg-gray-800 overflow-hidden border border-gray-200 dark:border-gray-700">
            <div className="relative flex-grow">
              <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                <Search className="h-5 w-5 text-gray-400 dark:text-gray-500" />
              </div>
              <input
                type="text"
                aria-label="Search jobs by title or keyword"
                placeholder="Search jobs by title or keyword..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="block w-full bg-white dark:bg-gray-800 pl-11 pr-3 py-4 border-transparent focus:ring-0 text-gray-900 dark:text-white placeholder-gray-500 dark:placeholder-gray-400 sm:text-lg"
              />
            </div>
            <button type="submit" className="bg-blue-600 hover:bg-blue-700 dark:bg-blue-500 dark:hover:bg-blue-600 text-white font-bold py-4 px-8 transition-colors">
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
              {loading ? "Searching…" : `${sortedJobs.length} ${sortedJobs.length === 1 ? "role" : "roles"}`}
            </p>
            <label htmlFor="job-sort" className="sr-only">Sort jobs</label>
            <select
              id="job-sort"
              value={sort}
              onChange={(e) => setSort(e.target.value)}
              className="rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 px-3 py-2 text-sm text-gray-700 dark:text-gray-200"
            >
              <option value="newest">Newest first</option>
              <option value="oldest">Oldest first</option>
              <option value="salary">Highest salary</option>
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
            <div className="bg-white dark:bg-gray-800 p-6 rounded-2xl shadow-sm border border-gray-100 dark:border-gray-700 sticky top-24 transition-colors duration-300">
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
            {loading ? (
              <div className="grid grid-cols-1 gap-6" aria-busy="true" aria-label="Loading jobs">
                {Array.from({ length: 3 }).map((_, index) => (
                  <div key={index} className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-100 dark:border-gray-700 p-6 space-y-4">
                    <Skeleton className="h-6 w-2/3" />
                    <Skeleton className="h-4 w-1/2" />
                    <div className="flex gap-2">
                      <Skeleton className="h-6 w-16 rounded-md" />
                      <Skeleton className="h-6 w-20 rounded-md" />
                    </div>
                  </div>
                ))}
              </div>
            ) : jobs.length === 0 ? (
              <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-sm border border-gray-100 dark:border-gray-700 p-12 text-center transition-colors">
                <Briefcase className="mx-auto h-12 w-12 text-gray-400 dark:text-gray-500 mb-4" />
                <h3 className="text-lg font-medium text-gray-900 dark:text-white mb-2">No jobs found</h3>
                <p className="text-gray-500 dark:text-gray-400">Try adjusting your search or filters to find what you're looking for.</p>
                <button onClick={clearAll} className="mt-6 text-blue-600 dark:text-blue-400 font-medium hover:underline">
                  Clear all filters
                </button>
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
                    const matchScore = getMatchScore(element);
                    return (
                      <motion.article
                        variants={fadeIn("up")}
                        className="bg-white dark:bg-gray-800 rounded-2xl shadow-sm hover:shadow-md transition-all duration-300 border border-gray-100 dark:border-gray-700 p-6 flex flex-col md:flex-row md:items-center justify-between group relative overflow-hidden"
                        key={element._id}
                      >
                        <div className="flex-grow">
                          <div className="flex justify-between items-start mb-2">
                            <h3 className="text-xl font-bold text-gray-900 dark:text-white group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors">{element.title}</h3>
                            {user?.role === "Job Seeker" && matchScore !== null && (
                              <span className="hidden md:inline-flex items-center px-3 py-1 rounded-full text-xs font-bold bg-green-50 dark:bg-green-900/30 text-green-700 dark:text-green-400 border border-green-200 dark:border-green-800 shadow-sm transition-colors">
                                <Sparkles className="h-3 w-3 mr-1 text-green-500 dark:text-green-400" />
                                {matchScore}% Match
                              </span>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-y-2 text-sm text-gray-600 dark:text-gray-300 mb-4">
                            <span className="font-semibold text-gray-800 dark:text-gray-200 mr-4">Company Name</span>
                            <span className="flex items-center mr-4"><MapPin className="w-4 h-4 mr-1 text-gray-400 dark:text-gray-500" />{element.city}, {element.country}</span>
                            {element.fixedSalary ? (
                              <span className="flex items-center mr-4"><DollarSign className="w-4 h-4 mr-1 text-gray-400 dark:text-gray-500" />{element.fixedSalary}</span>
                            ) : element.salaryFrom && element.salaryTo ? (
                              <span className="flex items-center mr-4"><DollarSign className="w-4 h-4 mr-1 text-gray-400 dark:text-gray-500" />{element.salaryFrom} - {element.salaryTo}</span>
                            ) : null}
                            <span className="bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300 px-2 py-0.5 rounded text-xs transition-colors">{element.jobType || "Full-time"}</span>
                            <span className="bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300 px-2 py-0.5 rounded text-xs ml-2 transition-colors">{element.experienceLevel || "Mid Level"}</span>
                          </div>

                          <div className="flex flex-wrap gap-2 mt-4">
                            {element.requiredSkills && element.requiredSkills.map((skill, index) => (
                              <span key={index} className="px-2 py-1 bg-blue-50 dark:bg-blue-900/30 text-blue-700 dark:text-blue-400 text-xs font-medium rounded-md border border-blue-100 dark:border-blue-800 transition-colors">
                                {skill}
                              </span>
                            ))}
                          </div>
                        </div>

                        <div className="mt-6 md:mt-0 md:ml-6 flex-shrink-0 flex items-center justify-between">
                          {user?.role === "Job Seeker" && matchScore !== null && (
                            <span className="md:hidden inline-flex items-center px-3 py-1 rounded-full text-xs font-bold bg-green-50 dark:bg-green-900/30 text-green-700 dark:text-green-400 border border-green-200 dark:border-green-800 transition-colors">
                              <Sparkles className="h-3 w-3 mr-1" />
                              {matchScore}% Match
                            </span>
                          )}
                          <Link
                            to={`/job/${element._id}`}
                            className="inline-flex items-center justify-center px-5 py-2.5 border border-transparent text-sm font-medium rounded-lg text-white bg-blue-600 hover:bg-blue-700 dark:bg-blue-500 dark:hover:bg-blue-600 transition-colors shadow-sm ml-auto"
                          >
                            View Details <ChevronRight className="ml-1 w-4 h-4" />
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
