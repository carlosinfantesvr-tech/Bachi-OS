import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../lib/pwa';

export function OfflineIndicator() {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed bottom-20 left-4 md:bottom-4 z-50 flex items-center gap-2 rounded-xl border border-amber-400/30 bg-amber-950/90 px-3.5 py-2 text-xs font-medium text-amber-200 shadow-lg backdrop-blur-md"
    >
      <WifiOff className="w-3.5 h-3.5 text-amber-300" aria-hidden="true" />
      <span>Sin conexión — Mostrando datos en caché</span>
    </div>
  );
}
