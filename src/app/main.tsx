import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { startWebApp } from "../platform/webApp";
import { App } from "./App";
import "../ui/tokens.css";

startWebApp();

const root = document.getElementById("root");
if (!root) {
  throw new Error("#root element is missing in index.html");
}

createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
