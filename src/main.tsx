import { createRoot } from "react-dom/client";
import "@/shared/styles/base.css";
import { App } from "./App";
import { configureRequest } from "@/shared/utils/request";
import { useConnectionStore } from "@/features/connection/connectionStore";

configureRequest({
  getToken: () => useConnectionStore.getState().token,
  // 仅当 401 的 token 仍是当前会话 token 时才断开，避免过期旧 token 的请求误杀新会话
  onUnauthorized: (token) => {
    if (useConnectionStore.getState().token === token) {
      useConnectionStore.getState().disconnect();
    }
  },
});

createRoot(document.getElementById("root")!).render(
  <App />
);
