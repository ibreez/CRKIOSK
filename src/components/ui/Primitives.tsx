import React from 'react';
import { AlertTriangle, CheckCircle2, Info, X } from 'lucide-react';
import { cn } from '../../lib/utils';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'outline' | 'danger' | 'ghost';
  size?: 'sm' | 'md' | 'lg';
}

export const Button: React.FC<ButtonProps> = ({
  variant = 'primary',
  size = 'md',
  className,
  children,
  ...props
}) => {
  const variants = {
    primary:
      'bg-[#0F4C5C] text-[#FAF7F2] hover:bg-[#0B3B47] active:bg-[#082B34] border border-transparent shadow-xs',
    secondary:
      'bg-[#1C1917] text-[#FAF7F2] hover:bg-[#292524] active:bg-[#0C0A09] border border-transparent shadow-xs',
    outline:
      'bg-white text-[#1C1917] hover:bg-[#F5F0E8] hover:text-[#1C1917] hover:border-[#C9BFAF] border border-[#DDD5C7]',
    danger:
      'bg-[#BE123C] text-white hover:bg-[#9F1239] active:bg-[#881337] border border-transparent shadow-xs',
    ghost:
      'bg-transparent text-[#57534E] hover:bg-[#EFE9DF] hover:text-[#1C1917] border border-transparent',
  };
  const sizes = {
    sm: 'px-3.5 py-1.5 text-xs min-h-[34px]',
    md: 'px-4 py-2 text-sm min-h-[40px]',
    lg: 'px-5 py-2.5 text-sm min-h-[44px]',
  };

  return (
    <button
      className={cn(
        'inline-flex items-center justify-center gap-2 rounded-lg font-medium transition-colors duration-150 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F4C5C] disabled:opacity-50 disabled:pointer-events-none cursor-pointer',
        variants[variant],
        sizes[size],
        className
      )}
      {...props}
    >
      {children}
    </button>
  );
};

export const Card: React.FC<{
  children: React.ReactNode;
  className?: string;
}> = ({ children, className }) => (
  <div
    className={cn(
      'rounded-xl border border-[#E4DDD0] bg-[#FFFEFC] shadow-[0_1px_2px_rgba(28,25,23,0.04)]',
      className
    )}
  >
    {children}
  </div>
);

export const Input: React.FC<React.InputHTMLAttributes<HTMLInputElement>> = ({
  className,
  ...props
}) => (
  <input
    className={cn(
      'w-full rounded-lg border border-[#DDD5C7] bg-white px-3.5 py-2 text-sm text-[#1C1917] placeholder:text-[#8C847A] transition-colors duration-150 hover:border-[#C9BFAF] focus:border-[#0F4C5C] focus:outline-none focus:ring-3 focus:ring-[#0F4C5C]/15 disabled:bg-[#F5F1E9] disabled:text-[#78716C]',
      className
    )}
    {...props}
  />
);

export const Select: React.FC<React.SelectHTMLAttributes<HTMLSelectElement>> = ({
  className,
  children,
  ...props
}) => (
  <select
    className={cn(
      'w-full rounded-lg border border-[#DDD5C7] bg-white px-3.5 py-2 text-sm text-[#1C1917] transition-colors duration-150 hover:border-[#C9BFAF] focus:border-[#0F4C5C] focus:outline-none focus:ring-3 focus:ring-[#0F4C5C]/15 disabled:bg-[#F5F1E9] disabled:text-[#78716C]',
      className
    )}
    {...props}
  >
    {children}
  </select>
);

