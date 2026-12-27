import { cn } from "@/lib/utils";
import { FocalImage } from "./FocalImage";

type Props = {
  src: string;
  fallbackSrc?: string;
  alt?: string;
  isEager?: boolean;
  className?: string;
};

/** Shows a photo from edge to edge without cutting anything off; a soft copy of it fills any space left. */
export function WholePhoto({ src, fallbackSrc, alt = "", isEager, className }: Props) {
  return (
    <span className={cn("absolute inset-0 block overflow-hidden", className)}>
      <FocalImage src={src} fallbackSrc={fallbackSrc} isEager={isEager} className="scale-110 opacity-70 blur-2xl" />
      <FocalImage src={src} fallbackSrc={fallbackSrc} alt={alt} isEager={isEager} className="object-contain" />
    </span>
  );
}
