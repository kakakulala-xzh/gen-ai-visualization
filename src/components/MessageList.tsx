import React, { useEffect, useRef } from 'react';
import { Message } from '../types';
import { MessageItem } from './MessageItem';

interface MessageListProps {
  messages: Message[];
}

export const MessageList: React.FC<MessageListProps> = ({ messages }) => {
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  // Find the index of the last user message
  const lastUserIndex = [...messages].reverse().findIndex(m => m.role === 'user');
  const actualLastUserIndex = lastUserIndex === -1 ? -1 : messages.length - 1 - lastUserIndex;

  return (
    <div className="flex-1 overflow-y-auto w-full pt-4 pb-32 scroll-smooth">
      <div className="max-w-5xl mx-auto w-full flex flex-col">
        {messages.map((msg, idx) => (
          <MessageItem 
            key={msg.id} 
            message={msg} 
            isLatest={idx >= actualLastUserIndex}
          />
        ))}
      </div>
      <div ref={bottomRef} />
    </div>
  );
};
