import type { ChatMessage as ChatMessageType } from "../types/chat";
import { Markdown } from "./Markdown";
import { mergeDuplicateDateSections } from "../utils/mergeDateSections";

interface Props {
  message: ChatMessageType;
}

export function ChatMessage({ message }: Props) {
  const isUser = message.role === "user";
  const content = isUser ? message.content : mergeDuplicateDateSections(message.content);

  return (
    <div className={`flex ${isUser ? "justify-end" : "justify-start"} mb-4`}>
      <div
        className={`max-w-[70%] rounded-lg px-4 py-2 ${
          isUser
            ? "bg-blue-600 text-white"
            : "bg-gray-100 text-gray-900 dark:bg-gray-800 dark:text-gray-100"
        }`}
      >
        {isUser ? (
          <p className="whitespace-pre-wrap text-sm">{message.content}</p>
        ) : (
          <Markdown content={content} />
        )}
      </div>
    </div>
  );
}
