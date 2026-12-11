import type { Metadata } from "next";
import { ChatWorkspace } from "../../../features/chat/ChatWorkspace";

export const metadata: Metadata = { title: "Chat" };

export default function ChatPage() {
  return <ChatWorkspace />;
}
