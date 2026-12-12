import { useId } from "react";
import { cn } from "@/lib/utils";

interface PinkFolderIconProps {
  hasItems?: boolean;
  className?: string;
}

/**
 * Windows 11-inspired large 3D layered pink folder SVG icon,
 * matched to the app's #FFC9D7 pastel pink header palette.
 */
export function PinkFolderIcon({
  hasItems = false,
  className,
}: PinkFolderIconProps) {
  const uid = useId().replace(/:/g, "");
  const backGrad = `folder-back-${uid}`;
  const frontGrad = `folder-front-${uid}`;
  const shadowId = `folder-shadow-${uid}`;

  return (
    <svg
      viewBox="0 0 120 100"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={cn("select-none", className)}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={backGrad} x1="60" y1="10" x2="60" y2="82" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#F59AB3" />
          <stop offset="100%" stopColor="#E66C95" />
        </linearGradient>
        <linearGradient id={frontGrad} x1="60" y1="30" x2="60" y2="92" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFDCE6" />
          <stop offset="48%" stopColor="#FFC9D7" />
          <stop offset="100%" stopColor="#F8A3BC" />
        </linearGradient>
        <filter id={shadowId} x="-8%" y="-6%" width="116%" height="120%">
          <feDropShadow dx="0" dy="3" stdDeviation="2.8" floodColor="#000000" floodOpacity="0.22" />
        </filter>
      </defs>

      <g filter={`url(#${shadowId})`}>
        {/* Back Folder Shell & Tab */}
        <path
          d="M12 20C12 15.5817 15.5817 12 20 12H44.5C47.1 12 49.55 13.25 51.05 15.35L54.2 19.75C55.15 21.1 56.7 21.9 58.35 21.9H100C104.418 21.9 108 25.4817 108 29.9V82C108 86.4183 104.418 90 100 90H20C15.5817 90 12 86.4183 12 82V20Z"
          fill={`url(#${backGrad})`}
        />

        {/* Peeking paper sheets when folder contains lots (like Windows 11 Explorer) */}
        {hasItems && (
          <g>
            <rect
              x="24"
              y="22"
              width="72"
              height="44"
              rx="4"
              fill="#FFF8FA"
              stroke="#F3C4D3"
              strokeWidth="1"
            />
            <rect x="33" y="30" width="34" height="3.2" rx="1.6" fill="#F2B8C9" />
            <rect x="33" y="37" width="52" height="2.6" rx="1.3" fill="#F6D5DF" />
          </g>
        )}

        {/* Front Folder Flap */}
        <path
          d="M10 40C10 35.5817 13.5817 32 18 32H45.2C47.3 32 49.35 31.25 50.95 29.9L53.8 27.5C55.4 26.15 57.45 25.4 59.55 25.4H102C106.418 25.4 110 28.9817 110 33.4V83C110 87.4183 106.418 91 102 91H18C13.5817 91 10 87.4183 10 83V40Z"
          fill={`url(#${frontGrad})`}
        />

        {/* Soft glossy highlight along top edge of front flap */}
        <path
          d="M18 33H45.2C47.55 33 49.85 32.15 51.65 30.65L54.5 28.25C55.9 27.05 57.7 26.4 59.55 26.4H102C105.866 26.4 109 29.534 109 33.4"
          stroke="#FFF4F7"
          strokeOpacity="0.85"
          strokeWidth="1.2"
          strokeLinecap="round"
        />

        {/* Bottom rim depth line */}
        <path
          d="M14 87.5C15.2 89.2 17.1 90 19.2 90H100.8C102.9 90 104.8 89.2 106 87.5"
          stroke="#DB7C9D"
          strokeOpacity="0.45"
          strokeWidth="1.4"
          strokeLinecap="round"
        />
      </g>
    </svg>
  );
}
