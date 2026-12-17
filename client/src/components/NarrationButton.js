import useNarration from "../hooks/useNarration";

const STYLES = `
@keyframes elysian-narration-spin {
  to { transform: rotate(360deg); }
}
@keyframes elysian-narration-pulse {
  0% { transform: scale(1); opacity: 0.55; }
  70% { transform: scale(1.35); opacity: 0; }
  100% { transform: scale(1.35); opacity: 0; }
}
`;

function MicIcon({ size = 26 }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M12 2a3 3 0 0 1 3 3v7a3 3 0 0 1-6 0V5a3 3 0 0 1 3-3z" />
      <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
      <path d="M12 19v3" />
    </svg>
  );
}

function PauseIcon() {
  return (
    <svg
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
    >
      <rect x="6" y="5" width="4" height="14" rx="1" />
      <rect x="14" y="5" width="4" height="14" rx="1" />
    </svg>
  );
}

function PlayIcon() {
  return (
    <svg
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
    >
      <path d="M8 5.5v13a1 1 0 0 0 1.5.87l11-6.5a1 1 0 0 0 0-1.74l-11-6.5A1 1 0 0 0 8 5.5z" />
    </svg>
  );
}

function StopIcon() {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
    >
      <rect x="5" y="5" width="14" height="14" rx="2" />
    </svg>
  );
}

/*
 * Floating narration button for the reader.
 *
 * Idle: press to start reading the current chapter or page aloud.
 * Preparing: audio for the first sentences is being synthesized.
 * Playing: press to pause, press again to resume.
 * Error: the message is shown next to the button; press to retry.
 */
function NarrationButton({ getText, getNextText, theme }) {
  const { status, error, toggle, stop } = useNarration({ getText, getNextText });

  const accent = theme?.accent || theme?.text || "#6b46c1";
  const surface = theme?.background || "#FFFFFF";
  const foreground = theme?.text || "#1a1a1a";

  const active = status === "playing" || status === "paused";
  const busy = status === "preparing";

  const label =
    status === "playing"
      ? "Pause narration"
      : status === "paused"
      ? "Resume narration"
      : status === "preparing"
      ? "Preparing narration"
      : "Listen to this book";

  const statusText =
    status === "playing"
      ? "Reading aloud"
      : status === "paused"
      ? "Paused"
      : status === "preparing"
      ? "Preparing…"
      : "";

  return (
    <>
      <style>{STYLES}</style>

      <div
        style={{
          position: "fixed",
          right: "24px",
          bottom: "72px",
          zIndex: 100000,
          display: "flex",
          alignItems: "center",
          gap: "10px",
          pointerEvents: "none",
        }}
      >
        {(statusText || error) && (
          <div
            role={error ? "alert" : "status"}
            style={{
              pointerEvents: "auto",
              maxWidth: "280px",
              padding: "8px 12px",
              borderRadius: "10px",
              background: surface,
              color: error ? "#b42318" : foreground,
              border: `1px solid ${
                error ? "#b42318" : theme?.accent || foreground
              }`,
              boxShadow: "0 4px 14px rgba(0,0,0,0.2)",
              fontSize: "13px",
              lineHeight: 1.4,
            }}
          >
            {error ? error : statusText}

            {active && !error && (
              <button
                type="button"
                onClick={stop}
                title="Stop narration"
                aria-label="Stop narration"
                style={{
                  marginLeft: "10px",
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "5px",
                  background: "transparent",
                  border: `1px solid ${accent}`,
                  color: foreground,
                  borderRadius: "6px",
                  padding: "2px 7px",
                  cursor: "pointer",
                  fontSize: "12px",
                }}
              >
                <StopIcon />
                Stop
              </button>
            )}
          </div>
        )}

        <button
          type="button"
          onClick={toggle}
          title={error ? `Narration failed: ${error}` : label}
          aria-label={label}
          aria-pressed={active}
          style={{
            pointerEvents: "auto",
            position: "relative",
            width: "58px",
            height: "58px",
            borderRadius: "50%",
            border: `1px solid ${accent}`,
            background: active ? accent : surface,
            color: active ? surface : accent,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            cursor: "pointer",
            boxShadow: "0 6px 18px rgba(0,0,0,0.28)",
            flexShrink: 0,
          }}
        >
          {busy && (
            <span
              style={{
                position: "absolute",
                inset: "-4px",
                borderRadius: "50%",
                border: `2px solid ${accent}`,
                borderTopColor: "transparent",
                animation:
                  "elysian-narration-spin 0.9s linear infinite",
              }}
            />
          )}

          {status === "playing" && (
            <span
              style={{
                position: "absolute",
                inset: 0,
                borderRadius: "50%",
                border: `2px solid ${accent}`,
                animation: "elysian-narration-pulse 1.8s ease-out infinite",
              }}
            />
          )}

          {status === "playing" ? (
            <PauseIcon />
          ) : status === "paused" ? (
            <PlayIcon />
          ) : (
            <MicIcon />
          )}
        </button>
      </div>
    </>
  );
}

export default NarrationButton;
