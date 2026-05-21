import React, { useState, useRef, useEffect } from 'react';
import { SendHorizontal, Square } from 'lucide-react';
import { logInteraction } from '../utils/interactionLogger';

interface InputAreaProps {
  onSend: (text: string) => void;
  onStop: () => void;
  isGenerating: boolean;
  resetKey?: number;
}

export const InputArea: React.FC<InputAreaProps> = ({ onSend, onStop, isGenerating, resetKey = 0 }) => {
  const [input, setInput] = useState('');
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const editCountRef = useRef(0);

  useEffect(() => {
    setInput('');
    editCountRef.current = 0;
  }, [resetKey]);

  const handleSend = () => {
    if (input.trim() && !isGenerating) {
      logInteraction('send_message', { length: input.length, edits: editCountRef.current });
      onSend(input);
      setInput('');
      editCountRef.current = 0;
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
    
    if (e.key === 'Backspace' || e.key === 'Delete') {
      logInteraction('backspace_pressed');
    }
    
    logInteraction('keydown', { key: e.key });
  };

  const handleChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const newVal = e.target.value;
    setInput(newVal);
    editCountRef.current += 1;
    logInteraction('input_change', { length: newVal.length });
    
    // Auto-resize
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
      textareaRef.current.style.height = `${Math.min(textareaRef.current.scrollHeight, 200)}px`;
    }
  };

  return (
    <div className="absolute bottom-0 left-0 right-0 p-4 pb-8 bg-gradient-to-t from-[#212121] via-[#212121] to-transparent">
      <div className="max-w-3xl mx-auto relative group">
        {isGenerating ? (
          <button 
            id="stop-button"
            onClick={() => {
              logInteraction('stop_generating');
              onStop();
            }}
            className="absolute -top-12 left-1/2 -translate-x-1/2 flex items-center gap-2 px-4 py-2 border border-gray-600 rounded bg-[#212121] hover:bg-[#2f2f2f] text-gray-200 text-sm transition-colors"
          >
            <Square size={14} fill="currentColor" />
            Stop generating
          </button>
        ) : null}

        <div className="relative flex items-end w-full border border-gray-600 rounded-xl bg-[#2f2f2f] shadow-lg overflow-hidden transition-all focus-within:border-gray-500 input-container">
          <textarea
            id="prompt-textarea"
            ref={textareaRef}
            rows={1}
            value={input}
            onChange={handleChange}
            onKeyDown={handleKeyDown}
            onBlur={() => logInteraction('input_blur')}
            onFocus={() => logInteraction('input_focus')}
            placeholder="Message ChatGPT..."
            className="w-full bg-transparent text-gray-100 p-3 pr-12 focus:outline-none resize-none max-h-[200px] leading-relaxed text-[15px]"
          />
          
          <button
            id="send-button"
            disabled={!input.trim() || isGenerating}
            onClick={handleSend}
            className={`absolute right-2 bottom-2 p-1.5 rounded-lg transition-colors ${
              input.trim() && !isGenerating
                ? 'bg-white text-black hover:bg-gray-200' 
                : 'text-gray-500 cursor-not-allowed'
            }`}
          >
            <SendHorizontal size={20} />
          </button>
        </div>
        
        <p className="mt-3 text-[11px] text-gray-500 text-center">
          ChatGPT can make mistakes. Check important info.
        </p>
      </div>
    </div>
  );
};
