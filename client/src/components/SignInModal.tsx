import { useEffect, useRef, useState } from "react";
import { isNativeAppShell, renderGoogleButton, type LocalAccountUser } from "../accountAuth";
import { ModalPortal } from "./ModalPortal";

type Props = {
  googleReady: boolean;
  error?: string;
  busy?: boolean;
  onClose: () => void;
  onContinue: () => void;
  onGoogleUser: (user: LocalAccountUser) => Promise<void>;
};

export function SignInModal({ googleReady, error, busy, onClose, onContinue, onGoogleUser }: Props) {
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
    <ModalPortal>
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
          Browsing, search, and the map stay open without an account. Sign in with Google to save collections, sync food preferences, comment, leave reviews, and manage Real Food Verified Plus.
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
      </div>
    </div>
    </ModalPortal>
  );
}
