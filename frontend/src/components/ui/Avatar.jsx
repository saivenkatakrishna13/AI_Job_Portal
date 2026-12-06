import React, { useState } from "react";

const SIZES = {
  sm: "h-8 w-8 text-xs",
  md: "h-10 w-10 text-sm",
  lg: "h-12 w-12 text-base",
  xl: "h-16 w-16 text-lg",
};

const initials = (name = "") => {
  const parts = String(name).trim().split(/\s+/).filter(Boolean).slice(0, 2);
  const out = parts.map((part) => part[0]).join("");
  return out ? out.toUpperCase() : "?";
};

/**
 * Initials avatar with a graceful image fallback.
 * Optional props only; no existing component is changed by adding this file.
 */
const Avatar = ({ name = "", src = "", size = "md", className = "", ring = false }) => {
  const [failed, setFailed] = useState(false);
  const showImage = Boolean(src) && !failed;
  return (
    <span
      className={`inline-flex items-center justify-center rounded-full bg-gradient-to-br from-blue-600 to-violet-600 text-white font-semibold select-none ${SIZES[size] || SIZES.md} ${
        ring ? "ring-2 ring-white dark:ring-gray-900" : ""
      } ${className}`}
      aria-hidden={showImage ? undefined : "true"}
      title={name}
    >
      {showImage ? (
        <img
          src={src}
          alt={name ? `${name} avatar` : "User avatar"}
          loading="lazy"
          onError={() => setFailed(true)}
          className="h-full w-full rounded-full object-cover"
        />
      ) : (
        <span>{initials(name)}</span>
      )}
    </span>
  );
};

export default Avatar;
