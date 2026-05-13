import { useEffect } from "react";
import { BrowserRouter, Navigate, Route, Routes, useNavigate } from "react-router-dom";

import Login from "@/screens/Login";
import Match from "@/screens/Match";
import Tavern from "@/screens/Tavern";
import { useSocketStore } from "@/store/socket";

function MatchNavigator() {
  const tick = useSocketStore((s) => s.matchEnterTick);
  const id = useSocketStore((s) => s.activeMatchId);
  const navigate = useNavigate();
  useEffect(() => {
    if (tick > 0 && id) navigate(`/match/${id}`);
  }, [tick, id, navigate]);
  return null;
}

export function Router() {
  return (
    <BrowserRouter>
      <MatchNavigator />
      <Routes>
        <Route path="/" element={<Login />} />
        <Route path="/tavern" element={<Tavern />} />
        <Route path="/match/:id" element={<Match />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
