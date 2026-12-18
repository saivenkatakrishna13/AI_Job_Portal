import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { motion, useReducedMotion } from "framer-motion";
import api from "../../utils/api";
import Skeleton from "../ui/Skeleton";
import {
  MdOutlineDesignServices,
  MdOutlineWebhook,
  MdAccountBalance,
  MdOutlineAnimation,
} from "react-icons/md";
import { TbAppsFilled } from "react-icons/tb";
import { FaReact } from "react-icons/fa";
import { GiArtificialIntelligence } from "react-icons/gi";
import { IoGameController } from "react-icons/io5";
import { Briefcase } from "lucide-react";

const ICONS = {
  "Graphics & Design": <MdOutlineDesignServices size={26} className="text-[var(--cb-brand-500)]" />,
  "Mobile App Development": <TbAppsFilled size={26} className="text-[var(--cb-accent-500)]" />,
  "Frontend Web Development": <MdOutlineWebhook size={26} className="text-[var(--cb-success)]" />,
  "MERN Stack Development": <FaReact size={26} className="text-[var(--cb-brand-500)]" />,
  "Account & Finance": <MdAccountBalance size={26} className="text-[var(--cb-accent-500)]" />,
  "Artificial Intelligence": <GiArtificialIntelligence size={26} className="text-[var(--cb-warning)]" />,
  "Video Animation": <MdOutlineAnimation size={26} className="text-[var(--cb-warning)]" />,
  "Game Development": <IoGameController size={26} className="text-[var(--cb-danger)]" />,
};

const PopularCategories = () => {
  const reduced = useReducedMotion();
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const { data } = await api.get("/job/getall?limit=1000");
        if (cancelled) return;
        const counts = {};
        for (const job of data.jobs || []) {
          if (!job.category) continue;
          counts[job.category] = (counts[job.category] || 0) + 1;
        }
        const sorted = Object.entries(counts)
          .map(([title, count]) => ({ title, count }))
          .sort((a, b) => b.count - a.count)
          .slice(0, 8);
        setCategories(sorted);
      } catch {
        if (!cancelled) setCategories([]);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    load();
    return () => {
      cancelled = true;
    };
  }, []);

  if (!loading && categories.length <= 3) {
    if (!categories.length) return null;
    return (
      <nav aria-label="Browse by category" className="flex flex-wrap items-center justify-center gap-3 border-t border-[var(--cb-border)] px-4 py-6">
        <span className="text-sm text-[var(--cb-text-muted)]">Browse by category</span>
        {categories.map(({ title, count }) => (
          <Link key={title} to={`/job/getall?category=${encodeURIComponent(title)}`}
            className="rounded-full border border-[var(--cb-border)] bg-[var(--cb-surface)] px-4 py-2 text-sm font-medium hover:border-[var(--cb-brand-500)]">
            {title} · {count}
          </Link>
        ))}
      </nav>
    );
  }

  return (
    <section aria-labelledby="categories-heading" className="border-t border-[var(--cb-border)] bg-[var(--cb-surface-muted)] py-20">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <motion.div
          initial={reduced ? false : { opacity: 0, y: 12 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.2 }}
          className="text-center"
        >
          <h2 id="categories-heading" className="text-3xl font-bold tracking-tight text-[var(--cb-text)] sm:text-4xl">
            Browse by category
          </h2>
          <p className="mx-auto mt-4 max-w-2xl text-lg text-[var(--cb-text-muted)]">
            Every count is a live opening on CareerBridge.
          </p>
        </motion.div>

        {loading ? (
          <div className="mt-14 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4" aria-hidden="true">
            {Array.from({ length: 8 }).map((_, i) => (
              <div key={i} className="space-y-4 rounded-2xl border border-[var(--cb-border)] bg-[var(--cb-surface)] p-6">
                <Skeleton className="h-12 w-12 rounded-xl" />
                <Skeleton className="h-5 w-3/4" />
                <Skeleton className="h-4 w-1/2" />
              </div>
            ))}
          </div>
        ) : categories.length === 0 ? (
          <div className="py-10 text-center">
            <Briefcase size={40} className="mx-auto mb-4 text-[var(--cb-text-faint)]" aria-hidden="true" />
            <p className="text-[var(--cb-text-muted)]">Categories will appear here as soon as employers post jobs.</p>
          </div>
        ) : (
          <div className="mt-14 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {categories.map((category, index) => (
              <motion.div
                key={category.title}
                initial={reduced ? false : { opacity: 0, y: 14 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.2 }}
                transition={{ delay: index * 0.04, duration: 0.3 }}
              >
                <Link
                  to={`/job/getall?category=${encodeURIComponent(category.title)}`}
                  className="group block h-full rounded-2xl border border-[var(--cb-border)] bg-[var(--cb-surface)] p-6 transition-all hover:-translate-y-1 hover:border-[var(--cb-brand-500)]/50 hover:shadow-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--cb-brand-500)]"
                >
                  <div className="mb-5 flex h-12 w-12 items-center justify-center rounded-xl bg-[var(--cb-brand-500)]/10 transition-transform group-hover:scale-110">
                    {ICONS[category.title] || <Briefcase size={26} className="text-[var(--cb-text-muted)]" />}
                  </div>
                  <h3 className="mb-1 text-base font-bold text-[var(--cb-text)] group-hover:text-[var(--cb-brand-500)]">
                    {category.title}
                  </h3>
                  <p className="text-sm font-medium text-[var(--cb-text-muted)]">
                    {category.count} open {category.count === 1 ? "position" : "positions"}
                  </p>
                </Link>
              </motion.div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
};

export default PopularCategories;
