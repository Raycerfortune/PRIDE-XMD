import React, { useEffect, useState } from 'react';
import { WifiOff } from 'lucide-react';

export const OfflineIndicator: React.FC = () => {
  const [online, setOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  useEffect(() => {
    const onOnline = () => setOnline(true);
    const onOffline = () => setOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  if (online) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="bg-[#FF00AA]/15 border-b border-[#FF00AA]/40 px-4 py-2 text-xs text-[#FFD6EC]"
    >
      <div className="max-w-7xl mx-auto flex items-center gap-2 font-mono">
        <WifiOff className="w-3.5 h-3.5 text-[#FF00AA] shrink-0" />
        <span>
          OFFLINE MODE — Showing cached interface. Live WhatsApp pairing and server API sync resume automatically once reconnected.
        </span>
      </div>
    </div>
  );
};
