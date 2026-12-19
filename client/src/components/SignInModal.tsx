import { useEffect, useRef, useState, type FormEvent } from "react";
import { isNativeAppShell, renderGoogleButton, type LocalAccountUser } from "../accountAuth";

type Props = {
  googleReady: boolean;
  error?: string;
  busy?: boolean;
  onClose: () => void;
  onContinue: () => void;
  onGoogleUser: (user: LocalAccountUser) => Promise<void>;
  onEmailSignIn: (email: string, name: string) => Promise<void>;
};

export function SignInModal({ googleReady, error, busy, onClose, onContinue, onGoogleUser, onEmailSignIn }: Props) {
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [emailBusy, setEmailBusy] = useState(false);
  const [emailError, setEmailError] = useState("");
  const [googleError, setGoogleError] = useState("");
  const [googleButtonReady, setGoogleButtonReady] = useState(false);
  const googleButtonRef = useRef<HTMLDivElement | null>(null);
  const onGoogleUserRef = useRef(onGoogleUser);
  const nativeApp = isNativeAppShell();
  onGoogleUserRef.current = onGoogleUser;

  useEffect(() => {
    if (nativeApp || !googleReady) return;
    const parent = googleButtonRef.current;
    if (!parent) return;
    let cancelled = false;
    void renderGoogleButton(
      parent,
      (user) => {
        if (cancelled) return;
        setGoogleError("");
        void onGoogleUserRef.current(user).catch((err) => {
          setGoogleError(err instanceof Error ? err.message : "Google sign-in failed.");
        });
      },
      (message) => {
        if (!cancelled) setGoogleError(message);
      },
    )
      .then((rendered) => {
        if (!cancelled) setGoogleButtonReady(rendered);
      })
      .catch(() => {
        if (!cancelled) setGoogleButtonReady(false);
      });
    return () => {
      cancelled = true;
      parent.replaceChildren();
    };
  }, [googleReady, nativeApp]);

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal signin-modal" onClick={(e) => e.stopPropagation()} role="dialog" aria-labelledby="signin-title">
        <div className="detail-head">
          <div>
            <p className="eyebrow">Google account</p>
            <h2 id="signin-title">Sign in with Google</h2>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close sign in">
            ×
          </button>
        </div>
        <p>
          Browsing, search, and the map stay open without an account. Sign in to save collections, sync food preferences, comment, leave reviews, and manage Real Food Verified Plus.
        </p>
        {(error || googleError) && <p className="form-error">{error || googleError}</p>}
        {!nativeApp && (
          <div
            ref={googleButtonRef}
            className="google-signin-button"
            data-google-signin-button={googleButtonReady ? "ready" : "loading"}
            aria-label="Sign in with Google"
          />
        )}
        {(nativeApp || !googleButtonReady) && (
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
          <p className="fine-print">Or continue with the email on your Google account.</p>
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
