import type { ImgHTMLAttributes } from "react";

type Props = ImgHTMLAttributes<HTMLImageElement> & {
  alt: string;
  fill?: boolean;
  priority?: boolean;
};

export default function Image({
  alt,
  fill,
  priority,
  className,
  ...props
}: Props) {
  return (
    <img
      {...props}
      alt={alt}
      className={
        fill ? `absolute inset-0 h-full w-full ${className ?? ""}` : className
      }
      loading={priority ? "eager" : "lazy"}
      fetchPriority={priority ? "high" : undefined}
    />
  );
}
