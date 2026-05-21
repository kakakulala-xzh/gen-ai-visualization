/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useCallback, useRef } from 'react';
import { MessageList } from './components/MessageList';
import { InputArea } from './components/InputArea';
import { Message } from './types';
import { defaultSceneId, dialogueScenes, SceneId, ScriptedReply } from './data/scriptedReplies';
import { initGlobalListeners, logInteraction } from './utils/interactionLogger';
import { BehaviorLayer } from './components/BehaviorLayer';

const TYPING_INTERVAL_MS = 30;
const DEFAULT_WAIT_MS = 600;

const randomDelay = (range?: [number, number]) => {
  if (!range) return DEFAULT_WAIT_MS;
  const [min, max] = range;
  if (max <= min) return min;
  return min + Math.floor(Math.random() * (max - min + 1));
};

export default function App() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isTyping, setIsTyping] = useState(false);
  const [isWaiting, setIsWaiting] = useState(false);
  const [activeSceneId, setActiveSceneId] = useState<SceneId>(defaultSceneId);
  const [inputResetKey, setInputResetKey] = useState(0);
  const [behaviorLayerKey, setBehaviorLayerKey] = useState(0);

  const typingTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const waitingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const scheduledTimersRef = useRef<ReturnType<typeof setTimeout>[]>([]);
  const currentTypedTextRef = useRef('');
  const generationTokenRef = useRef(0);

  const activeScene = dialogueScenes[activeSceneId];
  const isGenerating = isTyping || isWaiting;

  useEffect(() => {
    initGlobalListeners();
  }, []);

  const clearTimers = useCallback(() => {
    if (typingTimerRef.current) {
      clearInterval(typingTimerRef.current);
      typingTimerRef.current = null;
    }
    if (waitingTimerRef.current) {
      clearTimeout(waitingTimerRef.current);
      waitingTimerRef.current = null;
    }
    if (scheduledTimersRef.current.length > 0) {
      scheduledTimersRef.current.forEach((timer) => clearTimeout(timer));
      scheduledTimersRef.current = [];
    }
  }, []);

  useEffect(() => () => clearTimers(), [clearTimers]);

  const scheduleOnce = useCallback((callback: () => void, delayMs: number) => {
    const timer = setTimeout(() => {
      scheduledTimersRef.current = scheduledTimersRef.current.filter((it) => it !== timer);
      callback();
    }, delayMs);
    scheduledTimersRef.current.push(timer);
  }, []);

  const markLastAssistantNotTyping = useCallback(() => {
    setMessages((prev) => {
      const last = prev[prev.length - 1];
      if (!last || last.role !== 'assistant' || !last.isTyping) return prev;
      const updated = [...prev];
      updated[updated.length - 1] = { ...last, isTyping: false };
      return updated;
    });
  }, []);

  const stopGenerating = useCallback(() => {
    generationTokenRef.current += 1;
    clearTimers();
    setIsWaiting(false);
    setIsTyping(false);
    markLastAssistantNotTyping();
  }, [clearTimers, markLastAssistantNotTyping]);

  const clearVisualizationTraces = useCallback(() => {
    setBehaviorLayerKey((prev) => prev + 1);
  }, []);

  const startTypingReply = useCallback((reply: ScriptedReply, token: number) => {
    if (token !== generationTokenRef.current) return;

    setIsWaiting(false);
    setIsTyping(true);
    currentTypedTextRef.current = '';

    const assistantMsgId = `${Date.now()}-${Math.floor(Math.random() * 10000)}`;
    setMessages((prev) => [
      ...prev,
      {
        id: assistantMsgId,
        role: 'assistant',
        content: '',
        isTyping: true
      }
    ]);

    let charIndex = 0;
    typingTimerRef.current = setInterval(() => {
      if (token !== generationTokenRef.current) {
        clearTimers();
        return;
      }

      if (charIndex < reply.text.length) {
        currentTypedTextRef.current += reply.text[charIndex];
        setMessages((prev) => {
          const updated = [...prev];
          const target = updated.find((m) => m.id === assistantMsgId);
          if (target) target.content = currentTypedTextRef.current;
          return updated;
        });
        charIndex += 1;
        return;
      }

      clearTimers();
      setIsTyping(false);
      markLastAssistantNotTyping();

      if (reply.imageUrl) {
        const imageDelayMs = reply.imageDelayRangeMs ? randomDelay(reply.imageDelayRangeMs) : 0;
        if (imageDelayMs <= 0) {
          setMessages((prev) => {
            const updated = [...prev];
            const target = updated.find((m) => m.id === assistantMsgId);
            if (target) target.imageUrl = reply.imageUrl;
            return updated;
          });
        } else {
          scheduleOnce(() => {
            if (token !== generationTokenRef.current) return;
            setMessages((prev) => {
              const updated = [...prev];
              const target = updated.find((m) => m.id === assistantMsgId);
              if (target) target.imageUrl = reply.imageUrl;
              return updated;
            });
          }, imageDelayMs);
        }
      }
    }, TYPING_INTERVAL_MS);
  }, [clearTimers, markLastAssistantNotTyping, scheduleOnce]);

  const queueSceneReply = useCallback((sceneId: SceneId, replyIndex: number) => {
    const scene = dialogueScenes[sceneId];
    const reply = scene.replies[replyIndex % scene.replies.length];
    const waitMs = randomDelay(reply.waitRangeMs);
    const token = generationTokenRef.current;

    setIsWaiting(true);
    setIsTyping(false);
    logInteraction('generation_wait_started', { sceneId, waitMs, replyIndex });

    waitingTimerRef.current = setTimeout(() => {
      if (token !== generationTokenRef.current) return;
      startTypingReply(reply, token);
    }, waitMs);
  }, [startTypingReply]);

  const updateAssistantStatus = useCallback((messageId: string, text: string, token: number) => {
    if (token !== generationTokenRef.current) return;
    setMessages((prev) => {
      const updated = [...prev];
      const target = updated.find((m) => m.id === messageId);
      if (target) target.content = text;
      return updated;
    });
  }, []);

  const runImageGenerationFlow = useCallback((sceneId: SceneId, replyIndex: number) => {
    const scene = dialogueScenes[sceneId];
    const token = generationTokenRef.current;
    const statusUpdates = scene.statusUpdates ?? [
      '正在处理生成请求，请稍等。',
      '正在进行渲染。'
    ];
    const totalDurationMs = scene.generationDurationMs ?? 20000;
    const startDelayMs = 2000;
    const finalBufferMs = 2000;
    const availableSpan = Math.max(3000, totalDurationMs - startDelayMs - finalBufferMs);
    const stepMs = Math.max(1200, Math.floor(availableSpan / Math.max(statusUpdates.length, 1)));

    const fallbackFinal = scene.replies[replyIndex % scene.replies.length];
    const finalReply = scene.finalReply ?? fallbackFinal;

    setIsWaiting(true);
    setIsTyping(false);
    logInteraction('image_generation_started', { sceneId, totalDurationMs, statusCount: statusUpdates.length });

    const statusMessageId = `${Date.now()}-${Math.floor(Math.random() * 10000)}`;
    setMessages((prev) => [
      ...prev,
      {
        id: statusMessageId,
        role: 'assistant',
        content: statusUpdates[0] ?? '正在处理生成请求，请稍等。'
      }
    ]);

    statusUpdates.slice(1).forEach((statusText, index) => {
      scheduleOnce(() => {
        updateAssistantStatus(statusMessageId, statusText, token);
      }, startDelayMs + (index + 1) * stepMs);
    });

    scheduleOnce(() => {
      startTypingReply(finalReply, token);
    }, totalDurationMs);
  }, [scheduleOnce, startTypingReply, updateAssistantStatus]);

  const handleSendMessage = useCallback((text: string) => {
    if (isGenerating) return;

    const userMsg: Message = {
      id: Date.now().toString(),
      role: 'user',
      content: text
    };
    setMessages((prev) => [...prev, userMsg]);

    generationTokenRef.current += 1;
    clearTimers();
    const replyIndex = currentIndex;
    setCurrentIndex((prev) => prev + 1);

    if (activeScene.type === 'image_generation_waiting') {
      runImageGenerationFlow(activeSceneId, replyIndex);
      return;
    }

    queueSceneReply(activeSceneId, replyIndex);
  }, [activeScene.type, activeSceneId, clearTimers, currentIndex, isGenerating, queueSceneReply, runImageGenerationFlow]);

  const switchScene = useCallback((sceneId: SceneId) => {
    if (sceneId === activeSceneId) return;

    stopGenerating();
    setActiveSceneId(sceneId);
    setMessages([]);
    setCurrentIndex(0);
    setInputResetKey((prev) => prev + 1);
    clearVisualizationTraces();
    logInteraction('scene_switch', { sceneId });
  }, [activeSceneId, clearVisualizationTraces, stopGenerating]);

  return (
    <div id="main-container" className="flex flex-col h-screen bg-[#212121] text-gray-100 overflow-hidden font-sans">
      <BehaviorLayer
        key={behaviorLayerKey}
        isTyping={isTyping}
      />
      <div className="flex h-full relative">
        <div className="absolute left-4 bottom-28 z-20 flex flex-col gap-2">
          {(Object.keys(dialogueScenes) as SceneId[]).map((sceneId) => {
            const scene = dialogueScenes[sceneId];
            const active = sceneId === activeSceneId;
            return (
              <button
                key={scene.id}
                onClick={() => switchScene(scene.id)}
                className={`px-3 py-2 border text-xs tracking-[0.16em] uppercase text-left transition-colors ${
                  active
                    ? 'border-white text-white bg-white/10'
                    : 'border-gray-500 text-gray-400 hover:border-gray-300 hover:text-gray-200'
                }`}
              >
                {scene.buttonLabel}
              </button>
            );
          })}
        </div>

        <main className="flex-1 flex flex-col relative h-full">
          <MessageList messages={messages} />
          <InputArea
            onSend={handleSendMessage}
            onStop={stopGenerating}
            isGenerating={isGenerating}
            resetKey={inputResetKey}
          />
        </main>
      </div>
    </div>
  );
}
