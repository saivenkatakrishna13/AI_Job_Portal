import React, { useRef, useState } from "react";
import api from "../../utils/api";
import toast from "react-hot-toast";
import { Link } from "react-router-dom";
import { Context } from "../../main";
import Select from "react-select";
import Modal from "../ui/Modal";

// Static comprehensive list of countries
const countryOptions = [
  "Afghanistan", "Albania", "Algeria", "Andorra", "Angola", "Antigua and Barbuda", "Argentina", "Armenia", "Australia", "Austria", "Azerbaijan", "Bahamas", "Bahrain", "Bangladesh", "Barbados", "Belarus", "Belgium", "Belize", "Benin", "Bhutan", "Bolivia", "Bosnia and Herzegovina", "Botswana", "Brazil", "Brunei", "Bulgaria", "Burkina Faso", "Burundi", "Cabo Verde", "Cambodia", "Cameroon", "Canada", "Central African Republic", "Chad", "Chile", "China", "Colombia", "Comoros", "Congo", "Costa Rica", "Croatia", "Cuba", "Cyprus", "Czech Republic", "Denmark", "Djibouti", "Dominica", "Dominican Republic", "East Timor", "Ecuador", "Egypt", "El Salvador", "Equatorial Guinea", "Eritrea", "Estonia", "Eswatini", "Ethiopia", "Fiji", "Finland", "France", "Gabon", "Gambia", "Georgia", "Germany", "Ghana", "Greece", "Grenada", "Guatemala", "Guinea", "Guinea-Bissau", "Guyana", "Haiti", "Honduras", "Hungary", "Iceland", "India", "Indonesia", "Iran", "Iraq", "Ireland", "Israel", "Italy", "Jamaica", "Japan", "Jordan", "Kazakhstan", "Kenya", "Kiribati", "Korea, North", "Korea, South", "Kosovo", "Kuwait", "Kyrgyzstan", "Laos", "Latvia", "Lebanon", "Lesotho", "Liberia", "Libya", "Liechtenstein", "Lithuania", "Luxembourg", "Madagascar", "Malawi", "Malaysia", "Maldives", "Mali", "Malta", "Marshall Islands", "Mauritania", "Mauritius", "Mexico", "Micronesia", "Moldova", "Monaco", "Mongolia", "Montenegro", "Morocco", "Mozambique", "Myanmar", "Namibia", "Nauru", "Nepal", "Netherlands", "New Zealand", "Nicaragua", "Niger", "Nigeria", "North Macedonia", "Norway", "Oman", "Pakistan", "Palau", "Panama", "Papua New Guinea", "Paraguay", "Peru", "Philippines", "Poland", "Portugal", "Qatar", "Romania", "Russia", "Rwanda", "Saint Kitts and Nevis", "Saint Lucia", "Saint Vincent and the Grenadines", "Samoa", "San Marino", "Sao Tome and Principe", "Saudi Arabia", "Senegal", "Serbia", "Seychelles", "Sierra Leone", "Singapore", "Slovakia", "Slovenia", "Solomon Islands", "Somalia", "South Africa", "South Sudan", "Spain", "Sri Lanka", "Sudan", "Suriname", "Sweden", "Switzerland", "Syria", "Taiwan", "Tajikistan", "Tanzania", "Thailand", "Togo", "Tonga", "Trinidad and Tobago", "Tunisia", "Turkey", "Turkmenistan", "Tuvalu", "Uganda", "Ukraine", "United Arab Emirates", "United Kingdom", "United States", "Uruguay", "Uzbekistan", "Vanuatu", "Vatican City", "Venezuela", "Vietnam", "Yemen", "Zambia", "Zimbabwe"
].map(c => ({ value: c, label: c }));

