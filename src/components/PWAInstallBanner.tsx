import { Download, X, Smartphone } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { useState, useEffect } from 'react';
import { toast } from 'sonner';
import './PWAInstallBanner.css';

export default function PWAInstallBanner() {
  const { canInstall, isInstalling, install, dismiss } = usePWAInstall();
  const [visible, setVisible] = useState(false);

  // Delay appearance so it doesn't flash on load
  useEffect(() => {
    if (canInstall) {
      const t = setTimeout(() => setVisible(true), 2500);
      return () => clearTimeout(t);
    }
  }, [canInstall]);

  const handleDismiss = () => {
    setVisible(false);
    setTimeout(dismiss, 300); // wait for slide-out animation
  };

  if (!canInstall || !visible) return null;

  return (
    <div className="pwa-banner">
      {/* Icon */}
      <div className="pwa-icon">
        <Smartphone size={22} />
      </div>

      {/* Text */}
      <div className="pwa-text">
        <p className="pwa-title">Install SwineSys</p>
        <p className="pwa-subtitle">Add to home screen for a full-screen app experience</p>
      </div>

      {/* Install button */}
      <button
        onClick={() => void install().catch(() => toast.error('The browser could not install SwineSys.'))}
        disabled={isInstalling}
        className="pwa-install-btn"
      >
        <Download size={14} />
        {isInstalling ? '…' : 'Install'}
      </button>

      {/* Dismiss */}
      <button
        onClick={handleDismiss}
        className="pwa-dismiss-btn"
        aria-label="Dismiss install prompt"
      >
        <X size={16} />
      </button>
    </div>
  );
}
