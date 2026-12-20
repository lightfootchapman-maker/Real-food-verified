import { useEffect, useRef, useState } from "react";
import { canUseAppleSignIn, isNativeAppShell, renderGoogleButton, signInWithApple, type LocalAccountUser } from "../accountAuth";
import { ModalPortal } from "./ModalPortal";

type Props = {
  googleReady: boolean;
  error?: string;
  busy?: boolean;
  onClose: () => void;
  onContinue: () => void;
  onGoogleUser: (user: LocalAccountUser) => Promise<void>;
  onAppleUser: (user: LocalAccountUser) => Promise<void>;
};

function AppleLogo() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path
        fill="currentColor"
        d="M16.37 12.64c.03 3.2 2.8 4.27 2.83 4.28-.02.08-.44 1.52-1.46 3.01-.88 1.29-1.8 2.57-3.24 2.6-1.42.03-1.87-.84-3.49-.84-1.62 0-2.13.81-3.47.87-1.39.05-2.45-1.4-3.34-2.68-1.82-2.63-3.21-7.43-1.34-10.68.93-1.61 2.59-2.63 4.39-2.66 1.37-.03 2.66.92 3.49.92.83 0 2.4-1.14 4.04-.97.69.03 2.62.28 3.86 2.09-.1.06-2.3 1.34-2.27 4.06zM14.7 5.3c.74-.9 1.24-2.14 1.1-3.38-1.07.04-2.36.71-3.12 1.61-.69.8-1.29 2.08-1.13 3.3 1.19.09 2.41-.6 3.15-1.53z"
      />
    </svg>
  );
}

export function SignInModal({ googleReady, error, busy, onClose, onContinue, onGoogleUser, onAppleUser }: Props) {
  const [googleError, setGoogleError] = useState("");
  const [appleError, setAppleError] = useState("");
  const [appleBusy, setAppleBusy] = useState(false);
  const [googleButtonReady, setGoogleButtonReady] = useState(false);
  const googleButtonRef = useRef<HTMLDivElement | null>(null);
  const onGoogleUserRef = useRef(onGoogleUser);
  const onAppleUserRef = useRef(onAppleUser);
  const nativeApp = isNativeAppShell();
  const appleAvailable = canUseAppleSignIn();
  onGoogleUserRef.current = onGoogleUser;
  onAppleUserRef.current = onAppleUser;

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

  async function continueWithApple() {
    setAppleBusy(true);
    setAppleError("");
    try {
      if (!appleAvailable) {
        setAppleError("Sign in with Apple is available in the iPhone app.");
        return;
      }
      const user = await signInWithApple();
      await onAppleUserRef.current(user);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Sign in with Apple failed.";
      if (/cancel/i.test(message)) return;
      setAppleError(message);
    } finally {
      setAppleBusy(false);
    }
  }

  return (
    <ModalPortal>
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal signin-modal" onClick={(e) => e.stopPropagation()} role="dialog" aria-labelledby="signin-title">
        <div className="detail-head">
          <div>
            <p className="eyebrow">Account</p>
            <h2 id="signin-title">Sign in</h2>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close sign in">
            ×
          </button>
        </div>
        <p>
          Browsing, search, and the map stay open without an account. Sign in with Apple or Google to save collections, sync food preferences, comment, leave reviews, and manage Real Food Verified Plus.
        </p>
        {(error || googleError || appleError) && <p className="form-error">{error || googleError || appleError}</p>}
        <div className="signin-actions">
          <button
            type="button"
            className="apple-signin-button"
            onClick={() => void continueWithApple()}
            disabled={busy || appleBusy}
          >
            <AppleLogo />
            <span>{appleBusy ? "Signing in…" : "Sign in with Apple"}</span>
          </button>
          {!nativeApp && (
            <div
              ref={googleButtonRef}
              className="google-signin-button"
              data-google-signin-button={googleButtonReady ? "ready" : "loading"}
              aria-label="Sign in with Google"
            />
          )}
          {(nativeApp || !googleButtonReady) && (
            <button type="button" className="btn btn-primary google-continue-button" onClick={onContinue} disabled={busy || appleBusy}>
              {busy ? "Signing in…" : "Continue with Google"}
            </button>
          )}
        </div>
      </div>
    </div>
    </ModalPortal>
  );
}
