type Props = {
  googleReady: boolean;
  error?: string;
  busy?: boolean;
  onClose: () => void;
  onContinue: () => void;
};

export function SignInModal({ googleReady, error, busy, onClose, onContinue }: Props) {
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal signin-modal" onClick={(e) => e.stopPropagation()} role="dialog" aria-labelledby="signin-title">
        <div className="detail-head">
          <div>
            <p className="eyebrow">{googleReady ? "Google account" : "Preview Google sign-in"}</p>
            <h2 id="signin-title">Continue with Google</h2>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close sign in">
            ×
          </button>
        </div>
        <p>
          Browsing, search, and the map stay open without an account. Sign in to save collections, sync food preferences, comment, and manage Real Food Verified Plus.
        </p>
        {!googleReady && (
          <p className="fine-print">
            Google OAuth keys are not configured yet, so this preview signs you into a demo Google account. Real Google sign-in turns on automatically when GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET are added.
          </p>
        )}
        {error && <p className="form-error">{error}</p>}
        <button type="button" className="btn btn-primary" onClick={onContinue} disabled={busy}>
          {busy ? "Signing in…" : googleReady ? "Continue with Google" : "Continue with preview Google account"}
        </button>
      </div>
    </div>
  );
}
