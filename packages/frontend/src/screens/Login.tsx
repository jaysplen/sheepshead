import { useEffect, useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";

import { validateNickname } from "@/lib/nickname";
import { useSocketStore } from "@/store/socket";

export default function Login() {
  const navigate = useNavigate();
  const connect = useSocketStore((s) => s.connect);
  const connectionStatus = useSocketStore((s) => s.connectionStatus);
  const joinLobby = useSocketStore((s) => s.joinLobby);
  const [nick, setNick] = useState("");
  const [localErr, setLocalErr] = useState<string | undefined>();
  const [serverErr, setServerErr] = useState<string | undefined>();
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    connect();
  }, [connect]);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setServerErr(undefined);
    const v = validateNickname(nick);
    setLocalErr(v);
    if (v) return;
    setBusy(true);
    const ack = await joinLobby(nick.trim());
    setBusy(false);
    if (!ack.ok) {
      if (ack.code === "E_NICK_TAKEN") setServerErr("That nickname is already in the tavern.");
      else if (ack.code === "E_NICK_INVALID") setServerErr("Nickname rejected by the server.");
      else setServerErr(ack.message);
      return;
    }
    navigate("/tavern");
  }

  return (
    <main className="screen-shell">
      <h1>The Sheep&apos;s Head</h1>
      <p>Enter a nickname to step into the tavern.</p>
      <form className="panel" onSubmit={onSubmit} style={{ marginTop: "1rem", maxWidth: 360 }}>
        <label htmlFor="nick" style={{ display: "block", marginBottom: "0.35rem" }}>
          Nickname
        </label>
        <input
          id="nick"
          data-testid="login-nickname"
          className="input"
          autoComplete="username"
          value={nick}
          onChange={(e) => setNick(e.target.value)}
          aria-invalid={!!(localErr || serverErr)}
          aria-describedby={localErr || serverErr ? "nick-err" : undefined}
        />
        {(localErr || serverErr) && (
          <p id="nick-err" className="error-text" role="alert">
            {localErr ?? serverErr}
          </p>
        )}
        <div style={{ marginTop: "0.75rem", display: "flex", gap: "0.5rem", alignItems: "center" }}>
          <button
            className="btn btn-primary"
            type="submit"
            data-testid="login-submit"
            disabled={busy || connectionStatus !== "connected"}
          >
            Enter Tavern
          </button>
          <span style={{ fontSize: "0.85rem", color: "var(--ash)" }}>
            {connectionStatus === "connected" ? "" : "Connecting…"}
          </span>
        </div>
      </form>
    </main>
  );
}
