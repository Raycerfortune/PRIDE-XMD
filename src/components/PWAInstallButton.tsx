import React, { useState } from 'react';
import { Smartphone } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC = () => {
  const { canInstall, isInstalled, promptInstall } = usePWAInstall();
  const [installing, setInstalling] = useState(false);

  if (isInstalled || !canInstall) return null;

  return (
    <button
      type="button"
      disabled={installing}
      onClick={async () => {
        setInstalling(true);
        try {
          await promptInstall();
        } finally {
          setInstalling(false);
        }
      }}
      className="px-3 py-2 rounded-lg border border-[#39FF14]/45 bg-[#39FF14]/10 text-[#39FF14] hover:bg-[#39FF14]/20 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
    >
      <Smartphone className="w-3.5 h-3.5" />
      <span>{installing ? 'Installing...' : 'Install App'}</span>
    </button>
  );
};
