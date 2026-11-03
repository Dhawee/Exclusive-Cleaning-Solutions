import React from "react";

interface SparkleIconProps extends React.SVGProps<SVGSVGElement> {
  className?: string;
  size?: number;
  color?: string;
}

export function SparkleIcon({
  className = "w-4 h-4",
  size = 16,
  color = "#28ABE3",
  ...props
}: SparkleIconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="currentColor"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      style={{ color }}
      {...props}
    >
      {/* 4-point geometric brand sparkle matching Exclusive Cleaning Solutions logo */}
      <path d="M12 0C12 7 7 12 0 12C7 12 12 17 12 24C12 17 17 12 24 12C17 12 12 7 12 0Z" />
    </svg>
  );
}

export function DoubleSparkleIcon({ className = "w-5 h-5", ...props }: SparkleIconProps) {
  return (
    <svg
      width="24"
      height="24"
      viewBox="0 0 28 28"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      {...props}
    >
      {/* Primary large sparkle */}
      <path
        d="M16 2C16 8.5 11 13.5 4.5 13.5C11 13.5 16 18.5 16 25C16 18.5 21 13.5 27.5 13.5C21 13.5 16 8.5 16 2Z"
        fill="#28ABE3"
      />
      {/* Secondary smaller sparkle */}
      <path
        d="M7 2C7 4.5 5 6.5 2.5 6.5C5 6.5 7 8.5 7 11C7 8.5 9 6.5 11.5 6.5C9 6.5 7 4.5 7 2Z"
        fill="#28ABE3"
        opacity="0.85"
      />
    </svg>
  );
}
