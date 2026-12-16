import { useState } from 'react';

interface BrandLogoProps {
  variant?: 'horizontal' | 'square';
  surface?: 'dark' | 'light';
  alt?: string;
  className?: string;
}

export function BrandLogo({
  variant = 'horizontal',
  surface = 'dark',
  alt = 'Mudde AI — AI Laptops & Smart Computing, Kampala, Uganda',
  className = '',
}: BrandLogoProps) {
  const [failed, setFailed] = useState(false);

  const src =
    variant === 'square'
      ? '/assets/aistudio/1_693d5b4a.png'
      : '/assets/aistudio/1_cb1565a4.png';

  if (failed) {
    return (
      <div
        className={`inline-flex items-center gap-2 rounded-lg border border-[#0088FF]/40 bg-[#021033] px-2.5 py-1.5 text-white ${className}`}
      >
        <span className="flex h-6 w-6 items-center justify-center rounded bg-gradient-to-br from-[#00C2FF] to-[#005CE6] font-bold text-xs text-white">
          M
        </span>
        {variant === 'horizontal' && (
          <span className="text-sm font-bold tracking-tight whitespace-nowrap">
            Mudde <span className="text-[#38C6FF]">AI</span>
          </span>
        )}
      </div>
    );
  }

  if (surface === 'light') {
    return (
      <img
        src={src}
        alt={alt}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className={`block select-none object-contain ${className}`}
      />
    );
  }

  return (
    <div
      className={`inline-flex items-center justify-center rounded-lg bg-white ring-1 ring-[#0099FF]/30 shadow-sm overflow-hidden ${
        variant === 'square' ? 'p-1' : 'px-2.5 py-1.5'
      } ${className}`}
    >
      <img
        src={src}
        alt={alt}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className="block h-full w-auto max-w-full select-none object-contain"
      />
    </div>
  );
}
