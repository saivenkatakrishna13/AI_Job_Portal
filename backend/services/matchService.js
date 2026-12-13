// One deterministic matching contract for the whole product.
//
// The metric is REQUIRED SKILL COVERAGE: how many of a job's explicit required
// skills are evidenced in the candidate's résumé. It needs no AI provider, so
// the same inputs always give the same answer in search, job details,
// dashboards and the application record.
//
// Everything else (experience) is reported separately and never mixed into the
// coverage number.

export const SCORING_VERSION = "coverage-1";

// Skill names are compared in canonical form so "Node JS", "nodejs" and
// "Node.js" count as one requirement, not three.
const ALIASES = new Map([
  ["node", "node.js"],
  ["nodejs", "node.js"],
  ["node js", "node.js"],
  ["node.js", "node.js"],
  ["reactjs", "react"],
  ["react js", "react"],
  ["react.js", "react"],
  ["nextjs", "next.js"],
  ["next js", "next.js"],
  ["vuejs", "vue"],
  ["vue js", "vue"],
  ["angularjs", "angular"],
  ["angular js", "angular"],
  ["tailwindcss", "tailwind css"],
  ["tailwind", "tailwind css"],
  ["postgres", "postgresql"],
  ["postgre sql", "postgresql"],
  ["mongo", "mongodb"],
  ["mongo db", "mongodb"],
  ["rest", "rest apis"],
  ["rest api", "rest apis"],
  ["restful apis", "rest apis"],
  ["ci cd", "ci/cd"],
  ["cicd", "ci/cd"],
  ["amazon web services", "aws"],
  ["google cloud platform", "gcp"],
  ["golang", "go"],
  ["c sharp", "c#"],
  ["csharp", "c#"],
  ["c plus plus", "c++"],
  ["cpp", "c++"],
  ["dotnet", ".net"],
  ["asp.net", ".net"],
  ["ms sql", "sql server"],
  ["mssql", "sql server"],
  ["machine learning", "machine learning"],
  ["artificial intelligence", "ai"],
]);

export const normalizeSkill = (value) =>
  String(value ?? "")
    .replace(/[‐-‒–—]/g, "-")
    .replace(/\s+/g, " ")
    .replace(/^[\s,;]+|[\s,;.]+$/g, "")
    .trim()
    .toLowerCase();

export const canonicalSkill = (value) => {
  const normalized = normalizeSkill(value);
  return ALIASES.get(normalized) || normalized;
};

// Display form: the first spelling the employer or candidate used.
const displayMap = (skills) => {
  const map = new Map();
  for (const skill of skills) {
    const key = canonicalSkill(skill);
    if (key && !map.has(key)) map.set(key, String(skill).replace(/\s+/g, " ").trim());
  }
  return map;
};

// Deduplicate explicit requirements, keeping the first display spelling and
// dropping blanks. "react, React, REACT" is ONE requirement.
export const normalizeRequirements = (requiredSkills = []) => {
  const display = displayMap(requiredSkills.filter((skill) => normalizeSkill(skill)));
  return Array.from(display.entries()).map(([key, label]) => ({ key, label }));
};

const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// A skill is evidenced when it appears as its own token. The lookarounds stop
// substring matches such as "Java" inside "JavaScript" and "Go" inside
// "MongoDB", while keeping symbols that are part of real skill names
// (C++, C#, .NET, Node.js, CI/CD).
const variantsFor = (key) => {
  const variants = new Set([key]);
  for (const [alias, canonical] of ALIASES) {
    if (canonical === key) variants.add(alias);
  }
  return Array.from(variants)
    .map((variant) => variant.replace(/\s+/g, "[\\s./-]*"))
    .filter(Boolean);
};

const skillPattern = (key) => {
  const body = variantsFor(key).map(escapeRegex).join("|");
  return new RegExp(`(^|[^a-z0-9+#.])(${body})(?![a-z0-9+#])`, "i");
};

// Cheap per-call memo: a search page tests the same requirements against one
// résumé many times.
const patternCache = new Map();
const patternFor = (key) => {
  if (!patternCache.has(key)) {
    if (patternCache.size > 500) patternCache.clear();
    patternCache.set(key, skillPattern(key));
  }
  return patternCache.get(key);
};

export const resumeHasSkill = (resumeText, skill) => {
  const key = canonicalSkill(skill);
  if (!key) return false;
  if (!resumeText) return false;
  return patternFor(key).test(String(resumeText));
};

// Experience is reported on its own. Never folded into coverage.
const REQUIRED_YEARS = {
  Entry: 0,
  Mid: 2,
  Senior: 5,
  Lead: 8,
};

export const describeExperience = (candidateYears, experienceLevel) => {
  const requiredYears = REQUIRED_YEARS[experienceLevel];
  const years = Number.isFinite(Number(candidateYears)) ? Number(candidateYears) : null;
  return {
    candidateYears: years,
    requiredYears: requiredYears === undefined ? null : requiredYears,
    meets:
      requiredYears === undefined || years === null ? null : years >= requiredYears,
  };
};

/**
 * The single matching contract.
 *
 * @param {string[]} requiredSkills explicit job requirements
 * @param {string|null} resumeText the résumé the match was computed against
 * @param {{candidateYears?: number, experienceLevel?: string}} options
 */
export const computeCoverage = (requiredSkills = [], resumeText = null, options = {}) => {
  const requirements = normalizeRequirements(requiredSkills);
  const hasResume = Boolean(resumeText && String(resumeText).trim());
  const matched = [];
  const missing = [];

  if (hasResume) {
    for (const requirement of requirements) {
      if (resumeHasSkill(resumeText, requirement.label)) matched.push(requirement.label);
      else missing.push(requirement.label);
    }
  }

  const requiredCount = requirements.length;
  // No requirements listed: there is no percentage to show. Never 0%, never 80%.
  const status = requiredCount === 0 ? "no-requirements" : hasResume ? "scored" : "no-resume";
  const percent =
    status === "scored" ? Math.round((matched.length / requiredCount) * 100) : null;

  return {
    scoringVersion: SCORING_VERSION,
    status,
    requiredSkills: requirements.map((requirement) => requirement.label),
    requiredCount,
    matchedCount: status === "scored" ? matched.length : 0,
    matchedSkills: matched,
    missingSkills: missing,
    percent,
    summary:
      status === "no-requirements"
        ? "No required skills listed"
        : status === "no-resume"
          ? "Upload a résumé"
          : `${matched.length} of ${requiredCount} required skills found`,
    experience: describeExperience(options.candidateYears, options.experienceLevel),
    computedAt: new Date(),
  };
};

// The stored snapshot must be a plain, immutable record of what was scored.
export const toStoredMatch = (coverage, { resumeVersion = null } = {}) => ({
  scoringVersion: coverage.scoringVersion,
  status: coverage.status,
  requiredSkills: coverage.requiredSkills,
  requiredCount: coverage.requiredCount,
  matchedCount: coverage.matchedCount,
  matchedSkills: coverage.matchedSkills,
  missingSkills: coverage.missingSkills,
  percent: coverage.percent,
  resumeVersion,
  computedAt: coverage.computedAt,
});
