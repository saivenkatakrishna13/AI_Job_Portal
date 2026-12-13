// Regression tests for the single matching contract (Phase 1B).
// Run with: node --test backend/tests/
import test from "node:test";
import assert from "node:assert/strict";
import {
  computeCoverage,
  normalizeRequirements,
  resumeHasSkill,
  SCORING_VERSION,
} from "../services/matchService.js";

const RESUME = `
Frontend engineer with 4 years of experience.
Built production apps with React, Node.js and SQL.
Deployed services on AWS behind a CI/CD pipeline.
`;

test("duplicate requirements collapse into one", () => {
  const requirements = normalizeRequirements(["React", "react", "REACT ", "", null]);
  assert.equal(requirements.length, 1);
  assert.equal(requirements[0].key, "react");
});

test("substring matches do not count", () => {
  // "Java" must not be found inside "JavaScript"; "Go" not inside "MongoDB".
  assert.equal(resumeHasSkill("I write JavaScript daily", "Java"), false);
  assert.equal(resumeHasSkill("I use MongoDB", "Go"), false);
  assert.equal(resumeHasSkill("I write Java and Kotlin", "Java"), true);
});

test("symbol skills survive token matching", () => {
  assert.equal(resumeHasSkill("C++ and C# and .NET", "C++"), true);
  assert.equal(resumeHasSkill("C++ and C# and .NET", "C#"), true);
  assert.equal(resumeHasSkill("C++ and C# and .NET", ".NET"), true);
  assert.equal(resumeHasSkill("Node.js services", "Node.js"), true);
  assert.equal(resumeHasSkill("NodeJS services", "Node.js"), true);
});

test("3 of 4 required skills is 75 percent", () => {
  const coverage = computeCoverage(["React", "Node.js", "SQL", "Docker"], RESUME, {
    candidateYears: 4,
    experienceLevel: "Senior",
  });
  assert.equal(coverage.status, "scored");
  assert.equal(coverage.requiredCount, 4);
  assert.equal(coverage.matchedCount, 3);
  assert.equal(coverage.percent, 75);
  assert.deepEqual(coverage.missingSkills, ["Docker"]);
  assert.equal(coverage.summary, "3 of 4 required skills found");
  // Experience is reported on its own and never changes coverage.
  assert.equal(coverage.experience.requiredYears, 5);
  assert.equal(coverage.experience.meets, false);
});

test("zero coverage is a real zero, not an empty state", () => {
  const coverage = computeCoverage(["Kubernetes"], RESUME);
  assert.equal(coverage.percent, 0);
  assert.equal(coverage.matchedCount, 0);
  assert.deepEqual(coverage.missingSkills, ["Kubernetes"]);
});

test("no requirements means no percentage", () => {
  const coverage = computeCoverage([], RESUME);
  assert.equal(coverage.status, "no-requirements");
  assert.equal(coverage.percent, null);
  assert.equal(coverage.summary, "No required skills listed");
});

test("no resume text means no percentage", () => {
  const coverage = computeCoverage(["React"], null);
  assert.equal(coverage.status, "no-resume");
  assert.equal(coverage.percent, null);
});

test("the same inputs always give the same answer", () => {
  const first = computeCoverage(["React", "SQL", "Docker"], RESUME);
  const second = computeCoverage(["React", "SQL", "Docker"], RESUME);
  assert.equal(first.percent, second.percent);
  assert.equal(first.scoringVersion, SCORING_VERSION);
});
