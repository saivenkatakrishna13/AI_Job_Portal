import React, { useContext, useState, useEffect, useRef } from "react";
import { Context } from "../../main";
import api from "../../utils/api";
import toast from "react-hot-toast";
import {
  FileText, Activity, Star, CheckCircle, XCircle,
  ChevronRight, UploadCloud, TrendingUp, AlertCircle, Loader2,
  RefreshCw, Zap, Award
} from "lucide-react";
import { Link } from "react-router-dom";
import { motion, animate, useMotionValue, useTransform } from "framer-motion";
import { fadeIn, staggerContainer } from "../../utils/animations";
import { MatchBadge } from "../ui/MatchMeter";
import UpcomingInterviews from "../Interview/UpcomingInterviews";
import WorkspaceHeader from "../ui/WorkspaceHeader";

// Animated counter for score
function Counter({ from = 0, to }) {
  const count = useMotionValue(from);
  const rounded = useTransform(count, (latest) => Math.round(latest));
  useEffect(() => {
    const controls = animate(count, to, { duration: 1.5, ease: "easeOut" });
    return controls.stop;
  }, [to]);
  return <motion.span>{rounded}</motion.span>;
}

// Pipeline stage order
const STAGES = ["Applied", "Under Review", "Shortlisted", "Interview", "Selected"];

const stageColor = (stage, active, achieved) => {
  if (!achieved && !active) return "bg-[var(--cb-surface-sunken)] ring-white dark:ring-gray-800";
  if (stage === "Selected") return "bg-green-500 ring-white dark:ring-gray-800";
  if (stage === "Rejected") return "bg-red-500 ring-white dark:ring-gray-800";
  return "bg-[var(--cb-brand-500)] ring-white dark:ring-gray-800";
};

const statusBadge = (status) => {
  const map = {
    "Applied": "bg-blue-100 dark:bg-blue-900/30 text-blue-800 dark:text-blue-300",
    "Under Review": "bg-yellow-100 dark:bg-yellow-900/30 text-yellow-800 dark:text-yellow-300",
    "Shortlisted": "bg-purple-100 dark:bg-purple-900/30 text-purple-800 dark:text-purple-300",
    "Interview": "bg-indigo-100 dark:bg-indigo-900/30 text-indigo-800 dark:text-indigo-300",
    "Selected": "bg-green-100 dark:bg-green-900/30 text-green-800 dark:text-green-300",
    "Rejected": "bg-red-100 dark:bg-red-900/30 text-red-800 dark:text-red-300",
    "Withdrawn": "bg-[var(--cb-surface-sunken)] text-[var(--cb-text)]",
  };
  return map[status] || map["Applied"];
};

