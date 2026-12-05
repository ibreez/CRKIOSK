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
      'bg-blue-600 text-white hover:bg-blue-700 active:bg-blue-800 border border-transparent shadow-xs',
    secondary:
      'bg-zinc-900 text-white hover:bg-zinc-800 active:bg-zinc-950 border border-transparent shadow-xs',
    outline:
      'bg-white text-zinc-700 hover:bg-zinc-50 hover:text-zinc-900 hover:border-zinc-300 border border-zinc-200 shadow-[0_1px_2px_rgba(15,23,42,0.03)]',
    danger:
      'bg-rose-600 text-white hover:bg-rose-700 active:bg-rose-800 border border-transparent shadow-xs',
    ghost:
      'bg-transparent text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900 border border-transparent',
  };
  const sizes = {
    sm: 'px-3 py-1.5 text-xs',
    md: 'px-4 py-2 text-sm',
    lg: 'px-5 py-2.5 text-sm',
  };

  return (
    <button
      className={cn(
        'inline-flex items-center justify-center gap-2 rounded-xl font-medium transition-colors duration-150 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 disabled:opacity-50 disabled:pointer-events-none cursor-pointer',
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
      'rounded-2xl border border-zinc-200/90 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.03)]',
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
      'w-full rounded-xl border border-zinc-200 bg-white px-3.5 py-2 text-sm text-zinc-900 placeholder:text-zinc-400 transition-colors duration-150 hover:border-zinc-300 focus:border-blue-600 focus:outline-none focus:ring-3 focus:ring-blue-600/12 disabled:bg-zinc-50 disabled:text-zinc-500',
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
      'w-full rounded-xl border border-zinc-200 bg-white px-3.5 py-2 text-sm text-zinc-900 transition-colors duration-150 hover:border-zinc-300 focus:border-blue-600 focus:outline-none focus:ring-3 focus:ring-blue-600/12 disabled:bg-zinc-50 disabled:text-zinc-500',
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
      className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/55 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
    >
      <div
        className={cn(
          'w-full rounded-2xl border border-zinc-200/90 bg-white shadow-2xl max-h-[90vh] flex flex-col',
          maxWidth
        )}
      >
        <div className="flex items-start justify-between gap-4 border-b border-zinc-100 px-6 py-4">
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-zinc-900">{title}</h2>
            {subtitle && <p className="mt-0.5 text-xs text-zinc-500">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-xl p-1.5 text-zinc-400 transition-colors hover:bg-zinc-100 hover:text-zinc-700 cursor-pointer"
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
            'mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border',
            destructive
              ? 'border-rose-200 bg-rose-50 text-rose-600'
              : 'border-amber-200 bg-amber-50 text-amber-600'
          )}
        >
          <AlertTriangle className="h-4 w-4" />
        </div>
        <p className="text-sm text-zinc-600 leading-relaxed">{description}</p>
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
  <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-zinc-300/90 bg-zinc-50/50 px-6 py-12 text-center">
    <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-zinc-200 bg-white text-zinc-600 shadow-2xs">
      {icon}
    </div>
    <h3 className="mt-4 text-sm font-semibold text-zinc-900">{title}</h3>
    <p className="mt-1.5 max-w-md text-xs text-zinc-500 leading-relaxed">{description}</p>
    {action && <div className="mt-5">{action}</div>}
  </div>
);

export const StatusLabel: React.FC<{
  state: 'online' | 'offline' | 'pending' | 'syncing' | 'synced' | 'error' | 'revoked';
  label?: string;
}> = ({ state, label }) => {
  const map = {
    online: { color: 'text-emerald-700', dot: 'bg-emerald-600', text: label || 'Online' },
    synced: { color: 'text-emerald-700', dot: 'bg-emerald-600', text: label || 'Synced' },
    syncing: { color: 'text-amber-700', dot: 'bg-amber-500', text: label || 'Syncing' },
    pending: { color: 'text-amber-700', dot: 'bg-amber-500', text: label || 'Pending Approval' },
    offline: { color: 'text-zinc-500', dot: 'bg-zinc-400', text: label || 'Offline' },
    error: { color: 'text-rose-700', dot: 'bg-rose-600', text: label || 'Error' },
    revoked: { color: 'text-rose-700', dot: 'bg-rose-600', text: label || 'Revoked' },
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
    success: 'border-emerald-200 bg-white text-zinc-900 shadow-emerald-950/5',
    error: 'border-rose-200 bg-white text-zinc-900 shadow-rose-950/5',
    info: 'border-zinc-200 bg-white text-zinc-900',
  };
  const iconColors = {
    success: 'text-emerald-600',
    error: 'text-rose-600',
    info: 'text-blue-600',
  };
  const Icon = tone === 'success' ? CheckCircle2 : tone === 'error' ? AlertTriangle : Info;
  return (
    <div
      className={cn(
        'fixed bottom-5 right-5 z-50 flex max-w-md items-center gap-3 rounded-2xl border px-4 py-3 text-sm shadow-xl',
        styles[tone]
      )}
    >
      <Icon className={cn('h-4 w-4 shrink-0', iconColors[tone])} />
      <span className="flex-1 text-xs sm:text-sm font-medium">{message}</span>
      <button
        type="button"
        onClick={onDismiss}
        aria-label="Dismiss message"
        className="rounded-lg p-1 text-zinc-400 transition-colors hover:bg-zinc-100 hover:text-zinc-700 cursor-pointer"
      >
        <X className="h-3.5 w-3.5" />
      </button>
    </div>
  );
};
