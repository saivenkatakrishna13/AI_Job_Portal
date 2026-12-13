import React from "react";

/**
 * One header for every signed-in workspace. It keeps the page title, the
 * description and the primary actions in the same place on every screen.
 */
const WorkspaceHeader = ({ eyebrow, title, description, actions, tabs, className = "" }) => (
  <header className={`mb-8 ${className}`}>
    <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
      <div className="min-w-0">
        {eyebrow && (
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--cb-brand-500)]">
            {eyebrow}
          </p>
        )}
        <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-[var(--cb-text)] sm:text-3xl">
          {title}
        </h1>
        {description && (
          <p className="mt-2 max-w-2xl text-sm text-[var(--cb-text-muted)] sm:text-base">{description}</p>
        )}
      </div>
      {actions && <div className="flex flex-wrap gap-2 lg:shrink-0">{actions}</div>}
    </div>
    {tabs}
  </header>
);

export default WorkspaceHeader;