const CandidateDashboard = () => {
  const { user, setUser } = useContext(Context);
  const [file, setFile] = useState(null);
  // One explicit state for the résumé, so the user always knows what happened:
  // idle -> selected -> uploading -> uploaded -> analyzing -> complete
  // A failure at any step moves to "failed" with a message and a next action.
  const [resumeState, setResumeState] = useState("idle");
  const [resumeError, setResumeError] = useState("");
  // "upload" or "analysis": tells the user which step failed and what to retry.
  const [failureStage, setFailureStage] = useState("");
  const [uploadedName, setUploadedName] = useState("");
  const [analysis, setAnalysis] = useState(null);
  // Set while upload/analysis runs, so a refresh of the user object does not
  // overwrite the state the operation is showing.
  const uploadOrAnalysisInFlight = useRef(false);
  const [applications, setApplications] = useState([]);
  const [topMatches, setTopMatches] = useState([]);
  const [savedJobsCount, setSavedJobsCount] = useState(0);
  const [dataLoading, setDataLoading] = useState(true);
  const fileInputRef = useRef(null);


  const savedResumeUrl = user?.resume?.url || "";
  const hasSavedResume = Boolean(savedResumeUrl);

  const formatSize = (bytes) =>
    bytes >= 1024 * 1024
      ? `${(bytes / (1024 * 1024)).toFixed(1)} MB`
      : `${Math.max(1, Math.round(bytes / 1024))} KB`;

  // Load data on mount + whenever user changes
  useEffect(() => {
    // Restore the server-confirmed résumé state from GET /user/getuser, so a
    // refresh shows the same saved résumé and analysis as before (or the
    // "saved, not analysed" state when analysis has not run yet).
    if (uploadOrAnalysisInFlight.current) return;
    if (user?.resumeAnalysis) {
      setAnalysis(user.resumeAnalysis);
      setResumeState("complete");
    } else if (user?.resume?.url) {
      setAnalysis(null);
      setResumeState("uploaded");
    } else {
      setAnalysis(null);
      setResumeState("idle");
    }

    const fetchData = async () => {
      setDataLoading(true);
      try {
        const [appsRes, jobsRes, savedRes] = await Promise.all([
          api.get("/application/jobseeker/getall"),
          api.get("/job/getall?limit=100"),
          api.get("/job/saved").catch(() => ({ data: { jobs: [] } })),
        ]);

        const apps = appsRes.data.applications || [];
        setApplications(apps);
        setSavedJobsCount((savedRes.data.jobs || []).length);

        // The API attaches the same coverage contract used everywhere else.
        // No second calculation happens in the browser.
        const allJobs = jobsRes.data.jobs || [];
        const scored = allJobs
          .filter((job) => job.match?.status === "scored")
          .sort((a, b) => b.match.percent - a.match.percent);
        setTopMatches(scored.slice(0, 3));
      } catch (err) {
        console.error("Failed to fetch dashboard data", err);
      } finally {
        setDataLoading(false);
      }
    };
    fetchData();
  }, [user]);

  const handleFileChange = (e) => {
    const selectedFile = e.target.files[0];
    if (!selectedFile) return;
    const looksLikePdf =
      selectedFile.type === "application/pdf" || selectedFile.name.toLowerCase().endsWith(".pdf");
    if (!looksLikePdf) {
      setResumeState("failed");
      setFailureStage("upload");
      setResumeError("Choose a PDF file. Other formats are not supported.");
      e.target.value = "";
      return;
    }
    if (selectedFile.size > 5 * 1024 * 1024) {
      setResumeState("failed");
      setFailureStage("upload");
      setResumeError(
        `This file is ${formatSize(selectedFile.size)}. The largest allowed résumé is 5 MB.`
      );
      e.target.value = "";
      return;
    }
    setFile(selectedFile);
    setResumeError("");
    setResumeState("selected");
  };

  // Re-score the job list after a fresh analysis. The server owns the
  // calculation; this only asks for the list again.
  const rescoreJobs = async () => {
    try {
      const jobsRes = await api.get("/job/getall?limit=100");
      const allJobs = jobsRes.data.jobs || [];
      const scored = allJobs
        .filter((job) => job.match?.status === "scored")
        .sort((a, b) => b.match.percent - a.match.percent);
      setTopMatches(scored.slice(0, 3));
    } catch {
      /* the match list is secondary; the résumé state is what matters */
    }
  };

  // Analyze the résumé that is already saved on the server. No file argument:
  // this is also the retry path after an analysis failure.
  const runAnalysis = async ({ resumeJustUploaded = false } = {}) => {
    if (!resumeJustUploaded && !hasSavedResume) {
      setResumeState("failed");
      setFailureStage("upload");
      setResumeError("Upload a résumé first, then run the analysis.");
      return;
    }
    uploadOrAnalysisInFlight.current = true;
    setResumeState("analyzing");
    setResumeError("");
    try {
      const aiRes = await api.post("/ai/analyze-resume");
      const freshAnalysis = aiRes.data.analysis;
      setAnalysis(freshAnalysis);
      const userRes = await api.get("/user/getuser");
      uploadOrAnalysisInFlight.current = false;
      setUser(userRes.data.user);
      setResumeState("complete");
      toast.success("Résumé analysis complete.");
      await rescoreJobs();
    } catch (error) {
      uploadOrAnalysisInFlight.current = false;
      setResumeState("failed");
      setFailureStage("analysis");
      setResumeError(
        error.response?.data?.message ||
          "The analysis failed. Your résumé is saved — retry the analysis."
      );
    }
  };

  const uploadResume = async () => {
    if (!file) {
      setResumeState("failed");
      setFailureStage("upload");
      setResumeError("Select a PDF file first.");
      return;
    }
    uploadOrAnalysisInFlight.current = true;
    setResumeState("uploading");
    setResumeError("");
    setUploadedName(file.name);
    const formData = new FormData();
    formData.append("resume", file);

    try {
      await api.post("/user/upload-resume", formData, {
        headers: { "Content-Type": "multipart/form-data" },
      });
    } catch (error) {
      uploadOrAnalysisInFlight.current = false;
      setResumeState("failed");
      setFailureStage("upload");
      setResumeError(
        error.response?.data?.message || "The résumé could not be uploaded. Try again."
      );
      return;
    }

    // The upload is confirmed by the server: clear the picker, refresh the
    // saved résumé, then analyse it.
    setFile(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
    try {
      const userRes = await api.get("/user/getuser");
      setUser(userRes.data.user);
    } catch {
      /* the upload succeeded; the panel still shows the next step */
    }
    setResumeState("uploaded");
    uploadOrAnalysisInFlight.current = false;
    await runAnalysis({ resumeJustUploaded: true });
  };

  const mostRecentApp = applications[0] || null;
  // Only stages the server actually recorded are drawn as reached. A skipped
  // stage never gets a completed checkmark.
  const recordedStages = new Set(
    (mostRecentApp?.timeline || []).map((entry) => entry.status)
  );
  const mostRecentStatus = mostRecentApp?.status || "Applied";
  const closedApplication = ["Rejected", "Withdrawn"].includes(mostRecentStatus);
  const shortlisted = applications.find((app) =>
    ["Shortlisted", "Interview", "Selected"].includes(app.status || "Applied")
  );

  const realMatchCount = topMatches.filter(
    (job) => job.match?.status === "scored" && job.match.matchedCount > 0
  ).length;

  return (
    <section className="min-h-screen bg-[var(--cb-bg)] transition-colors duration-300 py-10 px-4 sm:px-6 lg:px-8 mt-16">
      <div className="max-w-7xl mx-auto">

        <WorkspaceHeader
          eyebrow="Candidate workspace"
          title={`Welcome, ${user?.name?.split(" ")[0] || "candidate"}`}
          description={
            analysis
              ? `${typeof analysis.score === "number" ? `Résumé scored ${analysis.score}/100 · ` : ""}${applications.length} application${applications.length !== 1 ? "s" : ""} on record`
              : "Upload a PDF résumé to unlock skill coverage, matching and interview practice."
          }
          actions={
            <>
              <Link
                to="/job/getall"
                className="inline-flex items-center rounded-lg bg-[var(--cb-brand-500)] px-4 py-2.5 text-sm font-bold text-white hover:bg-[var(--cb-brand-600)]"
              >
                Find jobs
              </Link>
              <Link
                to="/applications/me"
                className="inline-flex items-center rounded-lg border border-[var(--cb-border)] px-4 py-2.5 text-sm font-semibold text-[var(--cb-text)] hover:bg-[var(--cb-surface-sunken)]"
              >
                My applications
              </Link>
            </>
          }
        />

        {/* One next step, based on real data. */}
        <div className="mb-8 rounded-2xl border border-[var(--cb-border)] bg-[var(--cb-brand-500)]/10 p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-[var(--cb-brand-500)]">Your next step</p>
            <p className="mt-1 text-base font-semibold text-[var(--cb-text)]">
              {shortlisted
                ? `You have been shortlisted for ${shortlisted.jobId?.title || shortlisted.jobTitle || "a role"}. Prepare for the next conversation.`
                : !hasSavedResume
                  ? "Upload a PDF résumé to unlock your score, matches and interview prep."
                  : applications.length === 0
                    ? "Your résumé is ready. Browse jobs and send your first application."
                    : mostRecentStatus === "Interview"
                      ? "An interview is next. Open your application to prepare questions for this job."
                      : mostRecentStatus === "Withdrawn"
                        ? "Your last application was withdrawn. Its record is kept in your application list."
                        : "Open your applications to see the latest recorded update from each employer."}
            </p>
          </div>
          <div className="flex flex-wrap gap-2 shrink-0">
            {shortlisted ? (
              <Link
                to={`/job/${typeof shortlisted.jobId === "object" ? shortlisted.jobId?._id : shortlisted.jobId}#interview-prep`}
                className="inline-flex items-center px-4 py-2 rounded-lg text-sm font-bold text-white bg-[var(--cb-brand-500)] hover:bg-[var(--cb-brand-600)] transition-colors"
              >
                Prepare for the interview
              </Link>
            ) : !hasSavedResume ? (
              <a href="#resume-analyzer" className="inline-flex items-center px-4 py-2 rounded-lg text-sm font-bold text-white bg-[var(--cb-brand-500)] hover:bg-[var(--cb-brand-600)] transition-colors">
                Upload a résumé
              </a>
            ) : applications.length === 0 ? (
              <Link to="/job/getall" className="inline-flex items-center px-4 py-2 rounded-lg text-sm font-bold text-white bg-[var(--cb-brand-500)] hover:bg-[var(--cb-brand-600)] transition-colors">
                Browse jobs
              </Link>
            ) : (
              <Link to="/applications/me" className="inline-flex items-center px-4 py-2 rounded-lg text-sm font-bold text-white bg-[var(--cb-brand-500)] hover:bg-[var(--cb-brand-600)] transition-colors">
                Open applications
              </Link>
            )}
            <Link to="/job/saved" className="inline-flex items-center px-4 py-2 rounded-lg text-sm font-semibold text-[var(--cb-brand-500)] bg-[var(--cb-surface)] border border-blue-200 dark:border-blue-700 hover:bg-blue-50 dark:hover:bg-gray-700 transition-colors">
              Saved jobs ({savedJobsCount})
            </Link>
          </div>
        </div>

        <UpcomingInterviews role="candidate" className="mb-8" />

        {/* Fix 2 — KPI Cards with real data */}
        <motion.div
          variants={staggerContainer(0.1)}
          initial="hidden"
          animate="show"
          className="grid grid-cols-1 gap-5 sm:grid-cols-3 mb-8"
        >
          {/* Resume Score */}
          <motion.div variants={fadeIn("up")} className="bg-[var(--cb-surface)] overflow-hidden shadow-sm rounded-2xl border border-[var(--cb-border)] flex items-center p-6 hover:shadow-md transition-shadow">
            <div className="p-3 rounded-xl bg-[var(--cb-brand-500)]/10 text-[var(--cb-brand-500)] mr-5">
              <FileText size={28} />
            </div>
            <div>
              <p className="text-sm font-medium text-[var(--cb-text-muted)] truncate">Resume Score</p>
              <div className="flex items-baseline">
                <p className="text-3xl font-bold text-[var(--cb-text)]">
                  {typeof analysis?.score === "number" ? analysis.score : "—"}
                </p>
                <p className="ml-1 text-sm font-medium text-[var(--cb-text-muted)]">
                  {typeof analysis?.score === "number" ? "/100" : "not scored"}
                </p>
              </div>
            </div>
          </motion.div>

          {/* Active Applications — REAL count */}
          <motion.div variants={fadeIn("up")} className="bg-[var(--cb-surface)] overflow-hidden shadow-sm rounded-2xl border border-[var(--cb-border)] flex items-center p-6 hover:shadow-md transition-shadow">
            <div className="p-3 rounded-xl bg-indigo-50 dark:bg-indigo-900/30 text-indigo-600 dark:text-indigo-400 mr-5">
              <Activity size={28} />
            </div>
            <div>
              <p className="text-sm font-medium text-[var(--cb-text-muted)] truncate">Active Applications</p>
              <div className="flex items-baseline">
                <p className="text-3xl font-bold text-[var(--cb-text)]">
                  {dataLoading ? "..." : applications.length}
                </p>
              </div>
            </div>
          </motion.div>

          {/* Top AI Matches — REAL count from skill overlap */}
          <motion.div variants={fadeIn("up")} className="bg-[var(--cb-surface)] overflow-hidden shadow-sm rounded-2xl border border-[var(--cb-border)] flex items-center p-6 hover:shadow-md transition-shadow">
            <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-900/30 text-emerald-600 dark:text-emerald-400 mr-5">
              <Star size={28} />
            </div>
            <div>
              <p className="text-sm font-medium text-[var(--cb-text-muted)] truncate">AI Job Matches</p>
              <div className="flex items-baseline">
                <p className="text-3xl font-bold text-[var(--cb-text)]">
                  {analysis ? realMatchCount : "--"}
                </p>
                {!analysis && <p className="ml-2 text-xs text-[var(--cb-text-faint)]">upload resume</p>}
              </div>
            </div>
          </motion.div>
        </motion.div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* Main Column */}
          <motion.div variants={fadeIn("right", 0.2)} initial="hidden" animate="show" className="lg:col-span-2 space-y-8">

            {/* Resume Analyzer Widget */}
            <div id="resume-analyzer" className="bg-[var(--cb-surface)] rounded-2xl shadow-sm border border-[var(--cb-border)] overflow-hidden">
              <div className="px-6 py-5 border-b border-[var(--cb-border)] bg-[var(--cb-surface-sunken)] flex justify-between items-center">
                <h3 className="text-lg font-bold text-[var(--cb-text)] flex items-center">
                  <Zap className="mr-2 text-[var(--cb-brand-500)]" size={20} />
                  AI Resume Analyzer
                </h3>
                <span
                  data-resume-state={resumeState}
                  className={`rounded-full px-3 py-1 text-xs font-semibold ${
                    resumeState === "complete"
                      ? "bg-green-100 text-green-800 dark:bg-green-900/40 dark:text-green-300"
                      : resumeState === "failed"
                        ? "bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-300"
                        : resumeState === "uploading" || resumeState === "analyzing"
                          ? "bg-blue-100 text-blue-800 dark:bg-blue-900/40 dark:text-blue-300"
                          : "bg-[var(--cb-surface-sunken)] text-gray-700 dark:bg-gray-700 dark:text-gray-200"
                  }`}
                >
                  {{
                    idle: "No résumé",
                    selected: "File selected",
                    uploading: "Uploading",
                    uploaded: "Saved, not analysed",
                    analyzing: "Analysing",
                    complete: "Analysed",
                    failed: "Failed",
                  }[resumeState] || "No résumé"}
                </span>
              </div>
              <div className="p-6">
                {!analysis || resumeState !== "complete" ? (
                  <div className="text-center py-8">
                    {resumeState === "uploading" || resumeState === "analyzing" ? (
                      <div aria-live="polite">
                        <Loader2 className="mx-auto h-12 w-12 text-blue-500 animate-spin mb-4" />
                        <h3 className="text-lg font-medium text-[var(--cb-text)] mb-2">
                          {resumeState === "uploading"
                            ? `Uploading ${uploadedName || "your résumé"}…`
                            : "Analyzing your saved résumé…"}
                        </h3>
                        <p className="text-[var(--cb-text-muted)] mb-2 max-w-sm mx-auto text-sm">
                          {resumeState === "uploading"
                            ? "The file is saved on the server. No analysis runs until the upload is complete."
                            : "Groq is reading the saved résumé. This takes 10–20 seconds."}
                        </p>
                      </div>
                    ) : (
                      <>
                        {/* One heading per step. A green tick appears only after
                            the server confirmed an action. */}
                        {resumeState === "uploaded" ? (
                          <div>
                            <CheckCircle className="mx-auto h-12 w-12 text-green-500 mb-3" />
                            <h3 className="text-lg font-medium text-[var(--cb-text)] mb-1">
                              Résumé saved
                            </h3>
                            <p className="text-[var(--cb-text-muted)] max-w-sm mx-auto text-sm">
                              The server stored your résumé. The AI analysis has not run yet.
                            </p>
                          </div>
                        ) : resumeState === "failed" ? (
                          <div>
                            <AlertCircle className="mx-auto h-12 w-12 text-red-500 mb-3" />
                            <h3 className="text-lg font-medium text-[var(--cb-text)] mb-1">
                              {failureStage === "analysis" ? "Résumé saved, analysis failed" : "That file was not accepted"}
                            </h3>
                          </div>
                        ) : (
                          <div>
                            <UploadCloud className="mx-auto h-12 w-12 text-[var(--cb-text-faint)] mb-4" />
                            <h3 className="text-lg font-medium text-[var(--cb-text)] mb-2">
                              Upload your résumé for AI insights
                            </h3>
                            <p className="text-[var(--cb-text-muted)] mb-2 max-w-sm mx-auto text-sm">
                              Get a score, extract your skills, and let Groq match you with jobs.
                            </p>
                          </div>
                        )}

                        {resumeState === "failed" && resumeError && (
                          <div
                            role="alert"
                            className="max-w-md mx-auto mt-2 mb-4 rounded-lg border border-red-200 dark:border-red-800 bg-red-50 dark:bg-red-900/20 px-4 py-3 text-left"
                          >
                            <p className="text-sm text-red-700 dark:text-red-300">{resumeError}</p>
                          </div>
                        )}

                        <div className="flex flex-col items-center max-w-md mx-auto gap-3">
                          <p className="text-xs text-[var(--cb-text-muted)]">
                            PDF only · up to 5 MB · text-based (not a scan)
                          </p>
                          <input
                            ref={fileInputRef}
                            id="resume-file-input"
                            type="file"
                            accept="application/pdf,.pdf"
                            onChange={handleFileChange}
                            className="block w-full text-sm text-[var(--cb-text-muted)]
                              file:mr-4 file:py-2 file:px-4 file:rounded-full file:border-0
                              file:text-sm file:font-semibold file:bg-blue-50 dark:file:bg-blue-900/30
                              file:text-blue-700 dark:file:text-blue-400 hover:file:bg-blue-100
                              dark:hover:file:bg-blue-900/50 cursor-pointer"
                          />
                          {file && (
                            <div className="w-full flex items-center justify-between gap-3 rounded-lg border border-[var(--cb-border)] bg-[var(--cb-surface-sunken)]/50 px-3 py-2 text-left">
                              <div className="min-w-0">
                                <p className="truncate text-sm font-medium text-[var(--cb-text)]">
                                  {file.name}
                                </p>
                                <p className="text-xs text-[var(--cb-text-muted)]">
                                  {formatSize(file.size)} · PDF · max 5 MB
                                </p>
                              </div>
                              <button
                                type="button"
                                onClick={() => {
                                  setFile(null);
                                  setResumeError("");
                                  setResumeState(hasSavedResume ? "uploaded" : "idle");
                                  if (fileInputRef.current) fileInputRef.current.value = "";
                                }}
                                className="text-xs font-semibold text-[var(--cb-text-muted)] hover:text-red-600 dark:hover:text-red-400"
                              >
                                Remove
                              </button>
                            </div>
                          )}
                          {(resumeState === "uploaded" || (resumeState === "failed" && failureStage === "analysis" && hasSavedResume)) && (
                            <button
                              onClick={() => runAnalysis()}
                              className="w-full inline-flex justify-center items-center px-4 py-2.5 rounded-full text-sm font-semibold text-white bg-[var(--cb-brand-500)] hover:bg-[var(--cb-brand-600)] transition-colors"
                            >
                              {resumeState === "uploaded" ? "Analyze résumé" : "Retry analysis"}
                            </button>
                          )}
                          {resumeState !== "uploaded" && (
                            <button
                              onClick={uploadResume}
                              disabled={!file}
                              className="w-full inline-flex justify-center items-center px-4 py-2.5 border border-transparent
                                rounded-full shadow-sm text-sm font-semibold text-white bg-[var(--cb-brand-500)] hover:bg-[var(--cb-brand-600)]
                                focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-[var(--cb-brand-500)]
                                disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                            >
                              {file ? "Upload and analyze" : "Select a PDF first"}
                            </button>
                          )}
                          {hasSavedResume && (
                            <a
                              href={savedResumeUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-xs text-[var(--cb-brand-500)] hover:underline"
                            >
                              View saved résumé
                            </a>
                          )}
                        </div>
                      </>
                    )}
                  </div>
                ) : (
                  <div>
                    <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-green-50 dark:bg-green-900/20 border border-green-200 dark:border-green-800 px-4 py-2">
                      <p className="flex items-center text-sm font-medium text-green-800 dark:text-green-300">
                        <CheckCircle size={16} className="mr-2" /> Résumé uploaded and analysed
                      </p>
                      {savedResumeUrl && (
                        <a
                          href={savedResumeUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-xs font-semibold text-green-700 dark:text-green-300 hover:underline"
                        >
                          View saved résumé
                        </a>
                      )}
                    </div>
                    <div className="flex flex-wrap md:flex-nowrap gap-6">
                      {/* Score Ring */}
                      <div className="w-full md:w-1/3 flex flex-col items-center justify-center p-6 bg-gradient-to-br from-blue-50 to-indigo-50 dark:from-blue-900/20 dark:to-indigo-900/20 rounded-xl border border-blue-100 dark:border-blue-900/30">
                        <div className="relative inline-flex items-center justify-center">
                          <svg className="w-32 h-32 transform -rotate-90">
                            <circle cx="64" cy="64" r="56" stroke="currentColor" strokeWidth="12" fill="transparent" className="text-gray-200 dark:text-gray-700" />
                            <motion.circle
                              cx="64" cy="64" r="56"
                              stroke="currentColor"
                              strokeWidth="12"
                              fill="transparent"
                              strokeDasharray="351.858"
                              initial={{ strokeDashoffset: 351.858 }}
                              animate={{ strokeDashoffset: 351.858 - (351.858 * (typeof analysis.score === "number" ? analysis.score : 0)) / 100 }}
                              transition={{ duration: 1.5, ease: "easeOut" }}
                              className={analysis.score >= 80 ? "text-green-500" : analysis.score >= 60 ? "text-yellow-500" : "text-[var(--cb-brand-500)]"}
                            />
                          </svg>
                          <span className="absolute text-3xl font-extrabold text-blue-700 dark:text-blue-400">
                            {typeof analysis.score === "number" ? <Counter to={analysis.score} /> : "—"}
                          </span>
                        </div>
                        <p className="mt-4 font-bold text-gray-800 dark:text-gray-200 text-lg">Résumé score</p>
                        <p className="mt-1 text-center text-xs text-[var(--cb-text-muted)]">
                          Measures skills, projects, education and experience found in the document.
                        </p>
                        <div className="mt-2 text-center">
                          <p className="text-sm font-bold text-[var(--cb-text)]">
                            {analysis.candidateType ||
                              (Number(analysis.experienceYears) > 0
                                ? `${analysis.experienceYears} year(s) of experience`
                                : "Experience not stated")}
                          </p>
                          {typeof analysis.experienceYears === "number" && (
                            <p className="text-xs text-[var(--cb-text-muted)] mt-1 font-medium">
                              Professional experience: {analysis.experienceYears} year{analysis.experienceYears === 1 ? "" : "s"}
                            </p>
                          )}
                        </div>
                      </div>

                      {/* Skills + Strengths + Suggested */}
                      <div className="w-full md:w-2/3 space-y-4">
                        <div>
                          <h4 className="text-sm font-bold text-[var(--cb-text)] uppercase tracking-wider mb-2 flex items-center">
                            <CheckCircle className="text-green-500 mr-2" size={16} /> Technical Skills
                          </h4>
                          <motion.div variants={staggerContainer(0.05)} initial="hidden" animate="show" className="flex flex-wrap gap-2">
                            {analysis.technicalSkills?.slice(0, 10).map((skill, i) => (
                              <motion.span variants={fadeIn("up")} key={i} className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-green-100 dark:bg-green-900/30 text-green-800 dark:text-green-300">
                                {skill}
                              </motion.span>
                            ))}
                          </motion.div>
                        </div>

                        {analysis.strengths?.length > 0 && (
                          <div className="pt-2">
                            <h4 className="text-sm font-bold text-[var(--cb-text)] uppercase tracking-wider mb-2 flex items-center">
                              <TrendingUp className="text-blue-500 mr-2" size={16} /> Strengths
                            </h4>
                            <ul className="text-sm text-[var(--cb-text-muted)] space-y-1 list-disc pl-5">
                              {analysis.strengths.slice(0, 3).map((s, i) => <li key={i}>{s}</li>)}
                            </ul>
                          </div>
                        )}

                        {analysis.education?.length > 0 && (
                          <div className="pt-2">
                            <h4 className="text-sm font-bold text-[var(--cb-text)] uppercase tracking-wider mb-2 flex items-center">
                              <Award className="text-purple-500 mr-2" size={16} /> Education
                            </h4>
                            <ul className="text-sm text-[var(--cb-text-muted)] space-y-2">
                              {analysis.education.map((edu, i) => (
                                <li key={i} className="bg-purple-50 dark:bg-purple-900/10 p-2 rounded-lg border border-purple-100 dark:border-purple-800">
                                  <span className="font-semibold">{edu.degree} {edu.field ? `in ${edu.field}` : ""}</span>
                                  <br/>
                                  <span className="text-xs text-gray-500">{edu.institution} {edu.year ? `(${edu.year})` : ""}</span>
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}

                        {analysis.projects?.length > 0 && (
                          <div className="pt-2">
                            <h4 className="text-sm font-bold text-[var(--cb-text)] uppercase tracking-wider mb-2 flex items-center">
                              <Activity className="text-indigo-500 mr-2" size={16} /> Projects
                            </h4>
                            <ul className="text-sm text-[var(--cb-text-muted)] space-y-2">
                              {analysis.projects.map((proj, i) => (
                                <li key={i} className="bg-indigo-50 dark:bg-indigo-900/10 p-2 rounded-lg border border-indigo-100 dark:border-indigo-800">
                                  <span className="font-semibold">{proj.name}</span>
                                  {proj.description && <p className="text-xs text-gray-500 mt-1 line-clamp-2">{proj.description}</p>}
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}

                        {analysis.suggestedSkills?.length > 0 && (
                          <div className="pt-2">
                            <h4 className="text-sm font-bold text-[var(--cb-text)] uppercase tracking-wider mb-2 flex items-center">
                              <AlertCircle className="text-red-500 mr-2" size={16} /> Skill Gaps
                            </h4>
                            <div className="flex flex-wrap gap-2">
                              {analysis.suggestedSkills.slice(0, 6).map((skill, i) => (
                                <span key={i} className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-red-100 dark:bg-red-900/30 text-red-800 dark:text-red-300">
                                  {skill}
                                </span>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Fix 3 — Application Pipeline driven by real status */}
            <div className="bg-[var(--cb-surface)] rounded-2xl shadow-sm border border-[var(--cb-border)] overflow-hidden">
              <div className="px-6 py-5 border-b border-[var(--cb-border)] bg-[var(--cb-surface-sunken)] flex justify-between items-center">
                <h3 className="text-lg font-bold text-[var(--cb-text)]">Your Application Pipeline</h3>
                <Link to="/applications/me" className="text-sm font-medium text-[var(--cb-brand-500)] hover:text-blue-500">View all</Link>
              </div>
              <div className="p-6">
                {applications.length === 0 ? (
                  <div className="text-center py-6">
                    <Award className="mx-auto h-10 w-10 text-gray-300 dark:text-gray-600 mb-3" />
                    <p className="text-sm text-[var(--cb-text-muted)]">No applications yet. Browse jobs and apply!</p>
                    <Link to="/job/getall" className="mt-3 inline-block text-sm font-medium text-[var(--cb-brand-500)] hover:underline">Browse Jobs →</Link>
                  </div>
                ) : (
                  <>
                    {/* Pipeline visual — driven by most recent application status */}
                    <div className="mb-2">
                      <p className="text-xs text-[var(--cb-text-muted)] mb-4">
                        Most recent: <span className="font-semibold text-[var(--cb-text)]">{mostRecentApp?.jobId?.title || mostRecentApp?.jobTitle || mostRecentApp?.name}</span>
                      </p>
                      {closedApplication && (
                        <p className="mb-4 rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-xs text-gray-700 dark:border-gray-700 dark:bg-gray-900/40 dark:text-gray-300">
                          This application is <strong>{mostRecentStatus}</strong>. The steps below show only what the employer recorded.
                        </p>
                      )}
                      <div className="relative">
                        <div className="absolute inset-0 flex items-center" aria-hidden="true">
                          <div className="w-full border-t border-[var(--cb-border)]"></div>
                        </div>
                        <div className="relative flex justify-between">
                          {STAGES.map((stage) => {
                            // Drawn only from recorded events, never inferred
                            // from the current stage.
                            const achieved = recordedStages.has(stage);
                            const active = mostRecentStatus === stage;
                            return (
                              <div key={stage} className="bg-[var(--cb-surface)] px-2 flex flex-col items-center">
                                <span className={`h-8 w-8 rounded-full flex items-center justify-center ring-4 transition-all duration-500 ${stageColor(stage, active, achieved)}`}>
                                  {achieved && <CheckCircle className="text-white" size={16} />}
                                </span>
                                <span className={`mt-2 text-xs font-medium ${achieved ? "text-[var(--cb-text)]" : "text-[var(--cb-text-faint)]"}`}>
                                  {stage}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    </div>

                    {/* Recent applications list */}
                    <div className="mt-6 space-y-0 divide-y divide-gray-100 dark:divide-gray-700">
                      {applications.slice(0, 3).map(app => (
                        <div key={app._id} className="flex justify-between items-center py-3">
                          <div>
                            <p className="text-sm font-medium text-[var(--cb-text)]">
                              {app.jobId?.title || app.name}
                              <span className="ml-2 text-xs font-normal text-[var(--cb-text-muted)]">
                                {app.jobId?.category || ""}
                              </span>
                            </p>
                            <p className="text-xs text-[var(--cb-text-muted)]">
                              {app.jobLocation || app.jobId?.location || "Location not listed"}
                              {app.match?.status === "scored"
                                ? ` · ${app.match.matchedCount} of ${app.match.requiredCount} required skills found`
                                : ""}
                            </p>
                          </div>
                          <span className={`px-2.5 py-0.5 rounded-full text-xs font-medium ${statusBadge(app.status || "Applied")}`}>
                            {app.status || "Applied"}
                          </span>
                        </div>
                      ))}
                    </div>
                  </>
                )}
              </div>
            </div>
          </motion.div>

          {/* Right Column */}
          <motion.div variants={fadeIn("left", 0.3)} initial="hidden" animate="show" className="space-y-8">

            {/* Top AI Matches */}
            <div className="bg-[var(--cb-surface)] rounded-2xl shadow-sm border border-[var(--cb-border)] overflow-hidden">
              <div className="px-6 py-5 border-b border-[var(--cb-border)] bg-[var(--cb-surface-sunken)]">
                <h3 className="text-lg font-bold text-[var(--cb-text)] flex items-center">
                  <Star className="mr-2 text-amber-500" size={20} /> Top AI Job Matches
                </h3>
              </div>
              <div className="p-0">
                {!analysis ? (
                  <div className="p-6 text-center text-sm text-[var(--cb-text-muted)]">
                    Upload your resume to see personalized AI job matches.
                  </div>
                ) : topMatches.length === 0 ? (
                  <div className="p-6 text-center text-sm text-[var(--cb-text-muted)]">
                    No skill-matched jobs found yet. <Link to="/job/getall" className="text-[var(--cb-brand-500)] hover:underline">Browse all jobs →</Link>
                  </div>
                ) : (
                  <ul className="divide-y divide-gray-100 dark:divide-gray-700">
                    {topMatches.map((job) => (
                      <li key={job._id} className="p-5 hover:bg-[var(--cb-surface-sunken)]/50 transition-colors">
                        <div className="flex justify-between items-start gap-2 mb-1">
                          <div className="min-w-0">
                            <p className="text-sm font-bold text-[var(--cb-text)]">{job.title}</p>
                            <p className="text-xs text-[var(--cb-text-muted)]">
                              {[job.companyName, job.city, job.country].filter(Boolean).join(" · ") || "Location not listed"}
                            </p>
                          </div>
                          <MatchBadge match={job.match} />
                        </div>
                        <Link to={`/job/${job._id}`} className="mt-2 text-xs font-medium text-[var(--cb-brand-500)] hover:text-blue-800 flex items-center">
                          View role <ChevronRight size={14} />
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
                <div className="p-4 border-t border-[var(--cb-border)] bg-[var(--cb-surface-sunken)] text-center">
                  <Link to="/job/getall" className="text-sm font-medium text-[var(--cb-brand-500)] hover:text-blue-500">
                    Explore all jobs →
                  </Link>
                </div>
              </div>
            </div>

            {/* AI Skill Gap Analysis */}
            {analysis?.suggestedSkills?.length > 0 && (
              <div className="bg-[var(--cb-surface)] rounded-2xl shadow-sm border border-[var(--cb-border)] overflow-hidden">
                <div className="px-6 py-5 border-b border-[var(--cb-border)] bg-[var(--cb-surface-sunken)]">
                  <h3 className="text-lg font-bold text-[var(--cb-text)]">AI Skill Gap Analysis</h3>
                </div>
                <div className="p-6">
                  <p className="text-sm text-[var(--cb-text-muted)] mb-4">
                    Based on your resume, learning these skills could unlock significantly more opportunities:
                  </p>
                  <ul className="space-y-2">
                    {analysis.suggestedSkills.slice(0, 5).map((skill, i) => (
                      <li key={i} className="flex items-start">
                        <XCircle className="text-red-400 mr-2 shrink-0 mt-0.5" size={16} />
                        <span className="text-sm text-[var(--cb-text)]">
                          <span className="font-semibold text-[var(--cb-text)]">{skill}</span>
                        </span>
                      </li>
                    ))}
                  </ul>
                  {analysis.weaknesses?.length > 0 && (
                    <div className="mt-5 pt-4 border-t border-[var(--cb-border)]">
                      <p className="text-xs font-bold text-[var(--cb-text)] uppercase tracking-wider mb-2">Areas to Improve</p>
                      <ul className="text-sm text-[var(--cb-text-muted)] space-y-1 list-disc pl-4">
                        {analysis.weaknesses.slice(0, 3).map((w, i) => <li key={i}>{w}</li>)}
                      </ul>
                    </div>
                  )}
                </div>
              </div>
            )}
          </motion.div>
        </div>
      </div>
    </section>
  );
};

export default CandidateDashboard;
