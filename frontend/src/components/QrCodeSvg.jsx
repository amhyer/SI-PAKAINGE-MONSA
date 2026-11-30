import { useEffect, useState } from 'react';
import QRCode from 'qrcode';

export default function QrCodeSvg({
  value,
  size = 148,
  label = 'QR Code Lacak Tiket',
  caption = 'Pindai QR untuk Cek Balasan',
}) {
  const [qrDataUrl, setQrDataUrl] = useState('');

  useEffect(() => {
    let active = true;
    if (!value) {
      setQrDataUrl('');
      return;
    }
    QRCode.toDataURL(value, {
      margin: 1,
      width: size,
      color: { dark: '#0B2D52', light: '#FFFFFF' },
    })
      .then((dataUrl) => {
        if (active) setQrDataUrl(dataUrl);
      })
      .catch(() => {
        if (active) setQrDataUrl('');
      });
    return () => {
      active = false;
    };
  }, [value, size]);

  if (!qrDataUrl) return null;

  return (
    <div
      className="inline-flex flex-col items-center bg-white p-2 rounded-2xl border border-slate-200 shadow-xs"
      aria-label={label}
    >
      <img
        src={qrDataUrl}
        alt={label}
        width={size}
        height={size}
        className="block rounded-lg"
        style={{ width: size, height: size }}
      />
      {caption && <span className="text-[9px] font-bold text-slate-500 mt-1">{caption}</span>}
    </div>
  );
}
