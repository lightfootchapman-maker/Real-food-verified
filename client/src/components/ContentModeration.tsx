import { useEffect, useState } from "react";
import { submitContentReport } from "../api";
import {
  REPORT_REASONS,
  blockAuthor,
  saveReport,
  showAppToast,
  type ContentKind,
  type ReportReason,
} from "../moderation";
import { ModalPortal } from "./ModalPortal";

type Target = {
  kind: ContentKind;
  contentId: string;
  author: string;
  label: string;
};

export function UgcActions({
  kind,
  contentId,
  author,
  label,
  ownContent = false,
}: {
  kind: ContentKind;
  contentId: string;
  author: string;
  label: string;
  ownContent?: boolean;
}) {
  const [reportOpen, setReportOpen] = useState(false);
  const [blockOpen, setBlockOpen] = useState(false);

  return (
    <div className="ugc-actions">
      <button type="button" className="ugc-action" onClick={() => setReportOpen(true)}>
        Report
      </button>
      {!ownContent && (
        <button type="button" className="ugc-action" onClick={() => setBlockOpen(true)}>
          Block user
        </button>
      )}
      {reportOpen && (
        <ReportModal
          target={{ kind, contentId, author, label }}
          onClose={() => setReportOpen(false)}
        />
      )}
      {blockOpen && (
        <BlockModal
          author={author}
          onClose={() => setBlockOpen(false)}
        />
      )}
    </div>
  );
}

function ReportModal({ target, onClose }: { target: Target; onClose: () => void }) {
  const [reason, setReason] = useState<ReportReason | "">("");

  function submit() {
    if (!reason) return;
    const report = saveReport({
      kind: target.kind,
      contentId: target.contentId,
      author: target.author,
      reason,
    });
    void submitContentReport(report).catch(() => undefined);
    showAppToast("Thanks — report submitted and content hidden");
    onClose();
  }

  return (
    <ModalPortal>
      <div className="modal-backdrop moderation-backdrop" onClick={onClose}>
        <div
          className="modal moderation-modal"
          role="dialog"
          aria-modal="true"
          aria-labelledby="report-title"
          onClick={(event) => event.stopPropagation()}
        >
          <h2 id="report-title">Report {target.label}</h2>
          <p>Choose a reason. This {target.label} will be hidden for you right away.</p>
          <div className="report-reasons" role="radiogroup" aria-label="Report reason">
            {REPORT_REASONS.map((item) => (
              <label key={item} className={`report-reason ${reason === item ? "is-selected" : ""}`}>
                <input
                  type="radio"
                  name="report-reason"
                  checked={reason === item}
                  onChange={() => setReason(item)}
                />
                {item}
              </label>
            ))}
          </div>
          <div className="scan-actions">
            <button type="button" className="btn btn-primary" onClick={submit} disabled={!reason}>
              Submit report
            </button>
            <button type="button" className="btn btn-ghost" onClick={onClose}>
              Cancel
            </button>
          </div>
        </div>
      </div>
    </ModalPortal>
  );
}

function BlockModal({ author, onClose }: { author: string; onClose: () => void }) {
  function confirmBlock() {
    blockAuthor(author);
    const name = author.replace(/\.+$/, "");
    showAppToast(`Blocked ${name}. Their reviews and comments are hidden.`);
    onClose();
  }

  return (
    <ModalPortal>
      <div className="modal-backdrop moderation-backdrop" onClick={onClose}>
        <div
          className="modal moderation-modal"
          role="dialog"
          aria-modal="true"
          aria-labelledby="block-title"
          onClick={(event) => event.stopPropagation()}
        >
          <h2 id="block-title">Block {author}?</h2>
          <p>
            Reviews and comments from {author} will be hidden across Real Food Verified. You can unblock them later in Profile.
          </p>
          <div className="scan-actions">
            <button type="button" className="btn btn-primary" onClick={confirmBlock}>
              Block user
            </button>
            <button type="button" className="btn btn-ghost" onClick={onClose}>
              Cancel
            </button>
          </div>
        </div>
      </div>
    </ModalPortal>
  );
}

export function useModerationTick() {
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const refresh = () => setTick((value) => value + 1);
    window.addEventListener("rfv-moderation-changed", refresh);
    return () => window.removeEventListener("rfv-moderation-changed", refresh);
  }, []);
  return tick;
}
