import React, { useContext, useEffect, useState } from "react";
import { Context } from "../../main";
import api from "../../utils/api";
import toast from "react-hot-toast";
import { Link } from "react-router-dom";
import { User, Mail, Phone, ShieldCheck, FileText, Save, Loader2 } from "lucide-react";
import { motion } from "framer-motion";
import { fadeIn } from "../../utils/animations";

/**
 * Profile page, shared by both roles (Job Seeker and Employer).
 *
 * It shows the account as the API returns it and lets the user edit the three
 * fields the API allows (name, email, phone). The resume is read-only here:
 * uploading it belongs to the candidate dashboard, where the AI analysis is
 * triggered, and the URL is what makes the uploaded file viewable again.
 */
const Profile = () => {
  const { user, setUser, authLoading } = useContext(Context);

  const [form, setForm] = useState({ name: "", email: "", phone: "" });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  // Seed the form from the authenticated user once auth has resolved.
  useEffect(() => {
    if (!user?.email) return;
    setForm({
      name: user.name || "",
      email: user.email || "",
      phone: user.phone != null ? String(user.phone) : "",
    });
  }, [user]);

  const handleChange = (event) => {
    const { name, value } = event.target;
    setForm((previous) => ({ ...previous, [name]: value }));
    setError("");
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      const payload = {
        name: form.name.trim(),
        email: form.email.trim(),
        phone: form.phone.trim(),
      };
      const { data } = await api.put("/user/update-profile", payload);
      // Merge so resume/resumeText from the token session survive the update.
      setUser((previous) => ({ ...previous, ...data.user }));
      toast.success(data.message || "Profile updated successfully !");
    } catch (err) {
      const message = err.response?.data?.message || "Could not update your profile. Please try again.";
      setError(message);
      toast.error(message);
    } finally {
      setSaving(false);
    }
  };

  if (authLoading) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center">
        <div className="h-10 w-10 animate-spin rounded-full border-4 border-blue-600 border-t-transparent" />
      </div>
    );
  }

  const isEmployer = user?.role === "Employer";

  return (
    <section className="min-h-screen bg-gray-50 dark:bg-gray-900 transition-colors duration-300 py-12 px-4 sm:px-6 lg:px-8 mt-16">
      <motion.div
        variants={fadeIn("up")}
        initial="hidden"
        animate="show"
        className="max-w-3xl mx-auto"
      >
        <div className="mb-8">
          <h1 className="text-3xl font-extrabold text-gray-900 dark:text-white tracking-tight">
            My Profile
          </h1>
          <p className="mt-1 text-gray-500 dark:text-gray-400">
            Keep your account details up to date — they are used on every application you send
            {isEmployer ? " and shown to candidates you contact." : "."}
          </p>
        </div>

        <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-sm border border-gray-100 dark:border-gray-700 overflow-hidden">
          <div className="px-6 py-5 border-b border-gray-100 dark:border-gray-700 bg-gray-50 dark:bg-gray-900/40 flex items-center justify-between">
            <h2 className="text-lg font-bold text-gray-900 dark:text-white flex items-center">
              <User className="mr-2 text-blue-600 dark:text-blue-400" size={20} />
              Account details
            </h2>
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-blue-100 dark:bg-blue-900/30 text-blue-800 dark:text-blue-300">
              <ShieldCheck size={14} /> {user?.role || "—"}
            </span>
          </div>

          <form onSubmit={handleSubmit} className="p-6 space-y-6">
            <div>
              <label htmlFor="name" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                Full name
              </label>
              <div className="relative">
                <User className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={16} aria-hidden="true" />
                <input
                  id="name"
                  name="name"
                  type="text"
                  value={form.name}
                  onChange={handleChange}
                  required
                  minLength={3}
                  maxLength={30}
                  className="w-full pl-9 pr-3 py-2.5 rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-900 dark:text-white text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>

            <div>
              <label htmlFor="email" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                Email
              </label>
              <div className="relative">
                <Mail className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={16} aria-hidden="true" />
                <input
                  id="email"
                  name="email"
                  type="email"
                  value={form.email}
                  onChange={handleChange}
                  required
                  className="w-full pl-9 pr-3 py-2.5 rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-900 dark:text-white text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                This is the address you sign in with.
              </p>
            </div>

            <div>
              <label htmlFor="phone" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                Phone number
              </label>
              <div className="relative">
                <Phone className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={16} aria-hidden="true" />
                <input
                  id="phone"
                  name="phone"
                  type="tel"
                  inputMode="numeric"
                  pattern="[0-9]{10,15}"
                  title="10 to 15 digits"
                  value={form.phone}
                  onChange={handleChange}
                  required
                  className="w-full pl-9 pr-3 py-2.5 rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-900 dark:text-white text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>

            {error && (
              <p role="alert" className="text-sm text-red-600 dark:text-red-400">
                {error}
              </p>
            )}

            <div className="flex items-center justify-between border-t border-gray-100 dark:border-gray-700 pt-5">
              <Link
                to={isEmployer ? "/recruiter/dashboard" : "/candidate/dashboard"}
                className="text-sm font-medium text-gray-500 dark:text-gray-400 hover:text-blue-600 dark:hover:text-blue-400"
              >
                Back to dashboard
              </Link>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center px-5 py-2.5 rounded-lg text-sm font-bold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-60 disabled:cursor-not-allowed transition-colors focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2"
              >
                {saving ? (
                  <>
                    <Loader2 className="animate-spin mr-2" size={16} /> Saving...
                  </>
                ) : (
                  <>
                    <Save className="mr-2" size={16} /> Save changes
                  </>
                )}
              </button>
            </div>
          </form>
        </div>

        {!isEmployer && (
          <div className="mt-6 bg-white dark:bg-gray-800 rounded-2xl shadow-sm border border-gray-100 dark:border-gray-700 overflow-hidden">
            <div className="px-6 py-5 border-b border-gray-100 dark:border-gray-700 bg-gray-50 dark:bg-gray-900/40">
              <h2 className="text-lg font-bold text-gray-900 dark:text-white flex items-center">
                <FileText className="mr-2 text-blue-600 dark:text-blue-400" size={20} />
                Resume
              </h2>
            </div>
            <div className="p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <div>
                {user?.resume?.url ? (
                  <>
                    <p className="text-sm font-medium text-gray-900 dark:text-white">
                      Your resume is attached to every application.
                    </p>
                    <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                      Replace it any time from the dashboard — the AI analysis re-runs on upload.
                    </p>
                  </>
                ) : (
                  <>
                    <p className="text-sm font-medium text-gray-900 dark:text-white">No resume uploaded yet.</p>
                    <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                      Upload a PDF to unlock match scores, skill-gap analysis and interview prep.
                    </p>
                  </>
                )}
              </div>
              <div className="flex gap-3 shrink-0">
                {user?.resume?.url && (
                  <a
                    href={user.resume.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center px-4 py-2 rounded-lg text-sm font-semibold border border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors"
                  >
                    View resume
                  </a>
                )}
                <Link
                  to="/candidate/dashboard"
                  className="inline-flex items-center px-4 py-2 rounded-lg text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 transition-colors"
                >
                  {user?.resume?.url ? "Replace resume" : "Upload resume"}
                </Link>
              </div>
            </div>
          </div>
        )}
      </motion.div>
    </section>
  );
};

export default Profile;
