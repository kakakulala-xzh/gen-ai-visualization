import { InteractionLog } from "../types";

const interactionLogs: InteractionLog[] = [];

export const logInteraction = (type: string, details: any = {}) => {
  const log: InteractionLog = {
    type,
    timestamp: Date.now(),
    details
  };
  interactionLogs.push(log);
  
  // In a real research platform, this would be sent to a server.
  // For now, we just console.log as requested.
  console.log("[Interaction Log]:", log);
};

export const initGlobalListeners = () => {
  // Mouse movements (throttled conceptually, but direct for logging here)
  window.addEventListener('mousemove', (e) => {
    // Only logging occasionally or on specific areas usually, but per requirement:
    // logInteraction('mousemove', { x: e.clientX, y: e.clientY });
  });

  window.addEventListener('click', (e) => {
    logInteraction('click', { x: e.clientX, y: e.clientY, target: (e.target as HTMLElement).id || (e.target as HTMLElement).tagName });
  });

  window.addEventListener('scroll', () => {
    logInteraction('scroll', { scrollY: window.scrollY });
  });

  window.addEventListener('focus', () => logInteraction('page_focus'));
  window.addEventListener('blur', () => logInteraction('page_blur'));
};
