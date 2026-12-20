import { ModalPortal } from "./ModalPortal";

export function DeleteAccountModal({
  busy,
  onCancel,
  onConfirm,
}: {
  busy?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  return (
    <ModalPortal>
      <div className="modal-backdrop moderation-backdrop" onClick={onCancel}>
        <div
          className="modal moderation-modal"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-account-title"
          onClick={(event) => event.stopPropagation()}
        >
          <h2 id="delete-account-title">Delete Account</h2>
          <p>
            Deleting your account permanently removes your Real Food Verified profile, saved places and collections, preferences, and local account data, then signs you out.
          </p>
          <p className="fine-print">
            An App Store subscription is not canceled by deleting the account. Manage or cancel Plus in iOS Settings &gt; Apple Account &gt; Subscriptions.
          </p>
          <div className="scan-actions">
            <button type="button" className="btn btn-primary" onClick={onConfirm} disabled={busy}>
              {busy ? "Deleting…" : "Delete Account"}
            </button>
            <button type="button" className="btn btn-ghost" onClick={onCancel} disabled={busy}>
              Cancel
            </button>
          </div>
        </div>
      </div>
    </ModalPortal>
  );
}
