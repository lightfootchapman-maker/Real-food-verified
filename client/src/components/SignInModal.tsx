import { useState, type FormEvent } from "react";

type Props = {
  googleReady: boolean;
  error?: string;
  busy?: boolean;
  onClose: () => void;
  onContinue: () => void;
  onEmailSignIn: (email: string, name: string) => Promise<void>;
};

export function SignInModal({ googleReady, error, busy, onClose, onContinue, onEmailSignIn }: Props) {
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [emailBusy, setEmailBusy] = useState(false);
  const [emailError, setEmailError] = useState("");

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal signin-modal" onClick={(e) => e.stopPropagation()} role="dialog" aria-labelledby="signin-title">
        <div className="detail-head">
          <div>
            <p className="eyebrow">{googleReady ? "Google account" : "Account sign-in"}</p>
            <h2 id="signin-title">{googleReady ? "Sign in with Google" : "Continue with Email"}</h2>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close sign in">
            ×
          </button>
        </div>
        <p>
          Browsing, search, and the map stay open without an account. Sign in to save collections, sync food preferences, comment, leave reviews, and manage Real Food Verified Plus.
        </p>
        {!googleReady && (
          <p className="fine-print">
            Google sign-in cannot finish in this app yet. Enter the email on your Google account and a display name to sign in now. Your session stays on this device.
          </p>
        )}
        {error && <p className="form-error">{error}</p>}
        {googleReady && (
          <button type="button" className="btn btn-primary" onClick={onContinue} disabled={busy}>
            {busy ? "Signing in…" : "Sign in with Google"}
          </button>
        )}
        <form
          className="email-signin"
          onSubmit={(event: FormEvent) => {
            event.preventDefault();
            setEmailBusy(true);
            setEmailError("");
            void onEmailSignIn(email, name)
              .catch((err) => setEmailError(err instanceof Error ? err.message : "Could not sign in."))
              .finally(() => setEmailBusy(false));
          }}
        >
          <label>
            Display name
            <input
              type="text"
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="Your name"
              autoComplete="name"
            />
          </label>
          <label>
            Google account email
            <input
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="you@gmail.com"
              autoComplete="email"
              required
            />
          </label>
          {emailError && <p className="form-error">{emailError}</p>}
          <button type="submit" className="btn btn-secondary" disabled={emailBusy || busy}>
            {emailBusy ? "Signing in…" : "Continue with Email"}
          </button>
        </form>
      </div>
    </div>
  );
}
