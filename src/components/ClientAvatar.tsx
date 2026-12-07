import React, { useState } from 'react';

interface ClientAvatarProps {
  name: string;
  src?: string;
  sizeClass?: string;
  textClass?: string;
  accent?: 'blue' | 'purple' | 'emerald';
}

export const ClientAvatar: React.FC<ClientAvatarProps> = ({
  name,
  src,
  sizeClass = 'w-10 h-10 rounded-xl',
  textClass = 'text-xs',
  accent = 'blue',
}) => {
  const [failed, setFailed] = useState(false);

  const initials = (name || 'SC')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0] || '')
    .join('')
    .toUpperCase();

  const palette =
    accent === 'purple'
      ? 'bg-purple-100 text-purple-900 border-purple-200'
      : accent === 'emerald'
      ? 'bg-emerald-100 text-emerald-900 border-emerald-200'
      : 'bg-blue-100 text-[#092b6b] border-blue-200';

  if (src && !failed) {
    return (
      <img
        src={src}
        alt={name}
        onError={() => setFailed(true)}
        className={`${sizeClass} object-cover shrink-0 border border-slate-200`}
      />
    );
  }

  return (
    <div
      className={`${sizeClass} ${palette} border font-black flex items-center justify-center shrink-0 select-none ${textClass}`}
      aria-label={name}
    >
      {initials || 'SC'}
    </div>
  );
};
