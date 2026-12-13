import React, { useEffect, useRef, useState } from "react";
import api from "../../utils/api";
import toast from "react-hot-toast";
import { Link } from "react-router-dom";
import { Context } from "../../main";
import Select from "react-select";
import Modal from "../ui/Modal";
import { formatSalary } from "../../utils/format";
import WorkspaceHeader from "../ui/WorkspaceHeader";
import Stepper from "../ui/Stepper";

const DRAFT_KEY = "cb-job-draft";

const CURRENCY_OPTIONS = ["INR", "USD", "EUR", "GBP", "AUD", "CAD", "SGD", "AED"];
const PAY_PERIOD_OPTIONS = ["Year", "Month", "Day", "Hour", "Project"];
const WORK_MODE_OPTIONS = ["On-site", "Hybrid", "Remote"];

// Static comprehensive list of countries
const countryOptions = [
  "Afghanistan", "Albania", "Algeria", "Andorra", "Angola", "Antigua and Barbuda", "Argentina", "Armenia", "Australia", "Austria", "Azerbaijan", "Bahamas", "Bahrain", "Bangladesh", "Barbados", "Belarus", "Belgium", "Belize", "Benin", "Bhutan", "Bolivia", "Bosnia and Herzegovina", "Botswana", "Brazil", "Brunei", "Bulgaria", "Burkina Faso", "Burundi", "Cabo Verde", "Cambodia", "Cameroon", "Canada", "Central African Republic", "Chad", "Chile", "China", "Colombia", "Comoros", "Congo", "Costa Rica", "Croatia", "Cuba", "Cyprus", "Czech Republic", "Denmark", "Djibouti", "Dominica", "Dominican Republic", "East Timor", "Ecuador", "Egypt", "El Salvador", "Equatorial Guinea", "Eritrea", "Estonia", "Eswatini", "Ethiopia", "Fiji", "Finland", "France", "Gabon", "Gambia", "Georgia", "Germany", "Ghana", "Greece", "Grenada", "Guatemala", "Guinea", "Guinea-Bissau", "Guyana", "Haiti", "Honduras", "Hungary", "Iceland", "India", "Indonesia", "Iran", "Iraq", "Ireland", "Israel", "Italy", "Jamaica", "Japan", "Jordan", "Kazakhstan", "Kenya", "Kiribati", "Korea, North", "Korea, South", "Kosovo", "Kuwait", "Kyrgyzstan", "Laos", "Latvia", "Lebanon", "Lesotho", "Liberia", "Libya", "Liechtenstein", "Lithuania", "Luxembourg", "Madagascar", "Malawi", "Malaysia", "Maldives", "Mali", "Malta", "Marshall Islands", "Mauritania", "Mauritius", "Mexico", "Micronesia", "Moldova", "Monaco", "Mongolia", "Montenegro", "Morocco", "Mozambique", "Myanmar", "Namibia", "Nauru", "Nepal", "Netherlands", "New Zealand", "Nicaragua", "Niger", "Nigeria", "North Macedonia", "Norway", "Oman", "Pakistan", "Palau", "Panama", "Papua New Guinea", "Paraguay", "Peru", "Philippines", "Poland", "Portugal", "Qatar", "Romania", "Russia", "Rwanda", "Saint Kitts and Nevis", "Saint Lucia", "Saint Vincent and the Grenadines", "Samoa", "San Marino", "Sao Tome and Principe", "Saudi Arabia", "Senegal", "Serbia", "Seychelles", "Sierra Leone", "Singapore", "Slovakia", "Slovenia", "Solomon Islands", "Somalia", "South Africa", "South Sudan", "Spain", "Sri Lanka", "Sudan", "Suriname", "Sweden", "Switzerland", "Syria", "Taiwan", "Tajikistan", "Tanzania", "Thailand", "Togo", "Tonga", "Trinidad and Tobago", "Tunisia", "Turkey", "Turkmenistan", "Tuvalu", "Uganda", "Ukraine", "United Arab Emirates", "United Kingdom", "United States", "Uruguay", "Uzbekistan", "Vanuatu", "Vatican City", "Venezuela", "Vietnam", "Yemen", "Zambia", "Zimbabwe"
].map(c => ({ value: c, label: c }));

