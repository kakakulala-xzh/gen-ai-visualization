export interface Message {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  isTyping?: boolean;
  imageUrl?: string;
}

export interface InteractionLog {
  type: string;
  timestamp: number;
  details: any;
}
