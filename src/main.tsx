import { createRoot } from "react-dom/client";
import "@/shared/styles/base.css";
import { App } from "./App";
import { configureRequest } from "@/shared/utils/request";
import { useConnectionStore } from "@/features/connection/connectionStore";

configureRequest({
  getToken: () => useConnectionStore.getState().token,
  onUnauthorized: () => useConnectionStore.getState().disconnect(),
});

createRoot(document.getElementById("root")!).render(
  <App />
);
