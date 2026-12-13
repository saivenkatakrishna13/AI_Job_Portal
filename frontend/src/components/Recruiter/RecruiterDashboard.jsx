import React, { useContext, useEffect, useState } from "react";
import { Context } from "../../main";
import api from "../../utils/api";
import toast from "react-hot-toast";
import { 
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip as RechartsTooltip, ResponsiveContainer,
  LineChart, Line
} from "recharts";
import { Briefcase, Users, CheckSquare, Clock } from "lucide-react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { fadeIn, staggerContainer } from "../../utils/animations";
import CountUp from "../ui/CountUp";
import UpcomingInterviews from "../Interview/UpcomingInterviews";
import WorkspaceHeader from "../ui/WorkspaceHeader";

const RecruiterDashboard = () => {
  const { user } = useContext(Context);
  const [jobs, setJobs] = useState([]);
  const [applications, setApplications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    const fetchData = async () => {
      setLoading(true);
      setLoadError("");
      try {
        const [jobsRes, appsRes] = await Promise.all([
          api.get("/job/getmyjobs"),
          api.get("/application/employer/getall")
        ]);
        
        setJobs(jobsRes.data.myJobs || []);
        setApplications(appsRes.data.applications || []);
      } catch (error) {
        // Numbers are only shown after a successful response. Until then the
        // page shows an error and a retry, never a made-up zero.
        setLoadError(error.response?.data?.message || "Failed to load dashboard data");
      } finally {
        setLoading(false);
      }
    };
    fetchData();
  }, [reloadKey]);

  // Compute analytics from fetched data. A draft is not open, and a job past
  // its deadline is not open either.
  const totalJobs = jobs.length;
  const isOpen = (job) => {
    const status = job.status || (job.expired ? "Closed" : "Published");
    const pastDeadline = job.deadline && new Date(job.deadline) < new Date();
    return status === "Published" && !job.expired && !pastDeadline;
  };
  const activeJobs = jobs.filter(isOpen).length;
  const draftJobs = jobs.filter((job) => (job.status || "Published") === "Draft").length;
  const totalApps = applications.length;

  const statusCounts = applications.reduce((acc, app) => {
    const status = app.status || "Applied";
    acc[status] = (acc[status] || 0) + 1;
    return acc;
  }, { "Applied": 0, "Under Review": 0, "Shortlisted": 0, "Interview": 0, "Selected": 0, "Rejected": 0, "Withdrawn": 0 });

  // The recruiter's real queue: applications nobody has looked at yet.
  const reviewQueue = applications
    .filter((app) => (app.status || "Applied") === "Applied")
    .slice(0, 5);

  // Real application volume for the last 7 days, bucketed from each
  // application's stored createdAt (oldest first, so the line reads left to
  // right). Days with no applications legitimately show 0.
  const applicationsOverTime = (() => {
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);

    const buckets = [];
    for (let offset = 6; offset >= 0; offset -= 1) {
      const day = new Date(startOfToday);
      day.setDate(startOfToday.getDate() - offset);
      buckets.push({
        key: day.getTime(),
        name: day.toLocaleDateString(undefined, { weekday: 'short' }),
        apps: 0,
      });
    }

    applications.forEach((app) => {
      if (!app.createdAt) return;
      const created = new Date(app.createdAt);
      created.setHours(0, 0, 0, 0);
      const bucket = buckets.find((entry) => entry.key === created.getTime());
      if (bucket) bucket.apps += 1;
    });

    return buckets.map(({ name, apps }) => ({ name, apps }));
  })();

  // Real AI match score distribution (only for applications that have been scored)
  const scoreDistribution = [
    { range: '0-50%', count: 0 },
    { range: '51-70%', count: 0 },
    { range: '71-85%', count: 0 },
    { range: '86-100%', count: 0 },
  ];

  applications.forEach(app => {
    // One contract: the stored coverage snapshot.
    const score = app.match?.percent ?? app.aiMatchScore;
    if (score == null || app.match?.status === "no-requirements") return;
    if (score <= 50) scoreDistribution[0].count++;
    else if (score <= 70) scoreDistribution[1].count++;
    else if (score <= 85) scoreDistribution[2].count++;
    else scoreDistribution[3].count++;
  });

  const scoredCount = applications.filter(
    (app) => (app.match?.percent ?? app.aiMatchScore) != null && app.match?.status !== "no-requirements"
  ).length;

  // The date the 7-day window starts, shown next to the chart.
  const windowStart = new Date();
  windowStart.setDate(windowStart.getDate() - 6);

  if (loading) {
    return (
      <div className="min-h-screen bg-[var(--cb-bg)] flex justify-center items-center transition-colors duration-300">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 dark:border-blue-400"></div>
      </div>
    );
  }

  if (loadError) {
    return (
      <section className="min-h-screen bg-[var(--cb-bg)] py-12 px-4 sm:px-6 lg:px-8 mt-16 transition-colors duration-300">
        <div role="alert" className="max-w-xl mx-auto text-center py-16 bg-[var(--cb-surface)] rounded-2xl shadow-sm border border-red-200 dark:border-red-800">
          <h1 className="text-xl font-bold text-red-700 dark:text-red-400">Could not load the dashboard</h1>
          <p className="mt-2 text-sm text-[var(--cb-text-muted)]">{loadError}</p>
          <button
            onClick={() => setReloadKey((key) => key + 1)}
            className="mt-6 inline-flex items-center px-5 py-2.5 rounded-lg text-sm font-bold text-white bg-[var(--cb-brand-500)] hover:bg-[var(--cb-brand-600)] transition-colors"
          >
            Try again
          </button>
        </div>
      </section>
    );
  }

  return (
    <section className="min-h-screen bg-[var(--cb-bg)] py-10 px-4 sm:px-6 lg:px-8 mt-16 transition-colors duration-300">
      <div className="max-w-7xl mx-auto">
        <WorkspaceHeader
          eyebrow="Employer workspace"
          title={`Welcome back, ${user?.name?.split(" ")[0] || "there"}`}
          description="Review new applicants first, then move each one through the stages. Interviews you scheduled appear below."
          actions={
            <>
              <Link
                to="/job/post"
                className="inline-flex items-center rounded-lg bg-[var(--cb-brand-500)] px-4 py-2.5 text-sm font-bold text-white hover:bg-[var(--cb-brand-600)]"
              >
                Post a job
              </Link>
              <Link
                to="/job/me"
                className="inline-flex items-center rounded-lg border border-[var(--cb-border)] px-4 py-2.5 text-sm font-semibold text-[var(--cb-text)] hover:bg-[var(--cb-surface-sunken)]"
              >
                My jobs
              </Link>
              <Link
                to="/applications/me"
                className="inline-flex items-center rounded-lg border border-[var(--cb-border)] px-4 py-2.5 text-sm font-semibold text-[var(--cb-text)] hover:bg-[var(--cb-surface-sunken)]"
              >
                All applicants
              </Link>
            </>
          }
        />

        {/* KPI Cards */}
        <motion.div 
          variants={staggerContainer(0.1)}
          initial="hidden"
          animate="show"
          className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 mb-8"
        >
          <motion.div variants={fadeIn("up")} className="bg-[var(--cb-surface)] overflow-hidden shadow-sm rounded-2xl border border-[var(--cb-border)] flex items-center p-6 hover:shadow-md transition-all duration-300">
            <div className="p-3 rounded-xl bg-slate-100 dark:bg-slate-900/40 text-slate-600 dark:text-slate-400 mr-5">
              <Briefcase size={28} />
            </div>
            <div>
              <p className="text-sm font-medium leading-tight text-[var(--cb-text-muted)]">Jobs posted</p>
              <p className="text-3xl font-bold tabular-nums text-[var(--cb-text)]"><CountUp value={totalJobs} /></p>
              {draftJobs > 0 && (
                <p className="text-xs text-[var(--cb-text-muted)]">{draftJobs} draft{draftJobs === 1 ? "" : "s"}</p>
              )}
            </div>
          </motion.div>

          <motion.div variants={fadeIn("up")} className="bg-[var(--cb-surface)] overflow-hidden shadow-sm rounded-2xl border border-[var(--cb-border)] flex items-center p-6 hover:shadow-md transition-all duration-300">
            <div className="p-3 rounded-xl bg-[var(--cb-brand-500)]/10 text-[var(--cb-brand-500)] mr-5">
              <Briefcase size={28} />
            </div>
            <div>
              <p className="text-sm font-medium leading-tight text-[var(--cb-text-muted)]">Active jobs</p>
              <p className="text-3xl font-bold tabular-nums text-[var(--cb-text)]"><CountUp value={activeJobs} /></p>
            </div>
          </motion.div>
          
          <motion.div variants={fadeIn("up")} className="bg-[var(--cb-surface)] overflow-hidden shadow-sm rounded-2xl border border-[var(--cb-border)] flex items-center p-6 hover:shadow-md transition-all duration-300">
            <div className="p-3 rounded-xl bg-indigo-50 dark:bg-indigo-900/30 text-indigo-600 dark:text-indigo-400 mr-5">
              <Users size={28} />
            </div>
            <div>
              <p className="text-sm font-medium leading-tight text-[var(--cb-text-muted)]">Applications</p>
              <p className="text-3xl font-bold tabular-nums text-[var(--cb-text)]"><CountUp value={totalApps} /></p>
            </div>
          </motion.div>

          <motion.div variants={fadeIn("up")} className="bg-[var(--cb-surface)] overflow-hidden shadow-sm rounded-2xl border border-[var(--cb-border)] flex items-center p-6 hover:shadow-md transition-all duration-300">
            <div className="p-3 rounded-xl bg-yellow-50 dark:bg-yellow-900/30 text-yellow-600 dark:text-yellow-400 mr-5">
              <Clock size={28} />
            </div>
            <div>
              <p className="break-words text-sm font-medium leading-snug text-[var(--cb-text-muted)]">Waiting for review</p>
              <p className="text-3xl font-bold tabular-nums text-[var(--cb-text)]">
                <CountUp value={statusCounts["Applied"] || 0} />
              </p>
              <p className="text-xs text-[var(--cb-text-muted)]">New applicants, not yet reviewed</p>
            </div>
          </motion.div>

          <motion.div variants={fadeIn("up")} className="bg-[var(--cb-surface)] overflow-hidden shadow-sm rounded-2xl border border-[var(--cb-border)] flex items-center p-6 hover:shadow-md transition-all duration-300">
            <div className="p-3 rounded-xl bg-green-50 dark:bg-green-900/30 text-green-600 dark:text-green-400 mr-5">
              <CheckSquare size={28} />
            </div>
            <div>
              <p className="text-sm font-medium leading-tight text-[var(--cb-text-muted)]">Selected</p>
              <p className="text-3xl font-bold tabular-nums text-[var(--cb-text)]"><CountUp value={statusCounts["Selected"] || 0} /></p>
              <p className="text-xs text-[var(--cb-text-muted)]">Offer stage, not a confirmed hire</p>
            </div>
          </motion.div>
        </motion.div>

        <UpcomingInterviews role="employer" className="mb-8" />

        {/* The actual queue, when there is one. Charts come after the work. */}
        {reviewQueue.length > 0 && (
          <motion.div
            variants={fadeIn("up")}
            initial="hidden"
            animate="show"
            className="mb-8 rounded-2xl border border-blue-200 bg-[var(--cb-surface)] p-6 shadow-sm dark:border-blue-800 dark:bg-gray-800"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg font-bold text-[var(--cb-text)]">
                Waiting for review ({statusCounts["Applied"] || 0})
              </h2>
              <Link to="/applications/me" className="text-sm font-medium text-[var(--cb-brand-500)] hover:underline dark:text-blue-400">
                Open all applicants
              </Link>
            </div>
            <ul className="mt-4 divide-y divide-gray-100 dark:divide-gray-700">
              {reviewQueue.map((app) => {
                const jobId = typeof app.jobId === "object" ? app.jobId?._id : app.jobId;
                return (
                  <li key={app._id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[var(--cb-text)]">{app.name}</p>
                      <p className="text-xs text-[var(--cb-text-muted)]">
                        {app.jobId?.title || app.jobTitle || "Job"}
                        {app.createdAt ? ` · applied ${new Date(app.createdAt).toLocaleDateString()}` : ""}
                      </p>
                    </div>
                    <Link
                      to={jobId ? `/applications/me?jobId=${jobId}` : "/applications/me"}
                      className="rounded-lg bg-[var(--cb-brand-500)] px-3 py-1.5 text-xs font-bold text-white hover:bg-[var(--cb-brand-600)]"
                    >
                      Review applicant
                    </Link>
                  </li>
                );
              })}
            </ul>
          </motion.div>
        )}

        {/* Charts Section */}
        <motion.div 
          variants={staggerContainer(0.2)}
          initial="hidden"
          animate="show"
          className="grid grid-cols-1 lg:grid-cols-2 gap-8 mb-8"
        >
          {/* Line Chart */}
          <motion.div variants={fadeIn("right")} className="bg-[var(--cb-surface)] rounded-2xl shadow-sm border border-[var(--cb-border)] p-6 transition-colors duration-300">
            <h3 className="text-lg font-bold text-[var(--cb-text)]">Applications Over Time</h3>
            <p className="mt-1 mb-6 text-xs text-[var(--cb-text-muted)]">
              Last 7 days: {windowStart.toLocaleDateString()} – {new Date().toLocaleDateString()}
            </p>
            {applications.length === 0 ? (
              <div className="h-72 w-full flex flex-col items-center justify-center text-center rounded-lg border border-dashed border-[var(--cb-border)]">
                <p className="text-sm font-medium text-[var(--cb-text)]">No applications in this period</p>
                <p className="mt-1 text-xs text-[var(--cb-text-muted)]">The chart fills in when candidates apply.</p>
              </div>
            ) : (
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={applicationsOverTime} margin={{ top: 5, right: 20, bottom: 5, left: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f3f4f6" strokeOpacity={0.1} />
                  <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fill: '#6b7280' }} />
                  <YAxis axisLine={false} tickLine={false} tick={{ fill: '#6b7280' }} allowDecimals={false} />
                  <RechartsTooltip 
                    contentStyle={{ borderRadius: '8px', border: 'none', boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.1)', backgroundColor: '#1f2937', color: '#fff' }}
                  />
                  <Line type="monotone" dataKey="apps" stroke="#3b82f6" strokeWidth={3} dot={{ r: 4, strokeWidth: 2, stroke: '#3b82f6', fill: '#1f2937' }} activeDot={{ r: 6 }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
            )}
          </motion.div>

          {/* Bar Chart */}
          <motion.div variants={fadeIn("left")} className="bg-[var(--cb-surface)] rounded-2xl shadow-sm border border-[var(--cb-border)] p-6 transition-colors duration-300">
            <h3 className="text-lg font-bold text-[var(--cb-text)]">Match Score Distribution</h3>
            <p className="mt-1 mb-6 text-xs text-[var(--cb-text-muted)]">
              {scoredCount} of {totalApps} {totalApps === 1 ? "application has" : "applications have"} an AI match score.
            </p>
            {scoredCount === 0 ? (
              <div className="h-72 w-full flex flex-col items-center justify-center text-center rounded-lg border border-dashed border-[var(--cb-border)]">
                <p className="text-sm font-medium text-[var(--cb-text)]">No scored applications yet</p>
                <p className="mt-1 text-xs text-[var(--cb-text-muted)]">Scores appear after a candidate applies with an analysed résumé.</p>
              </div>
            ) : (
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={scoreDistribution} margin={{ top: 5, right: 20, bottom: 5, left: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f3f4f6" strokeOpacity={0.1} />
                  <XAxis dataKey="range" axisLine={false} tickLine={false} tick={{ fill: '#6b7280' }} />
                  <YAxis axisLine={false} tickLine={false} tick={{ fill: '#6b7280' }} allowDecimals={false} />
                  <RechartsTooltip 
                    contentStyle={{ borderRadius: '8px', border: 'none', boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.1)', backgroundColor: '#1f2937', color: '#fff' }}
                    cursor={{ fill: 'rgba(243, 244, 246, 0.1)' }}
                  />
                  <Bar dataKey="count" fill="#6366f1" radius={[4, 4, 0, 0]} barSize={40} />
                </BarChart>
              </ResponsiveContainer>
            </div>
            )}
          </motion.div>
        </motion.div>

        {/* Recent Activity Table */}
        <motion.div 
          variants={fadeIn("up")}
          initial="hidden"
          animate="show"
          className="bg-[var(--cb-surface)] rounded-2xl shadow-sm border border-[var(--cb-border)] overflow-hidden transition-colors duration-300"
        >
          <div className="px-6 py-5 border-b border-[var(--cb-border)] bg-[var(--cb-bg)]/50 flex justify-between items-center transition-colors">
            <h3 className="text-lg font-bold text-[var(--cb-text)]">Recent Applications</h3>
            <Link to="/applications/me" className="text-sm font-medium text-[var(--cb-brand-500)] hover:text-blue-500 dark:hover:text-blue-300">View all applications</Link>
          </div>
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200 dark:divide-gray-700">
              <thead className="bg-[var(--cb-surface-sunken)] transition-colors">
                <tr>
                  <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-[var(--cb-text-muted)] uppercase tracking-wider">Candidate</th>
                  <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-[var(--cb-text-muted)] uppercase tracking-wider">Job Applied</th>
                  <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-[var(--cb-text-muted)] uppercase tracking-wider">AI Match</th>
                  <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-[var(--cb-text-muted)] uppercase tracking-wider">Skills</th>
                  <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-[var(--cb-text-muted)] uppercase tracking-wider">Status</th>
                </tr>
              </thead>
              <tbody className="bg-[var(--cb-surface)] divide-y divide-gray-200 dark:divide-gray-700 transition-colors">
                {applications.slice(0, 8).map((app) => (
                  <tr key={app._id} className="hover:bg-[var(--cb-surface-sunken)]/50 transition-colors">
                    <td className="px-6 py-4 whitespace-nowrap">
                      <Link
                        to={(() => {
                          const jobId = typeof app.jobId === "object" ? app.jobId?._id : app.jobId;
                          return jobId ? `/applications/me?jobId=${jobId}` : "/applications/me";
                        })()}
                        className="text-sm font-semibold text-gray-900 hover:text-[var(--cb-brand-500)] hover:underline dark:text-white dark:hover:text-blue-400"
                      >
                        {app.name}
                      </Link>
                      <div className="text-xs text-[var(--cb-text-muted)]">{app.email}</div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="text-sm text-[var(--cb-text)]">{app.jobId?.title || "—"}</div>
                      <div className="text-xs text-[var(--cb-text-faint)]">{app.jobId?.location || ""}</div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      {app.match?.status === "scored" ? (
                        <span className="inline-flex flex-col text-xs font-semibold text-gray-800 dark:text-gray-200">
                          <span className="tabular-nums">{app.match.matchedCount}/{app.match.requiredCount} skills</span>
                          <span className="text-[var(--cb-text-muted)]">{app.match.percent}%</span>
                        </span>
                      ) : (
                        <span className="text-xs italic text-[var(--cb-text-faint)]">
                          {app.match?.status === "no-requirements" ? "No skills listed" : "No analysis recorded"}
                        </span>
                      )}
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex flex-col gap-1">
                        {app.matchingSkills?.slice(0,2).map((s, i) => (
                          <span key={i} className="inline-flex items-center px-1.5 py-0.5 rounded text-xs font-medium bg-green-50 dark:bg-green-900/20 text-green-700 dark:text-green-400">✓ {s}</span>
                        ))}
                        {app.missingSkills?.slice(0,1).map((s, i) => (
                          <span key={i} className="inline-flex items-center px-1.5 py-0.5 rounded text-xs font-medium bg-red-50 dark:bg-red-900/20 text-red-700 dark:text-red-400">✗ {s}</span>
                        ))}
                        {!app.matchingSkills?.length && <span className="text-xs text-[var(--cb-text-faint)]">—</span>}
                      </div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <span className={`px-2 inline-flex text-xs leading-5 font-semibold rounded-full $                        app.status === 'Selected'    ? 'bg-green-100 dark:bg-green-900/40 text-green-800 dark:text-green-400'
                        : app.status === 'Withdrawn' ? 'bg-[var(--cb-surface-sunken)] text-[var(--cb-text)]'
                        : app.status === 'Rejected'  ? 'bg-red-100 dark:bg-red-900/40 text-red-800 dark:text-red-400'
                        : app.status === 'Interview' ? 'bg-indigo-100 dark:bg-indigo-900/40 text-indigo-800 dark:text-indigo-400'
                        : app.status === 'Shortlisted' ? 'bg-purple-100 dark:bg-purple-900/40 text-purple-800 dark:text-purple-400'
                        : 'bg-blue-100 dark:bg-blue-900/40 text-blue-800 dark:text-blue-400'
                      }`}>
                        {app.status || "Applied"}
                      </span>
                    </td>
                  </tr>
                ))}
                {applications.length === 0 && (
                  <tr>
                    <td colSpan="5" className="px-6 py-10 text-center text-sm text-[var(--cb-text-muted)]">
                      No applications received yet. <Link to="/job/post" className="text-[var(--cb-brand-500)] hover:underline">Post a job</Link> to start receiving candidates.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </motion.div>
      </div>
    </section>
  );
};

export default RecruiterDashboard;