export const Modal: React.FC<{
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  maxWidth?: string;
  children: React.ReactNode;
}> = ({ open, onClose, title, subtitle, maxWidth = 'max-w-lg', children }) => {
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#1C1917]/55 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
    >
      <div
        className={cn(
          'w-full rounded-xl border border-[#E4DDD0] bg-[#FFFEFC] shadow-2xl max-h-[90vh] flex flex-col',
          maxWidth
        )}
      >
        <div className="flex items-start justify-between gap-4 border-b border-[#EFE9DE] px-6 py-4">
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-[#1C1917]">{title}</h2>
            {subtitle && <p className="mt-0.5 text-xs text-[#57534E]">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-lg p-1.5 text-[#78716C] transition-colors hover:bg-[#F3EFE7] hover:text-[#1C1917] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="overflow-y-auto p-6">{children}</div>
      </div>
    </div>
  );
};

export const ConfirmDialog: React.FC<{
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  destructive?: boolean;
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}> = ({
  open,
  title,
  description,
  confirmLabel = 'Confirm',
  destructive = true,
  busy = false,
  onConfirm,
  onCancel,
}) => (
  <Modal open={open} onClose={onCancel} title={title} maxWidth="max-w-md">
    <div className="space-y-5">
      <div className="flex items-start gap-3">
        <div
          className={cn(
            'mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border',
            destructive
              ? 'border-[#FECDD3] bg-[#FFF1F2] text-[#BE123C]'
              : 'border-[#FDE68A] bg-[#FFFBEB] text-[#B45309]'
          )}
        >
          <AlertTriangle className="h-4 w-4" />
        </div>
        <p className="text-sm text-[#44403C] leading-relaxed">{description}</p>
      </div>
      <div className="flex items-center justify-end gap-2.5 pt-2">
        <Button type="button" variant="outline" onClick={onCancel} disabled={busy}>
          Cancel
        </Button>
        <Button
          type="button"
          variant={destructive ? 'danger' : 'primary'}
          onClick={onConfirm}
          disabled={busy}
        >
          {busy ? 'Working...' : confirmLabel}
        </Button>
      </div>
    </div>
  </Modal>
);

export const EmptyState: React.FC<{
  icon: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
}> = ({ icon, title, description, action }) => (
  <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[#D6CFC2] bg-[#F7F3EC] px-6 py-12 text-center">
    <div className="flex h-11 w-11 items-center justify-center rounded-lg border border-[#E4DDD0] bg-white text-[#0F4C5C] shadow-2xs">
      {icon}
    </div>
    <h3 className="mt-4 text-sm font-semibold text-[#1C1917]">{title}</h3>
    <p className="mt-1.5 max-w-md text-xs text-[#57534E] leading-relaxed">{description}</p>
    {action && <div className="mt-5">{action}</div>}
  </div>
);

export const StatusLabel: React.FC<{
  state: 'online' | 'offline' | 'pending' | 'syncing' | 'synced' | 'error' | 'revoked';
  label?: string;
}> = ({ state, label }) => {
  const map = {
    online: { color: 'text-[#0F766E]', dot: 'bg-[#0D9488]', text: label || 'Online' },
    synced: { color: 'text-[#0F766E]', dot: 'bg-[#0D9488]', text: label || 'Synced' },
    syncing: { color: 'text-[#B45309]', dot: 'bg-[#D97706]', text: label || 'Syncing' },
    pending: { color: 'text-[#B45309]', dot: 'bg-[#D97706]', text: label || 'Pending Approval' },
    offline: { color: 'text-[#57534E]', dot: 'bg-[#A8A29E]', text: label || 'Offline' },
    error: { color: 'text-[#BE123C]', dot: 'bg-[#E11D48]', text: label || 'Error' },
    revoked: { color: 'text-[#BE123C]', dot: 'bg-[#E11D48]', text: label || 'Revoked' },
  };
  const cfg = map[state];
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap',
        cfg.color
      )}
    >
      <span className={cn('h-1.5 w-1.5 rounded-full shrink-0', cfg.dot)} aria-hidden="true" />
      <span>{cfg.text}</span>
    </span>
  );
};

export const ToastBanner: React.FC<{
  message: string;
  tone?: 'success' | 'error' | 'info';
  onDismiss: () => void;
}> = ({ message, tone = 'info', onDismiss }) => {
  const styles = {
    success: 'border-[#99F6E4] bg-[#FFFEFC] text-[#1C1917]',
    error: 'border-[#FECDD3] bg-[#FFFEFC] text-[#1C1917]',
    info: 'border-[#E4DDD0] bg-[#FFFEFC] text-[#1C1917]',
  };
  const iconColors = {
    success: 'text-[#0F766E]',
    error: 'text-[#BE123C]',
    info: 'text-[#B45309]',
  };
  const Icon = tone === 'success' ? CheckCircle2 : tone === 'error' ? AlertTriangle : Info;
  return (
    <div
      className={cn(
        'fixed bottom-5 right-5 z-50 flex max-w-md items-center gap-3 rounded-xl border px-4 py-3 text-sm shadow-lg',
        styles[tone]
      )}
    >
      <Icon className={cn('h-4 w-4 shrink-0', iconColors[tone])} />
      <span className="flex-1 text-xs sm:text-sm font-medium">{message}</span>
      <button
        type="button"
        onClick={onDismiss}
        aria-label="Dismiss message"
        className="rounded-lg p-1 text-[#78716C] transition-colors hover:bg-[#F3EFE7] hover:text-[#1C1917] cursor-pointer"
      >
        <X className="h-3.5 w-3.5" />
      </button>
    </div>
  );
};
