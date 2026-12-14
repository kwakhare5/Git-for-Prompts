import Link from 'next/link';
import Image from 'next/image';

interface BrandLogoProps {
  href?: string;
  onClick?: () => void;
  className?: string;
  title?: string;
  subtitle?: string | null;
  hideText?: boolean;
  iconSize?: number;
  textClassName?: string;
}

export function BrandLogo({
  href = '/',
  onClick,
  className,
  title,
  subtitle = 'Prompt VCS',
  hideText = false,
  iconSize = 28,
  textClassName,
}: BrandLogoProps) {
  return (
    <Link
      href={href}
      onClick={onClick}
      title={title}
      className={`font-sans text-sm font-semibold text-zinc-100 hover:text-white transition-colors inline-flex items-center gap-2.5 group select-none ${className ?? ''}`}
    >
      <Image
        src="/icon.svg"
        alt="Git for Prompts Logo"
        width={iconSize}
        height={iconSize}
        unoptimized
        style={{ width: iconSize, height: iconSize }}
        className="rounded-lg shrink-0 group-hover:scale-105 transition-transform"
      />
      {!hideText && (
        <div className="flex flex-col min-w-0">
          <span
            className={
              textClassName ??
              'font-semibold text-sm text-zinc-100 tracking-tight leading-none font-sans truncate'
            }
          >
            Git for Prompts
          </span>
          {subtitle && (
            <span className="type-label text-zinc-400 mt-0.5 leading-none">{subtitle}</span>
          )}
        </div>
      )}
    </Link>
  );
}
