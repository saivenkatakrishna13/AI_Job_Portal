import React from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

const pageWindow = (page, pages) => {
  const span = 5;
  if (pages <= span) return Array.from({ length: pages }, (_, i) => i + 1);
  const start = Math.min(Math.max(page - 2, 1), pages - span + 1);
  return Array.from({ length: span }, (_, i) => start + i);
};

/** Numbered pagination with prev/next. `page` is 1-based. */
const Pagination = ({ page = 1, pages = 1, onChange, className = "" }) => {
  if (pages <= 1) return null;
  const go = (next) => {
    const target = Math.max(1, Math.min(pages, next));
    if (target !== page) onChange?.(target);
  };

  const base =
    "inline-flex h-9 min-w-9 items-center justify-center rounded-lg px-2 text-sm font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500";

  return (
    <nav className={`flex items-center justify-center gap-1 ${className}`} aria-label="Pagination">
      <button
        type="button"
        onClick={() => go(page - 1)}
        disabled={page === 1}
        aria-label="Previous page"
        className={`${base} text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800 disabled:opacity-40 disabled:cursor-not-allowed`}
      >
        <ChevronLeft size={16} />
      </button>
      {pageWindow(page, pages).map((number) => (
        <button
          key={number}
          type="button"
          onClick={() => go(number)}
          aria-current={number === page ? "page" : undefined}
          className={`${base} ${
            number === page
              ? "bg-blue-600 text-white"
              : "text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800"
          }`}
        >
          {number}
        </button>
      ))}
      <button
        type="button"
        onClick={() => go(page + 1)}
        disabled={page === pages}
        aria-label="Next page"
        className={`${base} text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800 disabled:opacity-40 disabled:cursor-not-allowed`}
      >
        <ChevronRight size={16} />
      </button>
    </nav>
  );
};

export default Pagination;
