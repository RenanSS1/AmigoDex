import React, { useEffect, useState } from 'react';
import { WifiOff } from 'lucide-react';

export const OfflineIndicator: React.FC = () => {
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed top-16 right-4 z-50 rounded-lg bg-amber-950/90 border border-amber-500/60 px-3 py-1.5 text-xs font-medium text-amber-200 flex items-center gap-2 shadow-lg"
    >
      <WifiOff className="w-3.5 h-3.5" />
      <span>Modo Offline · Progresso salvo localmente</span>
    </div>
  );
};