const PostJob = () => {
  const [title, setTitle] = useState("");
  // The employer's public company name, separate from the account.
  const [companyName, setCompanyName] = useState("");
  // Salary stores an explicit currency and pay period, so no screen has to
  // guess a symbol from the location.
  const [currency, setCurrency] = useState("INR");
  const [payPeriod, setPayPeriod] = useState("Year");
  const [workMode, setWorkMode] = useState("On-site");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState("");
  const [country, setCountry] = useState(null);
  const [city, setCity] = useState("");
  const [location, setLocation] = useState("");
  const [salaryFrom, setSalaryFrom] = useState("");
  const [salaryTo, setSalaryTo] = useState("");
  const [fixedSalary, setFixedSalary] = useState("");
  const [salaryType, setSalaryType] = useState("default");
  const [requiredSkills, setRequiredSkills] = useState("");
  const [jobType, setJobType] = useState("Full-time");
  const [experienceLevel, setExperienceLevel] = useState("Entry");
  const [deadline, setDeadline] = useState(""); // optional application deadline
  const [submitting, setSubmitting] = useState(false);
  // Field-level errors, shown next to the field they belong to.
  const [errors, setErrors] = useState({});
  // The job that the server confirmed. Shows the success panel with a link.
  const [created, setCreated] = useState(null);
  const [previewOpen, setPreviewOpen] = useState(false);
  // The editor has three short steps instead of one long page: role, details,
  // then a review with the candidate preview and the publish action.
  const [step, setStep] = useState(1);
  // A ref, not only state: two clicks in the same tick both read the old
  // state value, so the state guard alone can let a duplicate request through.
  const submitLock = useRef(false);
  // Draft safety: the form is kept in this browser while the employer types,
  // so a reload or a wrong click cannot lose the work.
  const [draftSavedAt, setDraftSavedAt] = useState(null);
  const [restoredDraft, setRestoredDraft] = useState(null);
  const draftReady = useRef(false);

  useEffect(() => {
    // The flag must be set on every path. An early return here used to leave
    // it false, which silently turned the autosave off for a first visit.
    try {
      const raw = localStorage.getItem(DRAFT_KEY);
      const draft = raw ? JSON.parse(raw) : null;
      if (draft?.title) {
      setTitle(draft.title || "");
      setCompanyName(draft.companyName || "");
      setDescription(draft.description || "");
      setCategory(draft.category || "");
      if (draft.country) setCountry({ value: draft.country, label: draft.country });
      setCity(draft.city || "");
      setLocation(draft.location || "");
      setSalaryFrom(draft.salaryFrom || "");
      setSalaryTo(draft.salaryTo || "");
      setFixedSalary(draft.fixedSalary || "");
      setSalaryType(draft.salaryType || "default");
      setCurrency(draft.currency || "INR");
      setPayPeriod(draft.payPeriod || "Year");
      setWorkMode(draft.workMode || "On-site");
      setRequiredSkills(draft.requiredSkills || "");
      setJobType(draft.jobType || "Full-time");
      setExperienceLevel(draft.experienceLevel || "Entry");
      setDeadline(draft.deadline || "");
      setRestoredDraft(draft.savedAt ? new Date(draft.savedAt) : new Date());
      }
    } catch {
      /* an unreadable draft is ignored; the form stays empty */
    } finally {
      draftReady.current = true;
    }
  }, []);

  useEffect(() => {
    if (!draftReady.current || created) return undefined;
    const hasWork = Boolean(title || companyName || description || category || city || requiredSkills);
    if (!hasWork) return undefined;
    const timer = setTimeout(() => {
      const savedAt = new Date();
      try {
        localStorage.setItem(
          DRAFT_KEY,
          JSON.stringify({
            title, companyName, description, category, country: country?.value || "",
            city, location, salaryFrom, salaryTo, fixedSalary, salaryType, currency,
            payPeriod, workMode, requiredSkills, jobType, experienceLevel, deadline,
            savedAt: savedAt.toISOString(),
          })
        );
        setDraftSavedAt(savedAt);
      } catch {
        /* storage may be full; typing must keep working */
      }
    }, 700);
    return () => clearTimeout(timer);
  }, [
    title, companyName, description, category, country, city, location, salaryFrom,
    salaryTo, fixedSalary, salaryType, currency, payPeriod, workMode, requiredSkills,
    jobType, experienceLevel, deadline, created,
  ]);

  // A half-written posting is protected from an accidental tab close.
  useEffect(() => {
    const dirty = !created && Boolean(title || description || requiredSkills);
    if (!dirty) return undefined;
    const handler = (event) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [title, description, requiredSkills, created]);

  const clearDraft = () => {
    try {
      localStorage.removeItem(DRAFT_KEY);
    } catch {
      /* ignore */
    }
    setDraftSavedAt(null);
    setRestoredDraft(null);
  };

  const validate = () => {
    const next = {};
    if (!title.trim()) next.title = "Please enter a job title.";
    else if (title.trim().length < 3) next.title = "Title must have at least 3 characters.";
    else if (title.trim().length > 120) next.title = "Title cannot exceed 120 characters.";
    if (!companyName.trim()) next.companyName = "Please enter the company name candidates will see.";
    if (!category) next.category = "Please select a category.";
    if (!country) next.country = "Please select a country.";
    if (!city.trim()) next.city = "Please enter a city.";
    if (!location.trim()) next.location = "Please enter the location or write Remote.";
    if (!requiredSkills.trim()) next.requiredSkills = "Please list at least one required skill.";
    if (!description.trim()) next.description = "Please enter a job description.";
    else if (description.trim().length < 30) next.description = "Description must have at least 30 characters.";
    else if (description.trim().length > 8000) next.description = "Description cannot exceed 8000 characters.";
    if (salaryType === "default") next.salaryType = "Please select a salary type.";
    for (const [key, value] of [
      ["fixedSalary", salaryType === "Fixed Salary" ? fixedSalary : 1],
      ["salaryFrom", salaryType === "Ranged Salary" ? salaryFrom : 1],
      ["salaryTo", salaryType === "Ranged Salary" ? salaryTo : 1],
    ]) {
      if (salaryType !== "default" && (value === "" || value === null || Number(value) <= 0 || !Number.isFinite(Number(value)))) {
        next.salaryType = "Salary amounts must be positive numbers.";
        break;
      }
    }
    if (salaryType === "Ranged Salary" && salaryFrom && salaryTo && Number(salaryFrom) > Number(salaryTo)) {
      next.salaryType = "The minimum salary cannot be higher than the maximum.";
    }
    return next;
  };

  const handleJobPost = async (e, status = "Published") => {
    e?.preventDefault();
    if (submitLock.current) return; // block a second submit from a double-click

    if (status === "Draft") {
      // A draft only needs a title. Everything else can come later.
      if (!title.trim()) {
        setErrors({ title: "Add a title before you save a draft." });
        toast.error("Add a title before you save a draft.");
        document.getElementById("job-field-title")?.focus();
        return;
      }
      setErrors({});
    } else {
      const found = validate();
      setErrors(found);
      if (Object.keys(found).length > 0) {
        toast.error("Please fix the marked fields.");
        const first = document.getElementById(`job-field-${Object.keys(found)[0]}`);
        if (first && first.focus) first.focus();
        return;
      }

      if (salaryType === "Fixed Salary") {
        setSalaryFrom("");
        setSalaryTo("");
      } else if (salaryType === "Ranged Salary") {
        setFixedSalary("");
      }
    }
    
    submitLock.current = true;
    setSubmitting(true);
    try {
      // Empty fields are left out, so a draft can be saved while incomplete.
      const payload = { title: title.trim(), status, jobType, experienceLevel, workMode };
      // Currency and pay period are sent together with any amount, so the
      // stored job is unambiguous.
      if (salaryType === "Fixed Salary" || salaryType === "Ranged Salary") {
        payload.currency = currency;
        payload.payPeriod = payPeriod;
      }
      if (companyName.trim()) payload.companyName = companyName.trim();
      if (description.trim()) payload.description = description.trim();
      if (category) payload.category = category;
      if (country) payload.country = country.value;
      if (city.trim()) payload.city = city.trim();
      if (location.trim()) payload.location = location.trim();
      if (requiredSkills.trim()) {
        payload.requiredSkills = requiredSkills.split(",").map((s) => s.trim()).filter(Boolean);
      }

      // Optional deadline: "YYYY-MM-DD" means "applications close at the end
      // of that day" in the employer's timezone, stored as an absolute UTC
      // instant. Jobs without one stay open forever.
      if (deadline) {
        payload.deadline = new Date(`${deadline}T23:59:59`).toISOString();
      }

      if (salaryType === "Fixed Salary" && fixedSalary) {
        payload.fixedSalary = fixedSalary;
      } else if (salaryType === "Ranged Salary" && salaryFrom && salaryTo) {
        payload.salaryFrom = salaryFrom;
        payload.salaryTo = salaryTo;
      }

      const res = await api.post("/job/post", payload, { 
        headers: { "Content-Type": "application/json" } 
      });
      toast.success(res.data.message);
      // Keep the form values and show the confirmed job with a direct link.
      setCreated(res.data.job);
      // The work is on the server now, so the local draft is no longer needed.
      clearDraft();
    } catch (err) {
      // Every value the employer typed stays in the form, so a recoverable
      // failure (network drop, server error) can be sent again as it is.
      toast.error(err.response?.data?.message || "Failed to post job. Your input is kept — try again.");
    } finally {
      submitLock.current = false;
      setSubmitting(false);
    }
  };

  const resetForm = () => {
    setCreated(null);
    setStep(1);
    setTitle("");
    setCompanyName("");
    setCurrency("INR");
    setPayPeriod("Year");
    setWorkMode("On-site");
    setDescription("");
    setCategory("");
    setCountry(null);
    setCity("");
    setLocation("");
    setSalaryFrom("");
    setSalaryTo("");
    setFixedSalary("");
    setSalaryType("default");
    setRequiredSkills("");
    setJobType("Full-time");
    setExperienceLevel("Entry");
    setDeadline("");
    setErrors({});
  };

  // Which fields belong to which step. Continue only checks the current step,
  // so an employer is never blocked by a field they have not reached yet.
  const STEP_FIELDS = {
    1: ["title", "companyName", "category", "country", "city", "location"],
    2: ["requiredSkills", "description", "salaryType"],
  };

  const nextStep = () => {
    const allErrors = validate();
    const scoped = Object.fromEntries(
      Object.entries(allErrors).filter(([key]) => (STEP_FIELDS[step] || []).includes(key))
    );
    setErrors((prev) => ({ ...prev, ...scoped }));
    if (Object.keys(scoped).length > 0) {
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }
    setStep(Math.min(3, step + 1));
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const previousStep = () => {
    setStep(Math.max(1, step - 1));
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  // Custom styles for react-select to match tailwind
  const selectStyles = {
    control: (base, state) => ({
      ...base,
      padding: '4px',
      borderRadius: '0.5rem',
      borderColor: state.isFocused ? '#3b82f6' : '#d1d5db',
      backgroundColor: 'transparent',
      boxShadow: state.isFocused ? '0 0 0 2px rgba(59, 130, 246, 0.5)' : 'none',
      '&:hover': {
        borderColor: state.isFocused ? '#3b82f6' : '#9ca3af'
      }
    }),
    menu: (base) => ({
      ...base,
      borderRadius: '0.5rem',
      overflow: 'hidden',
      zIndex: 50
    }),
    option: (base, state) => ({
      ...base,
      backgroundColor: state.isSelected ? '#3b82f6' : state.isFocused ? '#eff6ff' : 'white',
      color: state.isSelected ? 'white' : '#111827',
      '&:active': {
        backgroundColor: '#3b82f6',
        color: 'white'
      }
    })
  };

  return (
    <section className="min-h-screen bg-[var(--cb-bg)] py-10 px-4 sm:px-6 lg:px-8 mt-16 transition-colors duration-300">
      <div className="max-w-4xl mx-auto">
        <WorkspaceHeader
          eyebrow="Job editor"
          title="Post a job"
          description="Start with the role and the company. A draft can be incomplete, and it stays private until you publish it."
          actions={
            <Link
              to="/job/me"
              className="inline-flex items-center rounded-lg border border-[var(--cb-border)] px-4 py-2.5 text-sm font-semibold text-[var(--cb-text)] hover:bg-[var(--cb-surface-sunken)]"
            >
              My jobs
            </Link>
          }
          className="mb-6"
        />
      <div className="bg-[var(--cb-surface)] rounded-2xl shadow-xl overflow-hidden border border-[var(--cb-border)]">

        {created ? (
          <div className="px-6 py-10 sm:p-10">
            <div className="rounded-xl border border-green-200 dark:border-green-800 bg-green-50 dark:bg-green-900/20 p-6">
              <h4 className="text-xl font-bold text-green-900 dark:text-green-300">
                {created.status === "Draft" ? "Draft saved" : "Job published"}
              </h4>
              <p className="mt-1 text-sm text-green-800 dark:text-green-400">
                {created.status === "Draft"
                  ? `“${created.title}” is a private draft. Only you can see it until you publish it.`
                  : `The server saved “${created.title}”. Candidates can now find and apply to it.`}
              </p>
              <div className="mt-5 flex flex-col sm:flex-row gap-3">
                {created.status !== "Draft" && (
                  <Link
                    to={`/job/${created._id}`}
                    className="inline-flex justify-center items-center px-5 py-2.5 rounded-lg text-sm font-bold text-white bg-blue-600 hover:bg-blue-700 transition-colors"
                  >
                    Open the public job page
                  </Link>
                )}
                <Link
                  to="/job/me"
                  className="inline-flex justify-center items-center px-5 py-2.5 rounded-lg text-sm font-bold text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-900/30 border border-blue-200 dark:border-blue-800 hover:bg-blue-100 dark:hover:bg-blue-900/50 transition-colors"
                >
                  Manage in My Jobs
                </Link>
                <button
                  type="button"
                  onClick={resetForm}
                  className="inline-flex justify-center items-center px-5 py-2.5 rounded-lg text-sm font-medium text-gray-700 dark:text-gray-200 bg-white dark:bg-gray-800 border border-gray-300 dark:border-gray-600 hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors"
                >
                  Post another job
                </button>
              </div>
            </div>
          </div>
        ) : (
        <form onSubmit={handleJobPost} noValidate className="px-6 py-8 sm:p-10 space-y-8">
          {restoredDraft && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-sm dark:border-blue-800 dark:bg-blue-900/20">
              <p className="text-blue-900 dark:text-blue-200">
                Your unsent draft was restored from this browser
                {restoredDraft ? ` (${restoredDraft.toLocaleString()})` : ""}.
              </p>
              <button
                type="button"
                onClick={() => {
                  clearDraft();
                  resetForm();
                }}
                className="rounded-lg border border-blue-300 px-3 py-1.5 text-xs font-semibold text-blue-800 hover:bg-blue-100 dark:border-blue-700 dark:text-blue-200 dark:hover:bg-blue-900/40"
              >
                Start fresh
              </button>
            </div>
          )}
          <Stepper
            steps={[
              { id: "role", label: "Role" },
              { id: "details", label: "Pay and skills" },
              { id: "review", label: "Review" },
            ]}
            current={step - 1}
          />

          {/* Live preview on the review step: mirrors the form state so an
              employer sees the candidate-facing card before publishing. */}
          {step === 3 && (
          <div className="rounded-xl border border-dashed border-[var(--cb-brand-500)]/40 bg-[var(--cb-brand-500)]/5 p-5">
            <p className="text-xs font-semibold uppercase tracking-wider text-blue-700 dark:text-blue-300 mb-2">Candidate preview</p>
            <h4 className="text-xl font-bold text-gray-900 dark:text-white">{title || "Job title"}</h4>
            <p className="text-sm text-blue-600 dark:text-blue-400">{category || "Category"}</p>
            <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-sm text-gray-600 dark:text-gray-300">
              <span>{[city, country?.value].filter(Boolean).join(", ") || "Location"}</span>
              <span aria-hidden="true">·</span>
              <span>{workMode} · {jobType} · {experienceLevel}</span>
              <span aria-hidden="true">·</span>
              <span>
                {formatSalary({
                  fixedSalary: salaryType === "Fixed Salary" ? fixedSalary : null,
                  salaryFrom: salaryType === "Ranged Salary" ? salaryFrom : null,
                  salaryTo: salaryType === "Ranged Salary" ? salaryTo : null,
                  currency,
                  payPeriod,
                })}
              </span>
            </div>
            {requiredSkills ? (
              <div className="mt-3 flex flex-wrap gap-2">
                {requiredSkills.split(",").map((s) => s.trim()).filter(Boolean).map((skill, i) => (
                  <span key={i} className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-indigo-100 dark:bg-indigo-900/30 text-indigo-800 dark:text-indigo-300">{skill}</span>
                ))}
              </div>
            ) : null}
            {description ? (
              <p className="mt-3 text-sm text-gray-600 dark:text-gray-300 line-clamp-3 whitespace-pre-wrap">{description}</p>
            ) : (
              <p className="mt-3 text-sm text-gray-400 dark:text-gray-500 italic">Your description will appear here.</p>
            )}
            {deadline && (
              <p className="mt-3 text-xs font-medium text-amber-600 dark:text-amber-400">Applications close {new Date(`${deadline}T00:00:00`).toLocaleDateString()}</p>
            )}
          </div>
          )}

          {step === 1 && (
          <div className="grid grid-cols-1 gap-y-6 gap-x-4 sm:grid-cols-2">
            
            <div className="sm:col-span-1">
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Job Title</label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full rounded-lg border-gray-300 dark:border-gray-600 bg-gray-50 dark:bg-gray-700 dark:text-white border px-4 py-2.5 focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all"
                placeholder="e.g. Senior Software Engineer"
                id="job-field-title"
                aria-invalid={Boolean(errors.title)}
                required
              />
              {errors.title && <p role="alert" className="mt-1 text-sm text-red-600 dark:text-red-400">{errors.title}</p>}
            </div>

            <div className="sm:col-span-1">
              <label htmlFor="job-field-companyName" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Company name</label>
              <input
                type="text"
                id="job-field-companyName"
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
                className="w-full rounded-lg border-gray-300 dark:border-gray-600 bg-gray-50 dark:bg-gray-700 dark:text-white border px-4 py-2.5 focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all"
                placeholder="The name candidates will see"
                aria-invalid={Boolean(errors.companyName)}
                required
              />
              {errors.companyName && <p role="alert" className="mt-1 text-sm text-red-600 dark:text-red-400">{errors.companyName}</p>}
            </div>

            <div className="sm:col-span-1">
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Category</label>
              <select
                value={category}
                id="job-field-category"
                aria-invalid={Boolean(errors.category)}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full rounded-lg border-gray-300 dark:border-gray-600 bg-gray-50 dark:bg-gray-700 dark:text-white border px-4 py-2.5 focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all"
                required
              >
                <option value="">Select Category</option>
                <option value="Graphics & Design">Graphics & Design</option>
                <option value="Mobile App Development">Mobile App Development</option>
                <option value="Frontend Web Development">Frontend Web Development</option>
                <option value="Business Development Executive">Business Development Executive</option>
                <option value="Account & Finance">Account & Finance</option>
                <option value="Artificial Intelligence">Artificial Intelligence</option>
                <option value="Video Animation">Video Animation</option>
                <option value="MEAN Stack Development">MEAN STACK Development</option>
                <option value="MERN Stack Development">MERN STACK Development</option>
                <option value="Data Entry Operator">Data Entry Operator</option>
              </select>
              {errors.category && <p role="alert" className="mt-1 text-sm text-red-600 dark:text-red-400">{errors.category}</p>}
            </div>

            <div className="sm:col-span-1">
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Country</label>
              <div id="job-field-country" tabIndex={-1}>
                <Select
                  inputId="job-field-country-input"
                  options={countryOptions}
                  value={country}
                  onChange={setCountry}
                  placeholder="Search Country..."
                  styles={selectStyles}
                  classNamePrefix="react-select"
                  aria-invalid={Boolean(errors.country)}
                />
              </div>
              {errors.country && <p role="alert" className="mt-1 text-sm text-red-600 dark:text-red-400">{errors.country}</p>}
            </div>

            <div className="sm:col-span-1">
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">City</label>
              <input
                type="text"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="w-full rounded-lg border-gray-300 dark:border-gray-600 bg-gray-50 dark:bg-gray-700 dark:text-white border px-4 py-2.5 focus:ring-2 focus:ring-blue-500 transition-all"
                placeholder="City"
                id="job-field-city"
                aria-invalid={Boolean(errors.city)}
                required
              />
              {errors.city && <p role="alert" className="mt-1 text-sm text-red-600 dark:text-red-400">{errors.city}</p>}
            </div>

            <div className="sm:col-span-1">
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Location Details</label>
              <input
                type="text"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                className="w-full rounded-lg border-gray-300 dark:border-gray-600 bg-gray-50 dark:bg-gray-700 dark:text-white border px-4 py-2.5 focus:ring-2 focus:ring-blue-500 transition-all"
                placeholder="Office Address or 'Remote'"
                id="job-field-location"
                aria-invalid={Boolean(errors.location)}
                required
              />
              {errors.location && <p role="alert" className="mt-1 text-sm text-red-600 dark:text-red-400">{errors.location}</p>}
            </div>

          </div>
          )}

          {step === 2 && (
          <div className="grid grid-cols-1 gap-y-6 gap-x-4 sm:grid-cols-2">
            <div className="sm:col-span-1">
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Required Skills</label>
              <input
                type="text"
                value={requiredSkills}
                onChange={(e) => setRequiredSkills(e.target.value)}
                className="w-full rounded-lg border-gray-300 dark:border-gray-600 bg-gray-50 dark:bg-gray-700 dark:text-white border px-4 py-2.5 focus:ring-2 focus:ring-blue-500 transition-all"
                placeholder="React, Node.js, Python"
                id="job-field-requiredSkills"
                aria-invalid={Boolean(errors.requiredSkills)}
                required
              />
              {errors.requiredSkills && <p role="alert" className="mt-1 text-sm text-red-600 dark:text-red-400">{errors.requiredSkills}</p>}
            </div>

            <div className="sm:col-span-1">
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Job Type</label>
              <select
                value={jobType}
                id="job-field-job-type"
                onChange={(e) => setJobType(e.target.value)}
                className="w-full rounded-lg border-gray-300 dark:border-gray-600 bg-gray-50 dark:bg-gray-700 dark:text-white border px-4 py-2.5 focus:ring-2 focus:ring-blue-500 transition-all"
              >
                <option value="Full-time">Full-time</option>
                <option value="Part-time">Part-time</option>
                <option value="Contract">Contract</option>
                <option value="Internship">Internship</option>
              </select>
            </div>

            <div className="sm:col-span-1">
              <label htmlFor="job-field-work-mode" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Work mode</label>
              <select
                id="job-field-work-mode"
                value={workMode}
                onChange={(e) => setWorkMode(e.target.value)}
                className="w-full rounded-lg border-gray-300 dark:border-gray-600 bg-gray-50 dark:bg-gray-700 dark:text-white border px-4 py-2.5 focus:ring-2 focus:ring-blue-500 transition-all"
              >
                {WORK_MODE_OPTIONS.map((mode) => (
                  <option key={mode} value={mode}>{mode}</option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-1">
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Experience Level</label>
              <select
                value={experienceLevel}
                id="job-field-experience-level"
                onChange={(e) => setExperienceLevel(e.target.value)}
                className="w-full rounded-lg border-gray-300 dark:border-gray-600 bg-gray-50 dark:bg-gray-700 dark:text-white border px-4 py-2.5 focus:ring-2 focus:ring-blue-500 transition-all"
              >
                <option value="Entry">Entry Level</option>
                <option value="Mid">Mid Level</option>
                <option value="Senior">Senior Level</option>
                <option value="Lead">Lead Level</option>
              </select>
            </div>

            <div className="sm:col-span-1">
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Application Deadline (optional)</label>
              <input
                type="date"
                id="job-field-deadline"
                value={deadline}
                min={new Date().toISOString().slice(0, 10)}
                onChange={(e) => setDeadline(e.target.value)}
                className="w-full rounded-lg border-gray-300 dark:border-gray-600 bg-gray-50 dark:bg-gray-700 dark:text-white border px-4 py-2.5 focus:ring-2 focus:ring-blue-500 transition-all"
              />
              <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                Jobs past this date stop appearing in search results. Leave empty to keep the job open.
              </p>
            </div>

            <div className="sm:col-span-2 border-t border-gray-200 dark:border-gray-700 pt-6 mt-2">
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-3">Salary Structure</label>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <select
                  value={salaryType}
                  id="job-field-salaryType"
                  aria-invalid={Boolean(errors.salaryType)}
                  onChange={(e) => setSalaryType(e.target.value)}
                  className="sm:col-span-1 w-full rounded-lg border-gray-300 dark:border-gray-600 bg-gray-50 dark:bg-gray-700 dark:text-white border px-4 py-2.5 focus:ring-2 focus:ring-blue-500 transition-all"
                >
                  <option value="default">Select Salary Type</option>
                  <option value="Fixed Salary">Fixed Salary</option>
                  <option value="Ranged Salary">Ranged Salary</option>
                </select>

                <div className="sm:col-span-2 grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="sm:col-span-2 flex gap-4">
                    <div className="w-1/2">
                      <label htmlFor="job-field-currency" className="block text-xs font-medium text-gray-600 dark:text-gray-400 mb-1">Currency</label>
                      <select
                        id="job-field-currency"
                        value={currency}
                        onChange={(e) => setCurrency(e.target.value)}
                        className="w-full rounded-lg border-gray-300 dark:border-gray-600 bg-gray-50 dark:bg-gray-700 dark:text-white border px-3 py-2 text-sm"
                      >
                        {CURRENCY_OPTIONS.map((code) => (
                          <option key={code} value={code}>{code}</option>
                        ))}
                      </select>
                    </div>
                    <div className="w-1/2">
                      <label htmlFor="job-field-pay-period" className="block text-xs font-medium text-gray-600 dark:text-gray-400 mb-1">Pay period</label>
                      <select
                        id="job-field-pay-period"
                        value={payPeriod}
                        onChange={(e) => setPayPeriod(e.target.value)}
                        className="w-full rounded-lg border-gray-300 dark:border-gray-600 bg-gray-50 dark:bg-gray-700 dark:text-white border px-3 py-2 text-sm"
                      >
                        {PAY_PERIOD_OPTIONS.map((period) => (
                          <option key={period} value={period}>Per {period.toLowerCase()}</option>
                        ))}
                      </select>
                    </div>
                  </div>
                  {errors.salaryType && (
                    <p role="alert" className="text-red-600 dark:text-red-400 text-sm mt-2">{errors.salaryType}</p>
                  )}
                  {salaryType === "Fixed Salary" && (
                    <input
                      type="number"
                      id="job-field-fixed-salary"
                      placeholder="Enter Fixed Salary Amount"
                      value={fixedSalary}
                      onChange={(e) => setFixedSalary(e.target.value)}
                      className="w-full rounded-lg border-gray-300 dark:border-gray-600 bg-gray-50 dark:bg-gray-700 dark:text-white border px-4 py-2.5 focus:ring-2 focus:ring-blue-500 transition-all"
                      required
                    />
                  )}
                  {salaryType === "Ranged Salary" && (
                    <div className="sm:col-span-2 flex gap-4">
                      <input
                        type="number"
                        id="job-field-salary-from"
                        placeholder="From"
                        value={salaryFrom}
                        onChange={(e) => setSalaryFrom(e.target.value)}
                        className="w-1/2 rounded-lg border-gray-300 dark:border-gray-600 bg-gray-50 dark:bg-gray-700 dark:text-white border px-4 py-2.5 focus:ring-2 focus:ring-blue-500 transition-all"
                        required
                      />
                      <input
                        type="number"
                        id="job-field-salary-to"
                        placeholder="To"
                        value={salaryTo}
                        onChange={(e) => setSalaryTo(e.target.value)}
                        className="w-1/2 rounded-lg border-gray-300 dark:border-gray-600 bg-gray-50 dark:bg-gray-700 dark:text-white border px-4 py-2.5 focus:ring-2 focus:ring-blue-500 transition-all"
                        required
                      />
                    </div>
                  )}
                </div>
              </div>
            </div>

            <div className="sm:col-span-2 border-t border-gray-200 dark:border-gray-700 pt-6 mt-2">
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">Job Description</label>
              <textarea
                rows="8"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe the responsibilities, requirements, and benefits..."
                id="job-field-description"
                aria-invalid={Boolean(errors.description)}
                className="w-full rounded-lg border-gray-300 dark:border-gray-600 bg-gray-50 dark:bg-gray-700 dark:text-white border px-4 py-3 focus:ring-2 focus:ring-blue-500 transition-all"
                required
              />
              {errors.description && <p role="alert" className="mt-1 text-sm text-red-600 dark:text-red-400">{errors.description}</p>}
            </div>
          </div>
          )}

          {/* One compact action bar, kept in view while the form scrolls. */}
          <div className="sticky bottom-4 z-10 -mx-2 rounded-xl border border-[var(--cb-border)] bg-[var(--cb-surface)]/95 px-3 py-2.5 shadow-lg backdrop-blur supports-[backdrop-filter]:bg-[var(--cb-surface)]/80">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="px-1 text-xs text-[var(--cb-text-muted)]" aria-live="polite">
                {submitting
                  ? "Saving…"
                  : draftSavedAt
                    ? `Draft kept in this browser at ${draftSavedAt.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`
                    : "A draft is kept in this browser while you type."}
              </p>
              <div className="flex flex-wrap gap-2">
                {step > 1 && (
                  <button
                    type="button"
                    onClick={previousStep}
                    className="inline-flex justify-center items-center rounded-lg border border-[var(--cb-border)] px-4 py-2.5 text-sm font-semibold text-[var(--cb-text)] hover:bg-[var(--cb-surface-sunken)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--cb-brand-500)]"
                  >
                    Back
                  </button>
                )}
                <button
                  type="button"
                  onClick={(e) => handleJobPost(e, "Draft")}
                  disabled={submitting}
                  className="inline-flex justify-center items-center rounded-lg border border-[var(--cb-border)] px-4 py-2.5 text-sm font-semibold text-[var(--cb-text)] hover:bg-[var(--cb-surface-sunken)] disabled:opacity-60 focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--cb-brand-500)]"
                >
                  Save draft
                </button>
                {step < 3 ? (
                  <button
                    type="button"
                    onClick={nextStep}
                    className="inline-flex justify-center items-center rounded-lg bg-[var(--cb-brand-500)] px-5 py-2.5 text-sm font-bold text-white hover:bg-[var(--cb-brand-600)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--cb-brand-500)]"
                  >
                    Continue
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => setPreviewOpen(true)}
                      className="inline-flex justify-center items-center rounded-lg border border-[var(--cb-border)] px-4 py-2.5 text-sm font-semibold text-[var(--cb-text)] hover:bg-[var(--cb-surface-sunken)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--cb-brand-500)]"
                    >
                      Preview
                    </button>
                    <button
                      type="submit"
                      disabled={submitting}
                      className="inline-flex justify-center items-center rounded-lg bg-[var(--cb-brand-500)] px-5 py-2.5 text-sm font-bold text-white hover:bg-[var(--cb-brand-600)] disabled:opacity-60 disabled:cursor-not-allowed focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--cb-brand-500)]"
                    >
                      {submitting ? "Saving…" : "Publish job"}
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>
        </form>
        )}
      </div>

      {/* Full candidate view, before anything is published. */}
      <Modal isOpen={previewOpen} onClose={() => setPreviewOpen(false)} title="Candidate preview">
        <div className="space-y-3">
          <p className="text-xs font-semibold uppercase tracking-wider text-blue-600 dark:text-blue-400">
            Preview — not visible to candidates until you publish
          </p>
          <h4 className="text-xl font-bold text-gray-900 dark:text-white">{title || "Job title"}</h4>
          <p className="text-sm text-gray-600 dark:text-gray-300">
            {companyName || "Company"} · {[city, country?.value].filter(Boolean).join(", ") || "Location not set"} · {workMode} · {jobType} · {experienceLevel}
          </p>
          <p className="text-sm text-gray-600 dark:text-gray-300">
            {formatSalary({
              fixedSalary: salaryType === "Fixed Salary" ? fixedSalary : null,
              salaryFrom: salaryType === "Ranged Salary" ? salaryFrom : null,
              salaryTo: salaryType === "Ranged Salary" ? salaryTo : null,
              currency,
              payPeriod,
            })}
          </p>
          {requiredSkills ? (
            <div className="flex flex-wrap gap-2">
              {requiredSkills.split(",").map((s) => s.trim()).filter(Boolean).map((skill, i) => (
                <span key={i} className="px-2 py-0.5 rounded-full text-xs font-medium bg-blue-50 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300">{skill}</span>
              ))}
            </div>
          ) : null}
          <p className="text-sm text-gray-700 dark:text-gray-200 whitespace-pre-wrap">
            {description || "No description yet."}
          </p>
          <button
            type="button"
            onClick={() => setPreviewOpen(false)}
            className="w-full mt-2 inline-flex justify-center px-4 py-2.5 rounded-lg text-sm font-bold text-white bg-blue-600 hover:bg-blue-700 transition-colors"
          >
            Back to the form
          </button>
        </div>
      </Modal>
      </div>
    </section>
  );
};

export default PostJob;
