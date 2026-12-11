import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import api from "../../utils/api";
import toast from "react-hot-toast";
import { Bookmark, MapPin, Briefcase, ChevronRight } from "lucide-react";

// Saved jobs survive a refresh because they live in the database, not in the
// browser. A job that was closed after it was saved stays in the list and is
// labelled as closed.
const SavedJobs = () => {
  const [jobs, setJobs] = useState([]);
  const [state, setState] = useState("loading"); // loading | ready | error
  const [errorMessage, setErrorMessage] = useState("");

  const fetchSaved = async () => {
    setState("loading");
    setErrorMessage("");
    try {
      const res = await api.get("/job/saved");
      setJobs(res.data.jobs || []);
      setState("ready");
    } catch (error) {
      setState("error");
      setErrorMessage(
        error.response?.data?.message || "Saved jobs could not be loaded. Try again."
      );
    }
  };

  useEffect(() => {
    fetchSaved();
  }, []);

  const removeSaved = async (jobId) => {
    try {
      await api.delete(`/job/save/${jobId}`);
      setJobs((prev) => prev.filter((job) => job._id !== jobId));
      toast.success("Removed from saved jobs.");
    } catch (error) {
      toast.error(error.response?.data?.message || "Could not remove the saved job.");
    }
  };

  const isClosed = (job) =>
    job.expired || job.status === "Closed" || (job.deadline && new Date(job.deadline) < new Date());

  return (
    <section className="min-h-screen bg-gray-50 dark:bg-gray-900 transition-colors duration-300 py-12 px-4 sm:px-6 lg:px-8 mt-16">
      <div className="max-w-4xl mx-auto">
        <div className="mb-8">
          <h1 className="text-3xl sm:text-4xl font-extrabold text-gray-900 dark:text-white tracking-tight">
            Saved jobs
          </h1>
          <p className="mt-2 text-gray-500 dark:text-gray-400">
            Jobs you bookmarked. They stay here after a refresh.
          </p>
        </div>

        {state === "loading" ? (
          <div className="flex justify-center items-center h-48" role="status" aria-label="Loading saved jobs">
            <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-blue-600 dark:border-blue-400" />
          </div>
        ) : state === "error" ? (
          <div role="alert" className="text-center py-12 bg-white dark:bg-gray-800 rounded-2xl border border-red-200 dark:border-red-800">
            <h2 className="text-lg font-semibold text-red-700 dark:text-red-400">Could not load saved jobs</h2>
            <p className="mt-2 text-sm text-gray-600 dark:text-gray-400">{errorMessage}</p>
            <button
              onClick={fetchSaved}
              className="mt-6 inline-flex items-center px-5 py-2.5 rounded-lg text-sm font-bold text-white bg-blue-600 hover:bg-blue-700 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2"
            >
              Try again
            </button>
          </div>
        ) : jobs.length === 0 ? (
          <div className="text-center py-16 bg-white dark:bg-gray-800 rounded-2xl border border-gray-100 dark:border-gray-700">
            <Bookmark className="mx-auto h-12 w-12 text-gray-400 dark:text-gray-500 mb-4" />
            <h2 className="text-lg font-medium text-gray-900 dark:text-white">No saved jobs yet</h2>
            <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
              Open a job and select “Save job” to keep it here.
            </p>
            <Link
              to="/job/getall"
              className="mt-6 inline-flex items-center px-5 py-2.5 rounded-lg text-sm font-bold text-white bg-blue-600 hover:bg-blue-700 transition-colors"
            >
              Browse jobs
            </Link>
          </div>
        ) : (
          <ul className="space-y-4">
            {jobs.map((job) => (
              <li
                key={job._id}
                className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-100 dark:border-gray-700 p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center gap-4"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-lg font-bold text-gray-900 dark:text-white">{job.title}</h2>
                    {isClosed(job) && (
                      <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-300">
                        Closed
                      </span>
                    )}
                  </div>
                  <p className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-gray-600 dark:text-gray-300">
                    <span className="flex items-center">
                      <MapPin className="w-4 h-4 mr-1 text-gray-400" />
                      {[job.city, job.country].filter(Boolean).join(", ") || "Location not set"}
                    </span>
                    <span className="flex items-center">
                      <Briefcase className="w-4 h-4 mr-1 text-gray-400" />
                      {job.jobType || "Full-time"}
                    </span>
                    {job.category && <span>{job.category}</span>}
                  </p>
                  {isClosed(job) && (
                    <p className="mt-2 text-xs text-red-600 dark:text-red-400">
                      This job no longer accepts new applications. Your existing application is still tracked.
                    </p>
                  )}
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    onClick={() => removeSaved(job._id)}
                    className="px-3 py-2 rounded-lg text-sm font-medium text-gray-600 dark:text-gray-300 bg-gray-100 dark:bg-gray-700 hover:bg-gray-200 dark:hover:bg-gray-600 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                  >
                    Remove
                  </button>
                  <Link
                    to={`/job/${job._id}`}
                    className="inline-flex items-center px-4 py-2 rounded-lg text-sm font-bold text-white bg-blue-600 hover:bg-blue-700 transition-colors"
                  >
                    View job <ChevronRight className="ml-1 w-4 h-4" />
                  </Link>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
};

export default SavedJobs;
