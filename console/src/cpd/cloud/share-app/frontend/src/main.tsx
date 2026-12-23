// Phase 3.2b — share-app entry point
// Hydrate from __SHARE_DATA__ (SSR) or fetch via ?token= (dev)
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import "./styles/global.css";

const root = document.getElementById("root");
if (root) {
  createRoot(root).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}
