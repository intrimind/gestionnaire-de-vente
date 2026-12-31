import { AlertTriangle } from 'lucide-react';
import { Modal } from './Modal';

interface ConfirmDeleteModalProps {
  open: boolean;
  title: string;
  itemLabel: string;
  warning?: string;
  confirmLabel?: string;
  onCancel: () => void;
  onConfirm: () => void;
}

export function ConfirmDeleteModal({
  open,
  title,
  itemLabel,
  warning,
  confirmLabel = 'Supprimer définitivement',
  onCancel,
  onConfirm,
}: ConfirmDeleteModalProps) {
  return (
    <Modal
      open={open}
      onClose={onCancel}
      title={title}
      maxWidthClass="max-w-md"
      footer={
        <>
          <button
            type="button"
            onClick={onCancel}
            className="rounded-md border border-line-strong px-4 py-2 text-xs font-medium text-ink hover:bg-surface-muted"
          >
            Annuler
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="rounded-md bg-danger px-4 py-2 text-xs font-medium text-white hover:opacity-90"
          >
            {confirmLabel}
          </button>
        </>
      }
    >
      <div className="space-y-3 text-xs">
        <p className="text-ink">
          Voulez-vous vraiment supprimer{' '}
          <span className="font-semibold">« {itemLabel} »</span> ? Cette action est
          irréversible.
        </p>
        {warning && (
          <div className="flex items-start gap-2 rounded-md border border-danger/35 bg-danger-soft px-3 py-2.5 text-danger">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{warning}</span>
          </div>
        )}
      </div>
    </Modal>
  );
}
