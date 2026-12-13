import React, { useContext, useEffect, useState } from "react";
import { Link, useParams, useNavigate, useLocation } from "react-router-dom";
import api from "../../utils/api";
import { Context } from "../../main";
import { Sparkles, CheckCircle, XCircle, AlertCircle, RefreshCw, Briefcase, MapPin, Banknote, Lightbulb, Bookmark, BookmarkCheck, CalendarClock, Target, MessageSquare, ChevronRight, Copy, Check, FileText } from "lucide-react";
import toast from "react-hot-toast";
import { motion } from "framer-motion";
import { fadeIn } from "../../utils/animations";
import { useRecentlyViewed } from "../../hooks/useRecentlyViewed";
import Modal from "../ui/Modal";
import { MatchMeter } from "../ui/MatchMeter";
import InterviewCard from "../Interview/InterviewCard";
import { formatSalary, formatDeadline, formatDate } from "../../utils/format";

// The apply dialog shows the real résumé and contact details that will be sent,
// lets the candidate change them, and keeps the cover letter optional. Nothing
// is prefilled with invented text.
function ApplyDialog({ open, onClose, job, user, onSubmitted }) {
  const [name, setName] = useState(user?.name || "");
  const [email, setEmail] = useState(user?.email || "");
  const [phone, setPhone] = useState(user?.phone ? String(user.phone) : "");
  const [address, setAddress] = useState("");
  const [coverLetter, setCoverLetter] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) return;
    setName(user?.name || "");
    setEmail(user?.email || "");
    setPhone(user?.phone ? String(user.phone) : "");
    setAddress("");
    setCoverLetter("");
    setError("");
  }, [open, user]);

  const resumeUrl = user?.resume?.url || "";

  const submit = async (event) => {
    event.preventDefault();
    if (!name.trim() || !email.trim() || !phone.trim()) {
      setError("Add your name, email and phone number so the employer can reach you.");
      return;
    }
    setSubmitting(true);
    setError("");
    try {
      const { data } = await api.post("/application/post", {
        jobId: job._id,
        name: name.trim(),
        email: email.trim(),
        phone: phone.trim(),
        address: address.trim(),
        coverLetter: coverLetter.trim(),
      });
      toast.success(data.message || "Application submitted.");
      onSubmitted(data.application);
      onClose();
    } catch (err) {
      // The dialog stays open with the typed values, so a retry costs nothing.
      setError(err.response?.data?.message || "The application could not be sent. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal isOpen={open} onClose={onClose} title={`Apply: ${job.title || "this job"}`}>
      <form onSubmit={submit} className="space-y-5">
        <div className="rounded-xl border border-[var(--cb-border)] bg-[var(--cb-surface-sunken)] p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-[var(--cb-text-muted)]">Résumé you are sending</p>
          {resumeUrl ? (
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
              <p className="flex items-center gap-2 text-sm font-medium text-[var(--cb-text)]">
                <FileText size={16} /> Your profile PDF résumé
              </p>
              <a
                href={resumeUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="text-sm font-semibold text-[var(--cb-brand-500)] hover:underline"
              >
                Open to check
              </a>
            </div>
          ) : (
            <div className="mt-2 text-sm text-[var(--cb-text-muted)]">
              <p>No résumé on your profile yet.</p>
              <Link to="/candidate/dashboard" className="mt-1 inline-block font-semibold text-[var(--cb-brand-500)] hover:underline">
                Upload a PDF résumé
              </Link>
            </div>
          )}
          <Link to="/candidate/dashboard" className="mt-2 inline-block text-xs font-medium text-[var(--cb-text-muted)] hover:underline">
            Replace the file on your profile
          </Link>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <label className="text-sm">
            <span className="mb-1 block font-medium text-[var(--cb-text)]">Full name</span>
            <input value={name} onChange={(event) => setName(event.target.value)} className="w-full rounded-lg border border-[var(--cb-border)] bg-[var(--cb-surface)] px-3 py-2 text-[var(--cb-text)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--cb-brand-500)]" required />
          </label>
          <label className="text-sm">
            <span className="mb-1 block font-medium text-[var(--cb-text)]">Email</span>
            <input type="email" value={email} onChange={(event) => setEmail(event.target.value)} className="w-full rounded-lg border border-[var(--cb-border)] bg-[var(--cb-surface)] px-3 py-2 text-[var(--cb-text)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--cb-brand-500)]" required />
          </label>
          <label className="text-sm">
            <span className="mb-1 block font-medium text-[var(--cb-text)]">Phone</span>
            <input value={phone} onChange={(event) => setPhone(event.target.value)} className="w-full rounded-lg border border-[var(--cb-border)] bg-[var(--cb-surface)] px-3 py-2 text-[var(--cb-text)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--cb-brand-500)]" required />
          </label>
          <label className="text-sm">
            <span className="mb-1 block font-medium text-[var(--cb-text)]">Address <span className="font-normal text-[var(--cb-text-muted)]">(optional)</span></span>
            <input value={address} onChange={(event) => setAddress(event.target.value)} className="w-full rounded-lg border border-[var(--cb-border)] bg-[var(--cb-surface)] px-3 py-2 text-[var(--cb-text)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--cb-brand-500)]" />
          </label>
        </div>

        <label className="block text-sm">
          <span className="mb-1 block font-medium text-[var(--cb-text)]">
            Cover letter <span className="font-normal text-[var(--cb-text-muted)]">(optional)</span>
          </span>
          <textarea
            rows={5}
            value={coverLetter}
            onChange={(event) => setCoverLetter(event.target.value)}
            placeholder="Why this role suits you. Leave empty to send the application without one."
            className="w-full rounded-lg border border-[var(--cb-border)] bg-[var(--cb-surface)] px-3 py-2 text-[var(--cb-text)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--cb-brand-500)]"
          />
        </label>

        <p className="text-xs text-[var(--cb-text-muted)]">
          One application per job. After you send it you can withdraw it, but you cannot apply twice to the same job.
        </p>

        {error && (
          <p role="alert" className="rounded-lg border border-[var(--cb-danger)]/40 bg-[var(--cb-danger)]/10 px-3 py-2 text-sm text-[var(--cb-danger)]">
            {error}
          </p>
        )}

        <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <button type="button" onClick={onClose} className="rounded-lg border border-[var(--cb-border)] px-4 py-2.5 text-sm font-semibold text-[var(--cb-text)] hover:bg-[var(--cb-surface-sunken)]">
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting || !resumeUrl}
            className="rounded-lg bg-[var(--cb-brand-500)] px-5 py-2.5 text-sm font-bold text-white hover:bg-[var(--cb-brand-600)] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {submitting ? "Sending…" : "Send application"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

const JobDetails = () => {
  const { id } = useParams();
  const [job, setJob] = useState({});
  // Coverage comes with the job response: one contract, no extra AI call.
  const [match, setMatch] = useState(null);
  // This candidate's own application for this job, if any.
  const [application, setApplication] = useState(null);
  const [applyOpen, setApplyOpen] = useState(false);
  // Saved-job toggle (Part C Phase 9): server is the source of truth via GET /job/saved.
  const [isSaved, setIsSaved] = useState(false);
  const [saveLoading, setSaveLoading] = useState(false);
  // Skill-gap + interview-question panels, fetched on demand (never auto:
  // each is a real AI call).
  const [skillGap, setSkillGap] = useState(null);
  const [loadingGap, setLoadingGap] = useState(false);
  const [gapError, setGapError] = useState("");
  const [questions, setQuestions] = useState(null);
  const [loadingQuestions, setLoadingQuestions] = useState(false);
  const [questionsError, setQuestionsError] = useState("");
  // F7 affordances: share link + related roles (presentation only, no new API).
  const [copied, setCopied] = useState(false);
  const [similarJobs, setSimilarJobs] = useState([]);
  // A withdrawn application must be visible, not silently hidden.

  const navigateTo = useNavigate();

  const { isAuthorized, user } = useContext(Context);
  const location = useLocation();
  const { add: addRecentlyViewed } = useRecentlyViewed();
  // A job is closed when it is marked closed, expired, or past its deadline.
  const isClosed =
    job.isAcceptingApplications === false ||
    job.expired ||
    job.status === "Closed" ||
    Boolean(job.deadline && new Date(job.deadline) < new Date());

  const hasApplied = Boolean(application && application.status !== "Withdrawn");
  const hasWithdrawn = application?.status === "Withdrawn";

  const scrollToInterviewPrep = () => {
    document.getElementById("interview-prep")?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  // Links from the application tracker use /job/:id#interview-prep.
  useEffect(() => {
    if (location.hash === "#interview-prep" && job._id) {
      const timer = setTimeout(scrollToInterviewPrep, 400);
      return () => clearTimeout(timer);
    }
  }, [location.hash, job._id]);

  useEffect(() => {
    api
      .get(`/job/${id}`)
      .then((res) => {
        setJob(res.data.job);
        setMatch(res.data.job.match || null);
        addRecentlyViewed(res.data.job);
        // Related roles reuse the existing list endpoint; a failure just hides
        // the row instead of breaking the page.
        api
          .get("/job/getall?limit=100")
          .then((listRes) => {
            const related = (listRes.data.jobs || []).filter(
              (candidate) =>
                candidate._id !== res.data.job._id &&
                candidate.category === res.data.job.category
            );
            setSimilarJobs(related.slice(0, 3));
          })
          .catch(() => {});
      })
      .catch((error) => {
        navigateTo("/notfound");
      });

    // Check if user has already applied
    if (user?.role === "Job Seeker") {
      api
        .get("/application/jobseeker/getall")
        .then((res) => {
          // jobId is a populated object normally, but it can be null when the
          // employer has deleted the job — that must not crash the page.
          const mine = (res.data.applications || []).find(
            (app) => app.jobId?._id === id || app.jobId === id
          );
          setApplication(mine || null);
        })
        .catch(() => {});

      // Saved state comes from the server so a reload keeps the bookmark.
      api
        .get("/job/saved")
        .then((res) => {
          setIsSaved((res.data.jobs || []).some((j) => j._id === id));
        })
        .catch(() => {});
    }
  }, [id, navigateTo, user]);


  const toggleSave = async () => {
    if (!isAuthorized) {
      navigateTo("/login");
      return;
    }
    if (saveLoading) return;
    setSaveLoading(true);
    try {
      if (isSaved) {
        await api.delete(`/job/save/${id}`);
        setIsSaved(false);
        toast.success("Job removed from saved jobs.");
      } else {
        await api.post(`/job/save/${id}`);
        setIsSaved(true);
        toast.success("Job saved to your list.");
      }
    } catch (error) {
      toast.error(error.response?.data?.message || "Could not update saved job.");
    } finally {
      setSaveLoading(false);
    }
  };

  const analyzeSkillGap = async () => {
    if (!user?.resumeText) {
      toast.error("Please upload your resume in the Dashboard first to analyze the skill gap.");
      return;
    }
    setLoadingGap(true);
    setGapError("");
    try {
      const res = await api.post("/ai/skill-gap", { jobId: id });
      setSkillGap(res.data.skillGapData);
    } catch (error) {
      setGapError(error.response?.data?.message || "Skill gap analysis is unavailable right now. Please try again.");
    } finally {
      setLoadingGap(false);
    }
  };

  const generateQuestions = async () => {
    if (!user?.resumeText) {
      toast.error("Please upload your resume in the Dashboard first to generate interview questions.");
      return;
    }
    setLoadingQuestions(true);
    setQuestionsError("");
    try {
      const res = await api.post("/ai/interview-questions", { jobId: id });
      setQuestions(res.data.questions || []);
    } catch (error) {
      setQuestionsError(error.response?.data?.message || "Question generation is unavailable right now. Please try again.");
    } finally {
      setLoadingQuestions(false);
    }
  };

  // Interview actions change the record on the server; this reloads just this
  // application so the page shows the confirmed time.
  const refreshApplication = () => {
    if (user?.role !== "Job Seeker") return;
    api
      .get("/application/jobseeker/getall")
      .then((res) => {
        const mine = (res.data.applications || []).find(
          (app) => app.jobId?._id === id || app.jobId === id
        );
        setApplication(mine || null);
      })
      .catch(() => {});
  };

  const openApply = () => {
    if (!isAuthorized) {
      navigateTo("/login", { state: { from: `/job/${id}` } });
      return;
    }
    if (isClosed) {
      toast.error("This job is closed and no longer accepts applications.");
      return;
    }
    if (!user?.resume?.url) {
      toast.error("Upload a PDF résumé on your dashboard before applying.");
      navigateTo("/candidate/dashboard");
      return;
    }
    setApplyOpen(true);
  };

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      toast.success("Job link copied to clipboard.");
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("Could not copy the link. Copy it from the address bar instead.");
    }
  };

  return (
    <section className="min-h-screen bg-gray-50 dark:bg-gray-900 transition-colors duration-300 py-12 px-4 sm:px-6 lg:px-8 mt-16">
      <div className="max-w-5xl mx-auto">
        <nav aria-label="Breadcrumb" className="mb-4 flex items-center gap-1.5 text-sm text-gray-500 dark:text-gray-400">
          <Link to="/" className="hover:text-blue-600 dark:hover:text-blue-400 transition-colors">Home</Link>
          <ChevronRight size={14} aria-hidden="true" className="shrink-0" />
          <Link to="/job/getall" className="hover:text-blue-600 dark:hover:text-blue-400 transition-colors">Jobs</Link>
          <ChevronRight size={14} aria-hidden="true" className="shrink-0" />
          <span className="truncate font-medium text-gray-700 dark:text-gray-200">{job.title || "Job details"}</span>
        </nav>
      </div>
      <div className="max-w-5xl mx-auto flex flex-col lg:flex-row gap-8">
        
        {/* Main Job Details */}
        <motion.div 
          variants={fadeIn("right")}
          initial="hidden"
          animate="show"
          className="flex-grow bg-white dark:bg-gray-800 rounded-2xl shadow-xl overflow-hidden border border-gray-100 dark:border-gray-700"
        >
          {job.status === "Draft" && (
            <div className="px-6 sm:px-10 pt-6">
              <p className="rounded-lg border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-900/20 px-4 py-3 text-sm font-medium text-amber-800 dark:text-amber-300">
                Private draft. Only you can see this page. Publish it from My Jobs when it is ready.
              </p>
            </div>
          )}
          {isClosed && job.status !== "Draft" && (
            <div className="px-6 sm:px-10 pt-6">
              <p className="rounded-lg border border-red-200 dark:border-red-800 bg-red-50 dark:bg-red-900/20 px-4 py-3 text-sm font-medium text-red-700 dark:text-red-300">
                This job is closed. It no longer accepts new applications.
              </p>
            </div>
          )}
          <div className="px-6 py-8 sm:p-10 border-b border-gray-200 dark:border-gray-700 bg-gradient-to-r from-blue-50 to-indigo-50 dark:from-blue-900/20 dark:to-indigo-900/20">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h3 className="text-3xl font-extrabold text-gray-900 dark:text-white tracking-tight">{job.title}</h3>
                <p className="mt-2 text-lg text-blue-600 dark:text-blue-400 font-medium">{job.category}</p>
              </div>
              <button
                type="button"
                onClick={copyLink}
                aria-label="Copy link to this job"
                className="shrink-0 inline-flex items-center gap-1.5 rounded-lg border border-gray-300 dark:border-gray-600 bg-white/70 dark:bg-gray-800/70 px-3 py-2 text-xs font-semibold text-gray-600 dark:text-gray-300 hover:bg-white dark:hover:bg-gray-700 focus:outline-none focus:ring-2 focus:ring-blue-500 transition-colors"
              >
                {copied ? <Check size={14} className="text-green-600 dark:text-green-400" /> : <Copy size={14} />}
                <span className="hidden sm:inline">{copied ? "Copied" : "Copy link"}</span>
              </button>
            </div>
          </div>
          
          <div className="px-6 py-8 sm:p-10">
            <dl className="grid grid-cols-1 gap-x-4 gap-y-8 sm:grid-cols-2">
              <div className="sm:col-span-1">
                <dt className="text-sm font-medium text-gray-500 dark:text-gray-400 flex items-center"><MapPin size={16} className="mr-1" /> Location</dt>
                <dd className="mt-1 text-base text-gray-900 dark:text-white">{job.city}, {job.country}</dd>
              </div>
              
              <div className="sm:col-span-1">
                <dt className="text-sm font-medium text-gray-500 dark:text-gray-400 flex items-center"><Briefcase size={16} className="mr-1" /> Job Type & Level</dt>
                <dd className="mt-1 text-base text-gray-900 dark:text-white">{job.jobType} &bull; {job.experienceLevel}</dd>
              </div>

              <div className="sm:col-span-2">
                <dt className="text-sm font-medium text-gray-500 dark:text-gray-400 flex items-center"><Banknote size={16} className="mr-1" /> Salary</dt>
                <dd className="mt-1 text-base text-gray-900 dark:text-white">{formatSalary(job)}</dd>
              </div>

              {job.companyName && (
                <div className="sm:col-span-1">
                  <dt className="text-sm font-medium text-gray-500 dark:text-gray-400">Company</dt>
                  <dd className="mt-1 text-base text-gray-900 dark:text-white">{job.companyName}</dd>
                </div>
              )}
              {job.workMode && (
                <div className="sm:col-span-1">
                  <dt className="text-sm font-medium text-gray-500 dark:text-gray-400">Work mode</dt>
                  <dd className="mt-1 text-base text-gray-900 dark:text-white">{job.workMode}</dd>
                </div>
              )}

              <div className="sm:col-span-2">
                <dt className="text-sm font-medium text-gray-500 dark:text-gray-400 mb-2">Required Skills</dt>
                <dd className="mt-1 flex flex-wrap gap-2">
                  {job.requiredSkills && job.requiredSkills.map((skill, index) => (
                    <span key={index} className="inline-flex items-center px-3 py-1 rounded-full text-sm font-medium bg-indigo-100 dark:bg-indigo-900/30 text-indigo-800 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800">
                      {skill}
                    </span>
                  ))}
                </dd>
              </div>

              <div className="sm:col-span-2">
                <dt className="text-sm font-medium text-gray-500 dark:text-gray-400">Description</dt>
                <dd className="mt-2 text-base text-gray-900 dark:text-gray-300 whitespace-pre-wrap leading-relaxed">{job.description}</dd>
              </div>

              <div className="sm:col-span-2 border-t border-gray-200 dark:border-gray-700 pt-6">
                <div className="flex flex-col sm:flex-row sm:gap-12 gap-4">
                  <div>
                    <dt className="text-sm font-medium text-gray-500 dark:text-gray-400">Posted On</dt>
                    <dd className="mt-1 text-sm text-gray-900 dark:text-white">{job.jobPostedOn ? new Date(job.jobPostedOn).toLocaleDateString() : 'Recently'}</dd>
                  </div>
                  {job.deadline && (
                    <div>
                      <dt className="text-sm font-medium text-gray-500 dark:text-gray-400 flex items-center"><CalendarClock size={16} className="mr-1" /> Application Deadline</dt>
                      <dd className="mt-1 text-sm text-gray-900 dark:text-white">
                        {formatDeadline(job.deadline)}
                        {(() => {
                          const daysLeft = Math.ceil((new Date(job.deadline) - Date.now()) / 86400000);
                          if (daysLeft < 0) return <span className="ml-2 font-semibold text-red-500">Closed</span>;
                          if (daysLeft <= 7) return <span className="ml-2 font-semibold text-amber-600 dark:text-amber-400">Closes in {daysLeft} day{daysLeft === 1 ? "" : "s"}</span>;
                          return null;
                        })()}
                      </dd>
                    </div>
                  )}
                </div>
              </div>
            </dl>

            <div className="mt-10 flex flex-col sm:flex-row sm:justify-between sm:items-center gap-4 border-t border-gray-200 dark:border-gray-700 pt-6">
              {user && user.role === "Employer" ? (
                <span className="text-gray-500 dark:text-gray-400 text-sm italic">You are viewing this as an Employer.</span>
              ) : (
                <>
                  <button
                    onClick={toggleSave}
                    disabled={saveLoading}
                    aria-pressed={isSaved}
                    className={`inline-flex items-center px-5 py-3 rounded-lg border text-sm font-semibold transition-colors focus:outline-none focus:ring-2 focus:ring-offset-2 disabled:opacity-60 disabled:cursor-not-allowed
                      ${isSaved
                        ? 'border-blue-600 text-blue-600 dark:text-blue-400 dark:border-blue-400 bg-blue-50 dark:bg-blue-900/20 focus:ring-blue-500'
                        : 'border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700 focus:ring-gray-400'}`}
                  >
                    {isSaved ? <BookmarkCheck size={18} className="mr-2" /> : <Bookmark size={18} className="mr-2" />}
                    {saveLoading ? "Saving..." : isSaved ? "Saved" : "Save Job"}
                  </button>
                                    <button
                    onClick={openApply}
                    disabled={hasApplied || isClosed}
                    className={`inline-flex items-center px-8 py-4 border border-transparent text-lg font-bold rounded-lg shadow-sm text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 transition-colors
                      ${hasApplied || isClosed
                        ? 'bg-gray-400 dark:bg-gray-600 cursor-not-allowed' 
                        : 'bg-blue-600 hover:bg-blue-700 focus-visible:ring-blue-500'}`}
                  >
                    {hasApplied
                      ? `Applied · ${application.status}`
                      : isClosed
                        ? "No longer accepting applications"
                        : !isAuthorized
                          ? "Sign in to apply"
                          : hasWithdrawn
                            ? "Withdrawn"
                            : "Apply now"}
                  </button>
                </>
              )}
            </div>
          </div>
        </motion.div>

        {/* AI Match Sidebar */}
        {user?.role === "Job Seeker" && (
          <motion.div 
            variants={fadeIn("left")}
            initial="hidden"
            animate="show"
            className="w-full lg:w-80 flex-shrink-0 space-y-6"
          >
            {/* Sticky apply card (F7) */}
            {!user?.resumeText && (
              <div className="bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 rounded-2xl p-5">
                <h3 className="flex items-center text-sm font-bold text-amber-900 dark:text-amber-300">
                  <AlertCircle size={16} className="mr-2" /> A résumé unlocks the AI tools
                </h3>
                <p className="mt-2 text-sm text-amber-800 dark:text-amber-400">
                  Match scores, skill gap and interview questions need the text of a PDF résumé.
                </p>
                <Link
                  to="/candidate/dashboard"
                  className="mt-3 inline-flex items-center justify-center px-4 py-2 rounded-lg text-sm font-bold text-white bg-amber-600 hover:bg-amber-700 transition-colors"
                >
                  Upload a résumé
                </Link>
              </div>
            )}

            <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-xl border border-gray-100 dark:border-gray-700">
              <div className="p-6">
                <p className="text-sm font-medium text-gray-500 dark:text-gray-400">Salary</p>
                <p className="mt-1 text-lg font-extrabold text-gray-900 dark:text-white">{formatSalary(job)}</p>
                <dl className="mt-5 space-y-3 text-sm">
                  <div className="flex items-start">
                    <Briefcase size={15} className="mr-2 mt-0.5 shrink-0 text-gray-400" />
                    <dd className="text-gray-700 dark:text-gray-300">{job.jobType || "—"} · {job.experienceLevel || "—"}</dd>
                  </div>
                  <div className="flex items-start">
                    <MapPin size={15} className="mr-2 mt-0.5 shrink-0 text-gray-400" />
                    <dd className="text-gray-700 dark:text-gray-300">{job.city}{job.country ? `, ${job.country}` : ""}</dd>
                  </div>
                  {job.deadline && (
                    <div className="flex items-start">
                      <CalendarClock size={15} className="mr-2 mt-0.5 shrink-0 text-gray-400" />
                      <dd className="text-gray-700 dark:text-gray-300">
                        Apply by {new Date(job.deadline).toLocaleDateString()}
                      </dd>
                    </div>
                  )}
                </dl>
                <button
                  onClick={openApply}
                  disabled={hasApplied || isClosed}
                  className={`mt-6 w-full inline-flex justify-center items-center px-4 py-3 rounded-lg text-sm font-bold text-white shadow-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 transition-colors ${
                    hasApplied || isClosed
                      ? "bg-gray-400 dark:bg-gray-600 cursor-not-allowed"
                      : "bg-blue-600 hover:bg-blue-700 focus-visible:ring-blue-500"
                  }`}
                >
                  {hasApplied ? `Applied · ${application.status}` : isClosed ? "Closed" : !isAuthorized ? "Sign in to apply" : "Apply now"}
                </button>
                <Link
                  to="/job/saved"
                  className="mt-3 block text-center text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline"
                >
                  View saved jobs
                </Link>
                <button
                  type="button"
                  onClick={scrollToInterviewPrep}
                  className="mt-3 w-full inline-flex justify-center items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-semibold text-sky-700 dark:text-sky-300 bg-sky-50 dark:bg-sky-900/20 border border-sky-200 dark:border-sky-800 hover:bg-sky-100 dark:hover:bg-sky-900/40 transition-colors"
                >
                  <MessageSquare size={15} /> Interview preparation
                </button>
                <p className="mt-3 text-center text-xs text-gray-400 dark:text-gray-500">
                  {job.jobPostedOn ? `Posted ${new Date(job.jobPostedOn).toLocaleDateString()}` : "Recently posted"}
                </p>
              </div>
            </div>

            <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-xl overflow-hidden border border-gray-100 dark:border-gray-700">
              <div className="px-6 py-5 border-b border-gray-100 dark:border-gray-700">
                <h3 className="text-lg font-bold text-gray-900 dark:text-white flex items-center">
                  <Sparkles className="mr-2 text-blue-600 dark:text-blue-400" size={20} /> Skill coverage
                </h3>
                <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                  Required skills checked against your résumé. No percentage when nothing is listed.
                </p>
              </div>
              <div className="p-6">
                <MatchMeter
                  match={match}
                  onMissingSkill={() => {
                    scrollToInterviewPrep();
                    if (!questions?.length && !loadingQuestions) generateQuestions();
                  }}
                />
                {!user?.resume?.url && (
                  <Link
                    to="/candidate/dashboard"
                    className="mt-4 inline-flex w-full items-center justify-center rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-bold text-white transition-colors hover:bg-blue-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                  >
                    Upload a résumé
                  </Link>
                )}
                {hasWithdrawn && (
                  <p className="mt-4 rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-xs text-gray-600 dark:border-gray-700 dark:bg-gray-900/40 dark:text-gray-300">
                    You withdrew this application
                    {application.withdrawnAt ? ` on ${formatDate(application.withdrawnAt)}` : ""}. One
                    application per job, so it cannot be sent again.
                  </p>
                )}
                {hasApplied && application?.jobId?._id && (
                  <Link
                    to={`/applications/me?jobId=${application.jobId._id}`}
                    className="mt-4 inline-flex w-full items-center justify-center rounded-lg border border-gray-300 bg-white px-4 py-2.5 text-sm font-semibold text-gray-800 transition-colors hover:bg-gray-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:border-gray-600 dark:bg-gray-800 dark:text-gray-100 dark:hover:bg-gray-700"
                  >
                    View your application
                  </Link>
                )}
              </div>
            </div>

            {/* Skill Gap panel (Part C Phase 9): on-demand AI call */}
            <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-xl overflow-hidden border border-gray-100 dark:border-gray-700">
              <div className="px-6 py-5 border-b border-gray-100 dark:border-gray-700 bg-gradient-to-r from-amber-50 to-orange-50 dark:from-amber-900/20 dark:to-orange-900/20">
                <h3 className="text-lg font-bold text-gray-900 dark:text-white flex items-center">
                  <Target className="mr-2 text-amber-600 dark:text-amber-400" size={20} /> Skill Gap
                </h3>
              </div>
              <div className="p-6">
                {loadingGap ? (
                  <div className="flex flex-col items-center justify-center py-6 text-center">
                    <RefreshCw className="animate-spin h-7 w-7 text-amber-500 mb-3" />
                    <p className="text-sm font-medium text-gray-900 dark:text-white">Comparing your resume to this role...</p>
                  </div>
                ) : skillGap ? (
                  <div className="space-y-4">
                    <div>
                      <h4 className="text-sm font-bold text-gray-900 dark:text-white mb-2">You Already Have</h4>
                      {skillGap.haveSkills?.length ? (
                        <div className="flex flex-wrap gap-2">
                          {skillGap.haveSkills.map((skill, i) => (
                            <span key={i} className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium bg-green-100 dark:bg-green-900/30 text-green-800 dark:text-green-300 border border-green-200 dark:border-green-800">
                              {skill}
                            </span>
                          ))}
                        </div>
                      ) : (
                        <p className="text-sm text-gray-500 dark:text-gray-400">None detected</p>
                      )}
                    </div>
                    <div className="border-t border-gray-100 dark:border-gray-700 pt-3">
                      <h4 className="text-sm font-bold text-gray-900 dark:text-white mb-2">Gaps to Close</h4>
                      {skillGap.missingSkills?.length ? (
                        <ul className="space-y-2">
                          {skillGap.missingSkills.map((skill, i) => (
                            <li key={i}>
                              <span className="flex items-center text-sm font-medium text-gray-800 dark:text-gray-200">
                                <XCircle className="text-amber-500 mr-2 shrink-0" size={15} />
                                {skill}
                              </span>
                              {skillGap.whyItMatters?.[skill] && (
                                <p className="ml-6 mt-0.5 text-xs text-gray-500 dark:text-gray-400">{skillGap.whyItMatters[skill]}</p>
                              )}
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <p className="text-sm text-green-600 dark:text-green-400 flex items-center">
                          <CheckCircle size={16} className="mr-1" /> No gaps found for this role.
                        </p>
                      )}
                    </div>
                    <button
                      onClick={analyzeSkillGap}
                      className="w-full inline-flex justify-center items-center px-4 py-2 border border-transparent rounded-lg shadow-sm text-sm font-medium text-white bg-amber-600 hover:bg-amber-700 focus:outline-none transition-colors"
                    >
                      Re-analyze
                    </button>
                  </div>
                ) : (
                  <div className="text-center py-4">
                    <p className="text-sm text-gray-500 dark:text-gray-400 mb-4">See which skills you already have and which gaps to close before applying.</p>
                    <button
                      onClick={analyzeSkillGap}
                      className="w-full inline-flex justify-center items-center px-4 py-2 border border-transparent rounded-lg shadow-sm text-sm font-medium text-white bg-amber-600 hover:bg-amber-700 focus:outline-none transition-colors"
                    >
                      Analyze Skill Gap
                    </button>
                  </div>
                )}
                {gapError && (
                  <p role="alert" className="mt-3 text-xs text-red-500 text-center">{gapError}</p>
                )}
              </div>
            </div>

            {/* Interview questions panel (Part C Phase 9): on-demand AI call.
                #interview-prep is linked from the apply card and from the
                application tracker, so the feature is easy to find. */}
            <div id="interview-prep" className="scroll-mt-24 bg-white dark:bg-gray-800 rounded-2xl shadow-xl overflow-hidden border border-gray-100 dark:border-gray-700">
              <div className="px-6 py-5 border-b border-gray-100 dark:border-gray-700 bg-gradient-to-r from-sky-50 to-blue-50 dark:from-sky-900/20 dark:to-blue-900/20">
                <h3 className="text-lg font-bold text-gray-900 dark:text-white flex items-center">
                  <MessageSquare className="mr-2 text-sky-600 dark:text-sky-400" size={20} /> Interview Prep
                </h3>
              </div>
              <div className="p-6">
                {application?.interview && application.interview.status !== "Cancelled" && (
                  <div className="mb-5">
                    <p className="mb-2 text-xs font-bold uppercase tracking-wide text-[var(--cb-text-muted)]">
                      Your scheduled interview
                    </p>
                    <InterviewCard
                      interview={application.interview}
                      role="candidate"
                      jobId={job._id}
                      onRefresh={refreshApplication}
                    />
                    <p className="mt-2 text-xs text-[var(--cb-text-muted)]">
                      The questions below are for your own preparation. Nobody else sees them.
                    </p>
                  </div>
                )}
                {loadingQuestions ? (
                  <div className="flex flex-col items-center justify-center py-6 text-center">
                    <RefreshCw className="animate-spin h-7 w-7 text-sky-500 mb-3" />
                    <p className="text-sm font-medium text-gray-900 dark:text-white">Preparing questions for this role...</p>
                  </div>
                ) : questions?.length ? (
                  <div>
                    <ol className="space-y-4">
                      {questions.map((q, i) => (
                        <li key={i} className="border-b border-gray-100 dark:border-gray-700 pb-3 last:border-0 last:pb-0">
                          <div className="flex items-start gap-2">
                            <span className="shrink-0 h-5 w-5 rounded-full bg-sky-100 dark:bg-sky-900/40 text-sky-700 dark:text-sky-300 text-xs font-bold flex items-center justify-center">
                              {i + 1}
                            </span>
                            <p className="text-sm font-medium text-gray-900 dark:text-white">{q.question}</p>
                          </div>
                          {q.type && (
                            <span className="ml-7 mt-1.5 inline-block px-2 py-0.5 rounded text-[11px] font-semibold uppercase tracking-wide bg-indigo-100 dark:bg-indigo-900/30 text-indigo-700 dark:text-indigo-300">
                              {q.type}
                            </span>
                          )}
                          {q.tip && (
                            <p className="ml-7 mt-1 text-xs text-gray-500 dark:text-gray-400 italic">Tip: {q.tip}</p>
                          )}
                        </li>
                      ))}
                    </ol>
                    <button
                      onClick={generateQuestions}
                      className="mt-4 w-full inline-flex justify-center items-center px-4 py-2 border border-transparent rounded-lg shadow-sm text-sm font-medium text-white bg-sky-600 hover:bg-sky-700 focus:outline-none transition-colors"
                    >
                      Regenerate
                    </button>
                  </div>
                ) : (
                  <div className="text-center py-4">
                    <p className="text-sm text-gray-500 dark:text-gray-400 mb-4">Get 6 tailored technical, behavioral and role-specific questions to practice before applying.</p>
                    <button
                      onClick={generateQuestions}
                      className="w-full inline-flex justify-center items-center px-4 py-2 border border-transparent rounded-lg shadow-sm text-sm font-medium text-white bg-sky-600 hover:bg-sky-700 focus:outline-none transition-colors"
                    >
                      Generate Interview Questions
                    </button>
                  </div>
                )}
                {questionsError && (
                  <p role="alert" className="mt-3 text-xs text-red-500 text-center">{questionsError}</p>
                )}
              </div>
            </div>
          </motion.div>
        )}
      </div>

      {/* Similar roles (F7) — derived from the existing jobs list. */}
      {similarJobs.length > 0 && (
        <div className="max-w-5xl mx-auto mt-12">
          <h3 className="text-lg font-bold text-gray-900 dark:text-white mb-4">Similar roles</h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {similarJobs.map((related) => (
              <Link
                key={related._id}
                to={`/job/${related._id}`}
                className="group bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 shadow-sm hover:shadow-md hover:border-blue-200 dark:hover:border-blue-800 p-5 transition-all"
              >
                <p className="text-sm font-bold text-gray-900 dark:text-white group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors line-clamp-2">{related.title}</p>
                <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">{[related.city, related.country].filter(Boolean).join(", ")}</p>
                <p className="mt-3 text-xs font-medium text-gray-700 dark:text-gray-300">{formatSalary(related)}</p>
              </Link>
            ))}
          </div>
        </div>
      )}

      {applyOpen && (
        <ApplyDialog
          open={applyOpen}
          onClose={() => setApplyOpen(false)}
          job={job}
          user={user}
          onSubmitted={(submitted) => setApplication(submitted || { status: "Applied" })}
        />
      )}
    </section>
  );
};

export default JobDetails;
