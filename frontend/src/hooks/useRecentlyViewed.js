import { useCallback, useEffect, useState } from "react";

const KEY = "cb-recently-viewed";
const LIMIT = 6;

const read = () => {
  try {
    const parsed = JSON.parse(localStorage.getItem(KEY) || "[]");
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

/** Recently viewed jobs, stored in localStorage. */
export const useRecentlyViewed = () => {
  const [items, setItems] = useState([]);

  useEffect(() => {
    setItems(read());
  }, []);

  const add = useCallback((job) => {
    if (!job?._id) return;
    const entry = {
      _id: job._id,
      title: job.title || "Untitled role",
      company: job.companyName || job.employer?.companyName || "",
      location: [job.city, job.country].filter(Boolean).join(", "),
    };
    const next = [entry, ...read().filter((item) => item._id !== entry._id)].slice(0, LIMIT);
    try {
      localStorage.setItem(KEY, JSON.stringify(next));
    } catch {
      // Storage can be full or blocked; the page still works without it.
    }
    setItems(next);
  }, []);

  return { items, add };
};
