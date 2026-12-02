import * as React from "react";
import { cn } from "@/lib/utils";

export interface TellioMarkProps extends React.SVGProps<SVGSVGElement> {
  size?: number;
  monochrome?: boolean;
}

export function TellioMark({
  size = 36,
  monochrome = false,
  className,
  ...props
}: TellioMarkProps) {
  const gradId = React.useId();
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 96 88"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={cn("shrink-0", className)}
      {...props}
    >
      {!monochrome && (
        <defs>
          <linearGradient id={gradId} x1="8" y1="8" x2="88" y2="80" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#74E3D5" />
            <stop offset="52%" stopColor="#00C7B7" />
            <stop offset="100%" stopColor="#009EC2" />
          </linearGradient>
        </defs>
      )}
      {/* Upper-right conversation bubble */}
      <path
        d="M36 28C36 15.85 47.64 6 62 6C76.36 6 88 15.85 88 28C88 35.12 83.99 41.45 77.78 45.47L78.6 58.2C78.72 60.02 76.68 61.08 75.2 60.02L62.88 51.18C62.59 51.19 62.3 51.2 62 51.2C56.82 51.2 51.99 49.92 47.93 47.72"
        stroke={monochrome ? "currentColor" : `url(#${gradId})`}
        strokeWidth="5.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="53" cy="28.5" r="3.4" fill={monochrome ? "currentColor" : `url(#${gradId})`} />
      <circle cx="62.5" cy="28.5" r="3.4" fill={monochrome ? "currentColor" : `url(#${gradId})`} />
      <circle cx="72" cy="28.5" r="3.4" fill={monochrome ? "currentColor" : `url(#${gradId})`} />

      {/* Lower-left overlapping conversation bubble */}
      <path
        d="M34 32C19.64 32 8 41.63 8 53.5C8 60.46 11.92 66.65 18 70.58L17.18 81.8C17.06 83.62 19.1 84.68 20.58 83.62L32.8 74.88C33.2 74.89 33.6 74.9 34 74.9C48.36 74.9 60 65.37 60 53.5C60 41.63 48.36 32 34 32Z"
        fill="var(--logo-cutout, transparent)"
        stroke={monochrome ? "currentColor" : `url(#${gradId})`}
        strokeWidth="5.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="24.5" cy="53.5" r="3.4" fill={monochrome ? "currentColor" : `url(#${gradId})`} />
      <circle cx="34" cy="53.5" r="3.4" fill={monochrome ? "currentColor" : `url(#${gradId})`} />
      <circle cx="43.5" cy="53.5" r="3.4" fill={monochrome ? "currentColor" : `url(#${gradId})`} />
    </svg>
  );
}

export interface TellioLogoProps {
  variant?: "horizontal" | "stacked" | "mark";
  showTagline?: boolean;
  tone?: "auto" | "dark" | "light";
  size?: "sm" | "md" | "lg";
  className?: string;
}

export function TellioLogo({
  variant = "horizontal",
  showTagline = false,
  tone = "auto",
  size = "md",
  className,
}: TellioLogoProps) {
  const markSizes = { sm: 28, md: 36, lg: 46 } as const;
  const textSizes = {
    sm: "text-lg",
    md: "text-xl",
    lg: "text-2xl",
  } as const;
  const taglineSizes = {
    sm: "text-[10px]",
    md: "text-xs",
    lg: "text-sm",
  } as const;

  const wordColor =
    tone === "dark" ? "text-[#F5F8F7]" : tone === "light" ? "text-[#071114]" : "text-foreground";

  const taglineBaseColor =
    tone === "dark"
      ? "text-[#F5F8F7]/85"
      : tone === "light"
        ? "text-[#071114]/80"
        : "text-muted-foreground";

  if (variant === "mark") {
    return <TellioMark size={markSizes[size]} className={className} />;
  }

  if (variant === "stacked") {
    return (
      <div className={cn("inline-flex flex-col items-center gap-2", className)}>
        <TellioMark size={markSizes[size] + 8} />
        <div className="text-center leading-none">
          <span className={cn("font-extrabold tracking-tight", textSizes[size], wordColor)}>
            TELLI<span className="text-[#00C7B7]">O</span>
          </span>
          {showTagline && (
            <p
              className={cn(
                "mt-1 font-medium tracking-normal",
                taglineSizes[size],
                taglineBaseColor,
              )}
            >
              Your voice, <span className="font-semibold text-[#00C7B7]">your terms.</span>
            </p>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className={cn("inline-flex items-center gap-2.5 select-none", className)}>
      <TellioMark size={markSizes[size]} />
      <span
        aria-hidden="true"
        className={cn(
          "w-[1.5px] rounded-full bg-gradient-to-b from-[#74E3D5] via-[#00C7B7] to-[#009EC2]",
          showTagline ? "h-8" : "h-5",
        )}
      />
      <div className="flex flex-col justify-center leading-none">
        <span className={cn("font-extrabold tracking-tight", textSizes[size], wordColor)}>
          TELLI<span className="text-[#00C7B7]">O</span>
        </span>
        {showTagline && (
          <span
            className={cn("mt-1 font-medium tracking-normal", taglineSizes[size], taglineBaseColor)}
          >
            Your voice, <span className="font-semibold text-[#00C7B7]">your terms.</span>
          </span>
        )}
      </div>
    </div>
  );
}
