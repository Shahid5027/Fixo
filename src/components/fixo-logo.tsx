import React from "react";

interface FixoLogoProps {
  size?: "sm" | "md" | "lg";
  subtitle?: string;
}

export function FixoLogo({ size = "md", subtitle }: FixoLogoProps) {
  const iconSizes = {
    sm: "h-7 w-7",
    md: "h-8 w-8",
    lg: "h-10 w-10",
  }[size];

  const textSizes = {
    sm: "text-lg",
    md: "text-xl",
    lg: "text-2xl",
  }[size];

  return (
    <div className="inline-flex items-center gap-2.5">
      <div
        className={`${iconSizes} flex items-center justify-center rounded-lg bg-slate-900 text-white`}
        aria-hidden="true"
      >
        <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.4">
          <path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z" />
        </svg>
      </div>
      <div className="leading-none">
        <div className="flex items-center gap-1.5">
          <span className={`${textSizes} font-bold tracking-tight text-slate-900`}>
            FIXO
          </span>
          <span className="h-1.5 w-1.5 rounded-full bg-orange-600" />
        </div>
        {subtitle && (
          <p className="mt-0.5 text-[11px] font-medium tracking-wide text-slate-500">
            {subtitle}
          </p>
        )}
      </div>
    </div>
  );
}
