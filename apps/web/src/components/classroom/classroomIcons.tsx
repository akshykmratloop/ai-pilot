import type { IconProps } from "@/components/ui";

function Svg({ children, ...props }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      width="1em"
      height="1em"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden={props["aria-label"] ? undefined : true}
      focusable="false"
      {...props}
    >
      {children}
    </svg>
  );
}

export function PlayIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M6 4v16l12-8z" fill="currentColor" stroke="none" />
    </Svg>
  );
}

export function PauseIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M6 4h4v16H6zM14 4h4v16h-4z" fill="currentColor" stroke="none" />
    </Svg>
  );
}

export function SkipBackIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M4 5v14M19 5l-9 7 9 7z" />
    </Svg>
  );
}

export function SkipNextIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M20 5v14M5 5l9 7-9 7z" />
    </Svg>
  );
}

export function VolumeIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M3 9v6h4l5 5V4L7 9H3zM15.54 3.54a9 9 0 0 1 0 12.72M18.88 7.12a5 5 0 0 1 0 9.76" />
    </Svg>
  );
}

export function VolumeOffIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M11 5L6 9H2v6h4l5 5v-4M15.5 1.1a10 10 0 0 1 7.07 17.07M22.07 22.07a10 10 0 0 1-14.14-14.14" />
    </Svg>
  );
}

export function MicIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M12 1a3 3 0 0 0-3 3v12a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3zM8 19a6 6 0 0 0 8 0M9 15H3v2a6 6 0 0 0 12 0v-2h-6z" />
    </Svg>
  );
}

export function SendIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M22 2 11 13m11-11-4 20-7-10-10-7 20-4z" />
    </Svg>
  );
}

export function SparklesIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M15 4h4l-1 3h3l-4 2 1 3-3-2-3 2 1-3-4-2h3l-1-3h4M3 20h4l-1 3h3l-4 2 1 3-3-2-3 2 1-3-4-2h3l-1-3h4M9 10h4l-1 3h3l-4 2 1 3-3-2-3 2 1-3-4-2h3l-1-3h4" />
    </Svg>
  );
}
