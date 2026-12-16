import QRCode from 'qrcode';
import { useEffect, useState } from 'react';

interface QRCodeSvgProps {
  value: string;
  size?: number;
  alt?: string;
  className?: string;
}

export function QRCodeSvg({
  value,
  size = 136,
  alt = 'QR code to open Mudde AI Android App',
  className = '',
}: QRCodeSvgProps) {
  const [dataUrl, setDataUrl] = useState<string>('');

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(value, {
      width: size * 2,
      margin: 1,
      color: {
        dark: '#030917',
        light: '#FFFFFF',
      },
      errorCorrectionLevel: 'M',
    })
      .then((url) => {
        if (active) setDataUrl(url);
      })
      .catch(() => {
        if (active) setDataUrl('');
      });
    return () => {
      active = false;
    };
  }, [value, size]);

  if (!dataUrl) {
    return (
      <div
        style={{ width: size, height: size }}
        className={`rounded-md bg-white/95 animate-pulse ${className}`}
        aria-label={alt}
      />
    );
  }

  return (
    <img
      src={dataUrl}
      width={size}
      height={size}
      alt={alt}
      className={`rounded-md bg-white p-1.5 shadow-sm ring-1 ring-[#0099FF]/30 ${className}`}
    />
  );
}
