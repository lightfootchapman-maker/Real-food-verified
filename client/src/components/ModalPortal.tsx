import { useEffect, type ReactNode } from "react";
import { createPortal } from "react-dom";

export function ModalPortal({ children }: { children: ReactNode }) {
  useEffect(() => {
    const next = Number(document.body.dataset.modalCount || "0") + 1;
    document.body.dataset.modalCount = String(next);
    document.body.classList.add("modal-open");
    return () => {
      const remaining = Math.max(0, Number(document.body.dataset.modalCount || "1") - 1);
      document.body.dataset.modalCount = String(remaining);
      if (remaining === 0) document.body.classList.remove("modal-open");
    };
  }, []);

  if (typeof document === "undefined") return null;
  return createPortal(children, document.body);
}
