import { useEffect, useMemo } from "react";
import { useNavigate } from "react-router-dom";

import { ChallengeModal } from "@/components/ChallengeModal";
import { useSocketStore } from "@/store/socket";

export default function Tavern() {
  const navigate = useNavigate();
  const lobby = useSocketStore((s) => s.lobby);
  const selfNickname = useSocketStore((s) => s.selfNickname);
  const incomingChallenge = useSocketStore((s) => s.incomingChallenge);
  const challengeUser = useSocketStore((s) => s.challengeUser);
  const respondChallenge = useSocketStore((s) => s.respondChallenge);
  const clearIncomingChallenge = useSocketStore((s) => s.clearIncomingChallenge);
  const playTheShade = useSocketStore((s) => s.playTheShade);
  const leaveLobby = useSocketStore((s) => s.leaveLobby);

  useEffect(() => {
    if (!selfNickname) navigate("/");
  }, [selfNickname, navigate]);

  const challengerNick = useMemo(() => {
    if (!incomingChallenge || !lobby) return "Unknown";
    return (
      lobby.users.find((u) => u.socketId === incomingChallenge.fromSocketId)?.nickname ?? "Unknown"
    );
  }, [incomingChallenge, lobby]);

  const selfId = useMemo(() => {
    if (!lobby || !selfNickname) return undefined;
    return lobby.users.find((u) => u.nickname === selfNickname)?.socketId;
  }, [lobby, selfNickname]);

  return (
    <main className="screen-shell">
      <header style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <h1>Tavern</h1>
        <button
          type="button"
          className="btn"
          onClick={() => {
            leaveLobby();
            navigate("/");
          }}
        >
          Leave
        </button>
      </header>
      <p>Signed in as {selfNickname}</p>
      <section className="panel" style={{ marginTop: "1rem" }} data-testid="tavern-patrons">
        <h2>Patrons</h2>
        <ul style={{ listStyle: "none", padding: 0 }}>
          {(lobby?.users ?? []).map((u) => (
            <li
              key={u.socketId}
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                padding: "0.35rem 0",
                borderBottom: "1px solid var(--ash)"
              }}
            >
              <span tabIndex={0}>
                {u.nickname} <small style={{ color: "var(--brass)" }}>({u.status})</small>
              </span>
              {u.socketId !== selfId && u.nickname !== "The Shade" && (
                <button
                  type="button"
                  className="btn"
                  data-testid={`tavern-challenge-${u.nickname}`}
                  onClick={() => challengeUser(u.socketId)}
                >
                  Challenge
                </button>
              )}
            </li>
          ))}
        </ul>
        <div style={{ marginTop: "1rem" }}>
          <button
            type="button"
            className="btn btn-primary"
            data-testid="tavern-play-shade"
            onClick={() => playTheShade()}
          >
            Play The Shade
          </button>
        </div>
      </section>
      <ChallengeModal
        challenge={incomingChallenge}
        fromNickname={challengerNick}
        onRespond={respondChallenge}
        onDismiss={clearIncomingChallenge}
      />
    </main>
  );
}
