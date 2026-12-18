import { useLayoutEffect, useRef, useState } from "react";
import { gsap } from "gsap";
import { Check, CodeXml, Plus, RotateCcw } from "lucide-react";

const skills = ["React", "TypeScript", "CSS", "Docker"];
const initial = skills.slice(0, 3);

function MatchPreview() {
  const root = useRef(null);
  const [selected, setSelected] = useState(initial);
  const score = Math.round(100 * selected.length / skills.length);

  useLayoutEffect(() => {
    const media = gsap.matchMedia();
    media.add("(prefers-reduced-motion: no-preference)", () => {
      gsap.timeline()
        .from(".cb-wave path", { strokeDashoffset: 1, duration: 1.25, stagger: 0.018, ease: "power2.out" })
        .from(".cb-sample", { y: 18, scale: 0.97, duration: 0.65, ease: "power3.out" }, 0)
        .from(".cb-skill", { y: 6, duration: 0.35, stagger: 0.055 }, 0.23);
    }, root);
    return () => media.revert();
  }, []);

  return (
    <div ref={root} className="relative isolate flex min-w-0 items-center justify-center py-5 sm:py-10">
      <svg className="cb-wave" viewBox="0 0 800 460" preserveAspectRatio="none" aria-hidden="true">
        <defs>
          <linearGradient id="cb-ribbon">
            <stop stopColor="#3799ff" />
            <stop offset=".5" stopColor="#6064fc" />
            <stop offset="1" stopColor="#b476ff" />
          </linearGradient>
        </defs>
        {Array.from({ length: 28 }, (_, i) => (
          <path key={i} pathLength="1" strokeDasharray="1" fill="none" stroke="url(#cb-ribbon)"
            d={`M0 ${195 + i*5} C190 ${470-i*7} 180 ${-80+i*8} 400 220 S650 ${490-i*12} 800 ${75+i*5}`} />
        ))}
      </svg>
      <section className="cb-sample cb-spotlight" aria-label="Interactive skill match example"
        onPointerMove={({ currentTarget, clientX, clientY }) => {
          const rect = currentTarget.getBoundingClientRect();
          currentTarget.style.setProperty("--mx", `${clientX - rect.left}px`);
          currentTarget.style.setProperty("--my", `${clientY - rect.top}px`);
        }}>
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-bold uppercase tracking-[0.13em] text-[var(--ink)]">Interactive example</span>
          <button type="button" className="flex items-center gap-1.5 py-2 text-xs font-medium text-[var(--cb-text-muted)] hover:underline" onClick={() => setSelected(initial)}>
            <RotateCcw size={13} /> Reset
          </button>
        </div>
        <h2 className="mt-4 flex items-center gap-3 text-xl font-bold sm:text-2xl">
          <CodeXml size={36} className="shrink-0 rounded-xl bg-indigo-500/10 p-2 text-[var(--ink)]" />
          Frontend Engineer
        </h2>
        <div className="my-6 flex items-center gap-4 border-y border-[var(--cb-border)] py-6 sm:gap-6" aria-live="polite" aria-atomic="true">
          <div className="relative grid size-24 shrink-0 place-items-center sm:size-28">
            <svg viewBox="0 0 100 100" className="absolute inset-0 -rotate-90" aria-hidden="true">
              <circle cx="50" cy="50" r="44" fill="none" stroke="var(--cb-border)" strokeWidth="8" />
              <circle className="cb-meter" cx="50" cy="50" r="44" fill="none" stroke="url(#cb-ribbon)" strokeWidth="8"
                strokeLinecap="round" pathLength="100" strokeDasharray="100" strokeDashoffset={100-score} />
            </svg>
            <strong className="font-display text-2xl tracking-tight sm:text-3xl">{score}%</strong>
          </div>
          <div>
            <p className="font-semibold">Skill coverage</p>
            <p className="mt-1 text-sm text-[var(--cb-text-muted)]">{selected.length} of {skills.length} required skills matched</p>
          </div>
        </div>
        <p className="mb-3 text-sm text-[var(--cb-text-muted)]">Toggle skills to see how the match changes.</p>
        <div className="grid grid-cols-2 gap-2">
          {skills.map(skill => {
            const active = selected.includes(skill);
            const Icon = active ? Check : Plus;
            return (
              <button key={skill} className="cb-skill" type="button" aria-pressed={active}
                onClick={() => setSelected(active ? selected.filter(s => s !== skill) : [...selected, skill])}>
                <Icon size={14} aria-hidden="true" /> {skill}
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
}

export default MatchPreview;
