import React from 'react';

export const SADIP_LOGO_URL = `${import.meta.env.BASE_URL}assets/aistudio/SADIP_Digital_Attendance_Badge_3a16fb3a.png`;

interface SadipLogoProps {
  className?: string;
  alt?: string;
}

export const SadipLogo: React.FC<SadipLogoProps> = ({
  className = 'w-10 h-10',
  alt = 'Logo resmi SADIP Sistem Absensi Digital Praktis',
}) => (
  <img
    src={SADIP_LOGO_URL}
    alt={alt}
    referrerPolicy="no-referrer"
    className={`aspect-square object-contain rounded-full bg-white p-0.5 shrink-0 select-none ${className}`}
  />
);

