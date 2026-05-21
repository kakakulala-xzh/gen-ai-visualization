import React from 'react';
import { Message } from '../types';
import { motion } from 'motion/react';

interface MessageItemProps {
  message: Message;
  isLatest?: boolean;
}

export const MessageItem: React.FC<MessageItemProps> = ({ message, isLatest = true }) => {
  const isAssistant = message.role === 'assistant';

  return (
    <div 
      id={`message-${message.id}`}
      className={`py-4 w-full flex ${isAssistant ? 'justify-start assistant-message' : 'justify-end user-message'} px-4 sm:px-8 transition-all duration-700 ${isLatest ? 'opacity-100' : 'opacity-85'}`}
    >
      <div className="max-w-[85%] sm:max-w-[75%]">
        {/* Content Box */}
        <div className="flex flex-col space-y-1">
          <div className={`text-[11px] font-semibold tracking-wide px-1 transition-colors duration-700 ${isLatest ? 'text-white' : 'text-gray-500'} ${isAssistant ? 'text-left' : 'text-right'}`}>
            {isAssistant ? 'ChatGPT' : 'You'}
          </div>
          <div 
            className={`p-4 border leading-relaxed whitespace-pre-wrap break-words text-[15px] transition-all duration-700 ${
              isLatest 
                ? 'text-white border-white bg-white/[0.06] shadow-[0_0_50px_rgba(255,255,255,0.12)] [text-shadow:0_0_12px_rgba(255,255,255,0.3)] scale-[1.01]' 
                : 'text-gray-200 border-gray-600 bg-transparent'
            } message-content ${
            isAssistant 
              ? 'rounded-2xl rounded-tl-none' 
              : 'rounded-2xl rounded-tr-none'
          }`}>
            {message.content}
            {message.imageUrl ? (
              <img
                src={message.imageUrl}
                alt="Generated placeholder"
                className="mt-3 w-full rounded-lg border border-white/20"
              />
            ) : null}
            {message.isTyping && (
              <motion.span
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ repeat: Infinity, duration: 0.8 }}
                className="inline-block w-2 h-4 ml-1 bg-gray-400 translate-y-0.5"
              />
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
