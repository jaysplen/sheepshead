import { useEffect, useMemo } from "react";
import { useNavigate, useParams } from "react-router-dom";

import { Hand } from "@/components/Hand";
import { HpBar } from "@/components/HpBar";
import { TrickArea } from "@/components/TrickArea";
import { TrumpPicker } from "@/components/TrumpPicker";
import { useSocketStore } from "@/store/socket";

export default function Match() {
  const { id } = useParams();
  const navigate = useNavigate();
  const game = useSocketStore((s) => s.game);
  const youAre = useSocketStore((s) => s.youAre);
  const opponent = useSocketStore((s) => s.opponent);
  const legalCardIds = useSocketStore((s) => s.legalCardIds);
  const playCard = useSocketStore((s) => s.playCard);
  const declareTrump = useSocketStore((s) => s.declareTrump);
  const concedeMatch = useSocketStore((s) => s.concedeMatch);
  const lastHandSummary = useSocketStore((s) => s.lastHandSummary);
  const clearHandToast = useSocketStore((s) => s.clearHandToast);
  const activeMatchId = useSocketStore((s) => s.activeMatchId);

  const oppId = opponent?.id;

  const hand = game?.currentHand;
  const trick = useMemo(() => {
    if (!hand) return undefined;
    return hand.tricks[hand.currentTrickIndex];
  }, [hand]);

  const myCards = useMemo(() => {
    if (!hand || !youAre) return [];
    return hand.hands[youAre] ?? [];
  }, [hand, youAre]);

  const oppHandCount = useMemo(() => {
    if (!hand || !oppId) return 0;
    return (hand.hands[oppId] ?? []).length;
  }, [hand, oppId]);

  const showTrumpPicker = useMemo(() => {
    if (!hand || !youAre) return false;
    return hand.phase === "declare" && hand.declarerId === youAre;
  }, [hand, youAre]);

  useEffect(() => {
    if (activeMatchId && id && activeMatchId !== id) {
      navigate(`/match/${activeMatchId}`, { replace: true });
    }
  }, [activeMatchId, id, navigate]);

  useEffect(() => {
    if (game?.phase === "ended") {
      const t = window.setTimeout(() => navigate("/tavern"), 2200);
      return () => window.clearTimeout(t);
    }
    return undefined;
  }, [game?.phase, navigate]);

  if (!id) {
    return (
      <main className="screen-shell">
        <p>Missing match route.</p>
      </main>
    );
  }

  if (!youAre) {
    return (
      <main className="screen-shell">
        <p>No active match session. Return from the tavern after joining a table.</p>
        <button type="button" className="btn" onClick={() => navigate("/tavern")}>
          Back to tavern
        </button>
      </main>
    );
  }

  return (
    <main className="screen-shell" data-testid="match-screen">
      <header style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <h1>Match</h1>
        <button type="button" className="btn" onClick={() => navigate("/tavern")}>
          Exit
        </button>
      </header>
      <p style={{ fontSize: "0.9rem" }}>Table {id}</p>

      <section style={{ display: "grid", gap: "1rem", marginTop: "1rem" }}>
        <div className="panel">
          <HpBar label={opponent?.nickname ?? "Opponent"} current={oppId ? (game?.hp[oppId] ?? 0) : 0} />
          <p style={{ marginTop: "0.5rem" }}>Hand size: {oppHandCount}</p>
        </div>

        <div className="panel">
          <h2 className="visually-hidden">Trick</h2>
          <TrickArea trick={trick} youAre={youAre} scale={2} />
        </div>

        <div className="panel">
          <HpBar label="You" current={youAre ? (game?.hp[youAre] ?? 0) : 0} />
          <p style={{ marginTop: "0.5rem" }}>
            Turn:{" "}
            {hand?.turnPlayerId === youAre ? (
              <strong style={{ color: "var(--gaslamp)" }}>Yours</strong>
            ) : (
              <span>Opponent</span>
            )}
          </p>
          {showTrumpPicker && <TrumpPicker onPick={(suit) => declareTrump(suit)} />}
          {hand?.phase === "play" && (
            <Hand
              cards={myCards}
              legalIds={legalCardIds}
              onPlay={(c) => playCard(c.id)}
              disabled={hand.turnPlayerId !== youAre}
              scale={2}
            />
          )}
        </div>

        <div style={{ display: "flex", gap: "0.5rem" }}>
          <button type="button" className="btn" onClick={() => concedeMatch()}>
            Concede
          </button>
        </div>
      </section>

      {lastHandSummary && (
        <div
          role="status"
          className="panel"
          style={{
            position: "fixed",
            bottom: "1rem",
            right: "1rem",
            maxWidth: 360,
            display: "flex",
            gap: "0.5rem",
            alignItems: "center"
          }}
        >
          <span>{lastHandSummary}</span>
          <button type="button" className="btn" onClick={() => clearHandToast()}>
            Dismiss
          </button>
        </div>
      )}
    </main>
  );
}
