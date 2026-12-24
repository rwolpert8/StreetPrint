"use client";

import { useEffect, useRef, useState } from "react";
import { sendResult, supportsShare } from "@/lib/share";

export function ShareResults({ text }: { text: string }) {
  const [nativeShare, setNativeShare] = useState(false);
  const [status, setStatus] = useState<"idle" | "pending" | "copied" | "manual">("idle");
  const preview = useRef<HTMLDetailsElement>(null);
  const message = useRef<HTMLTextAreaElement>(null);

  useEffect(() => { setNativeShare(supportsShare(navigator, text)); }, [text]);
  useEffect(() => {
    if (status !== "copied") return;
    const timer = window.setTimeout(() => setStatus("idle"), 2500);
    return () => window.clearTimeout(timer);
  }, [status]);

  async function send(action: "share" | "copy") {
    setStatus("pending");
    const result = await sendResult(navigator, action, text);
    setStatus(result);
    if (result === "manual" && preview.current) {
      preview.current.open = true;
      message.current?.focus();
      message.current?.select();
    }
  }

  return <div className="share-results">
    <div className="share-actions">
      {nativeShare && <button type="button" className="primary-button" disabled={status === "pending"} onClick={() => send("share")}>
        <svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 15V3m-5 5 5-5 5 5M5 12H3v9h18v-9h-2"/></svg>
        Share results
      </button>}
      <button type="button" className={nativeShare ? "secondary-button" : "primary-button"} disabled={status === "pending"} onClick={() => send("copy")}>
        <svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="8" y="8" width="13" height="13" rx="2"/><path d="M16 5V4a1 1 0 0 0-1-1H4a1 1 0 0 0-1 1v11a1 1 0 0 0 1 1h1"/></svg>
        {status === "copied" ? "Copied!" : "Copy results"}
      </button>
    </div>
    <div role="status" aria-live="polite">
      {status === "copied" && <span className="sr-only">Results copied to clipboard.</span>}
      {status === "manual" && <p>Copy the selected text below to share your results.</p>}
    </div>
    <details ref={preview}>
      <summary>Preview spoiler-free results</summary>
      <textarea ref={message} aria-label="Results to share" readOnly value={text}
        rows={text.split("\n").length} onFocus={(event) => event.currentTarget.select()} />
    </details>
  </div>;
}
