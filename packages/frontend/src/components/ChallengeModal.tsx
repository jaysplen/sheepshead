import type { Challenge } from "@sheepshead/shared";

export interface ChallengeModalProps {
  challenge: Challenge | null;
  fromNickname: string;
  onRespond: (challengeId: string, accept: boolean) => void;
  onDismiss: () => void;
}

export function ChallengeModal({
  challenge,
  fromNickname,
  onRespond,
  onDismiss
}: ChallengeModalProps) {
  if (!challenge) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="challenge-title"
      style={{
        position: "fixed",
        inset: 0,
        background: "color-mix(in srgb, var(--ink) 75%, transparent)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        zIndex: 50
      }}
    >
      <div className="panel" style={{ maxWidth: 420 }}>
        <h2 id="challenge-title">Challenge received</h2>
        <p>
          <strong>{fromNickname}</strong> challenges you to a match.
        </p>
        <div style={{ display: "flex", gap: "0.5rem", marginTop: "1rem" }}>
          <button
            type="button"
            className="btn btn-primary"
            data-testid="challenge-accept"
            onClick={() => onRespond(challenge.id, true)}
          >
            Accept
          </button>
          <button type="button" className="btn" onClick={() => onRespond(challenge.id, false)}>
            Decline
          </button>
          <button type="button" className="btn" onClick={onDismiss}>
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