const PostJob = () => {
  const [title, setTitle] = useState("");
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
  // A ref, not only state: two clicks in the same tick both read the old
  // state value, so the state guard alone can let a duplicate request through.
  const submitLock = useRef(false);

  const validate = () => {
    const next = {};
    if (!title.trim()) next.title = "Please enter a job title.";
    else if (title.trim().length < 3) next.title = "Title must have at least 3 characters.";
    else if (title.trim().length > 30) next.title = "Title cannot exceed 30 characters.";
    if (!category) next.category = "Please select a category.";
    if (!country) next.country = "Please select a country.";
    if (!city.trim()) next.city = "Please enter a city.";
    if (!location.trim()) next.location = "Please enter the location details.";
    else if (location.trim().length < 20) next.location = "Location must have at least 20 characters.";
    if (!requiredSkills.trim()) next.requiredSkills = "Please list at least one required skill.";
    if (!description.trim()) next.description = "Please enter a job description.";
    else if (description.trim().length < 30) next.description = "Description must have at least 30 characters.";
    else if (description.trim().length > 500) next.description = "Description cannot exceed 500 characters.";
    if (salaryType === "default") next.salaryType = "Please select a salary type.";
    if (salaryType === "Fixed Salary" && !fixedSalary) next.salaryType = "Please enter the fixed salary.";
    if (salaryType === "Ranged Salary") {
      if (!salaryFrom || !salaryTo) next.salaryType = "Please enter both salary values.";
      else if (Number(salaryFrom) > Number(salaryTo)) next.salaryType = "The minimum salary cannot be higher than the maximum.";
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
      const payload = { title: title.trim(), status, jobType, experienceLevel };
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
    setTitle("");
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
    <section className="min-h-screen bg-gray-50 dark:bg-gray-900 py-12 px-4 sm:px-6 lg:px-8 mt-16 transition-colors duration-300">
      <div className="max-w-4xl mx-auto bg-white dark:bg-gray-800 rounded-2xl shadow-xl overflow-hidden border border-gray-100 dark:border-gray-700">
        <div className="px-6 py-8 sm:p-10 border-b border-gray-200 dark:border-gray-700 bg-gradient-to-r from-indigo-50 to-blue-50 dark:from-indigo-900/20 dark:to-blue-900/20">
          <h3 className="text-3xl font-extrabold text-gray-900 dark:text-white tracking-tight">Post a New Job</h3>
          <p className="mt-2 text-sm text-gray-500 dark:text-gray-400">Fill in the details below to attract top talent to your organization.</p>
        </div>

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
          {/* Live preview (F9): mirrors the form state so an employer sees the
              candidate-facing card before publishing. Pure display, no request. */}
          <div className="rounded-xl border border-dashed border-blue-300 dark:border-blue-800 bg-blue-50/60 dark:bg-blue-900/10 p-5">
            <p className="text-xs font-semibold uppercase tracking-wider text-blue-700 dark:text-blue-300 mb-2">Candidate preview</p>
            <h4 className="text-xl font-bold text-gray-900 dark:text-white">{title || "Job title"}</h4>
            <p className="text-sm text-blue-600 dark:text-blue-400">{category || "Category"}</p>
            <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-sm text-gray-600 dark:text-gray-300">
              <span>{[city, country?.value].filter(Boolean).join(", ") || "Location"}</span>
              <span aria-hidden="true">·</span>
              <span>{jobType} · {experienceLevel}</span>
              <span aria-hidden="true">·</span>
              <span>
                {salaryType === "Fixed Salary" && fixedSalary
                  ? `$${fixedSalary}`
                  : salaryType === "Ranged Salary" && (salaryFrom || salaryTo)
                    ? `$${salaryFrom || "?"} - $${salaryTo || "?"}`
                    : "Salary not set"}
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
                <option value="Remote">Remote</option>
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

                <div className="sm:col-span-2">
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
                    <div className="flex gap-4">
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

          <div className="pt-4 flex flex-col sm:flex-row gap-3">
            <button
              type="button"
              onClick={() => setPreviewOpen(true)}
              className="sm:w-auto inline-flex justify-center items-center px-5 py-3.5 rounded-lg text-base font-semibold text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-900/30 border border-blue-200 dark:border-blue-800 hover:bg-blue-100 dark:hover:bg-blue-900/50 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
            >
              Preview
            </button>
            <button
              type="button"
              onClick={(e) => handleJobPost(e, "Draft")}
              disabled={submitting}
              className="sm:w-auto inline-flex justify-center items-center px-5 py-3.5 rounded-lg text-base font-semibold text-gray-700 dark:text-gray-200 bg-white dark:bg-gray-800 border border-gray-300 dark:border-gray-600 hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors disabled:opacity-60 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
            >
              Save draft
            </button>
            <button 
              type="submit" 
              disabled={submitting}
              className="flex-1 flex justify-center py-3.5 px-4 border border-transparent rounded-lg shadow-md text-base font-bold text-white bg-blue-600 hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 transition-colors disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {submitting ? "Saving…" : "Publish job"}
            </button>
          </div>
        </form>
        )}
      </div>

      {/* Full candidate view, before anything is published. */}
      <Modal isOpen={previewOpen} onClose={() => setPreviewOpen(false)} title="Candidate preview">
        <div className="space-y-3">
          <p className="text-xs font-semibold uppercase tracking-wider text-blue-600 dark:text-blue-400">
            {status === "Draft" ? "Draft — not visible to candidates" : "Published job"}
          </p>
          <h4 className="text-xl font-bold text-gray-900 dark:text-white">{title || "Job title"}</h4>
          <p className="text-sm text-gray-600 dark:text-gray-300">
            {[city, country?.value].filter(Boolean).join(", ") || "Location not set"} · {jobType} · {experienceLevel}
          </p>
          <p className="text-sm text-gray-600 dark:text-gray-300">
            {salaryType === "Fixed Salary" && fixedSalary
              ? `$${fixedSalary}`
              : salaryType === "Ranged Salary" && (salaryFrom || salaryTo)
                ? `$${salaryFrom || "?"} - $${salaryTo || "?"}`
                : "Salary not set"}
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
    </section>
  );
};

export default PostJob;
