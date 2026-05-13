import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

import { Router } from "@/app/Router";
import "@/styles/pixel.css";

const el = document.getElementById("root");
if (!el) throw new Error("Missing #root");

createRoot(el).render(
  <StrictMode>
    <Router />
  </StrictMode>
);
