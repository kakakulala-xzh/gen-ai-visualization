import React, { useEffect, useRef } from 'react';
import p5 from 'p5';
import { logInteraction } from '../utils/interactionLogger';

interface Segment {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  createdAt: number;
  inInput: boolean;
  isNode?: boolean;
}

interface ClickMarker {
  x: number;
  y: number;
  radius: number;
  alpha: number;
  createdAt: number;
  inInput: boolean;
}

interface Label {
  x: number;
  y: number;
  text: string;
  alpha: number;
  createdAt: number;
}

interface CodeParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  char: string;
  alpha: number;
}

interface SemanticRule {
  label: string;
  tokens: string[];
  weight?: number;
}

interface SemanticAnchor {
  id: string;
  messageId: string;
  token: string;
  labels: string[];
  labelIndex: number;
  lastSwitchAt: number;
}

interface BehaviorLayerProps {
  isTyping: boolean;
}

export const BehaviorLayer: React.FC<BehaviorLayerProps> = ({ isTyping }) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const isTypingRef = useRef(isTyping);

  useEffect(() => {
    isTypingRef.current = isTyping;
  }, [isTyping]);

  useEffect(() => {
    if (!containerRef.current) return;

    const sketch = (p: p5) => {
      let segments: Segment[] = [];
      let clickMarkers: ClickMarker[] = [];
      let labels: Label[] = [];
      let codeParticles: CodeParticle[] = [];
      
      let stayTimer = 0;
      let dwellX = 0;
      let dwellY = 0;
      let lastMouseX = 0;
      let lastMouseY = 0;
      let smoothX = 0;
      let smoothY = 0;
      let scanX = 0;
      let semanticAnchors: SemanticAnchor[] = [];
      let lastSemanticScanAt = 0;
      const STAY_THRESHOLD = 5;
      const STAY_TIME_THRESHOLD = 30;
      const SEMANTIC_SCAN_INTERVAL = 900;
      const SEMANTIC_LABEL_SWITCH_MS = 1600;
      const TAG_GREEN = [50, 255, 90] as const;

      const semanticRules: SemanticRule[] = [
        { label: 'GOAL_CLEAR', tokens: ['帮我', '生成', '写一篇', '主题', '适合做壁纸'], weight: 1.2 },
        { label: 'GOAL_VAGUE', tokens: ['随便', '看着办', '都可以', '差不多'], weight: 1 },
        { label: 'REFINE_REQUEST', tokens: ['一点', '更', '调整', '减少', '保持', '柔和', '简洁'], weight: 1.1 },
        { label: 'REQUIREMENT_SHIFT', tokens: ['换', '改成', '别用', '换一种'], weight: 1 },
        { label: 'CONFIRMATION_SIGNAL', tokens: ['方向对了', '就沿着', '继续', '可以'], weight: 1.2 },
        { label: 'ACCEPTANCE_SIGNAL', tokens: ['很好', '可以了', '就这样', '采纳'], weight: 1.2 },
        { label: 'CONFUSION_SIGNAL', tokens: ['没懂', '什么意思', '不明白'], weight: 1.2 },
        { label: 'FRUSTRATION_SIGNAL', tokens: ['不对', '不行', '太', '错', '不要这种'], weight: 1.2 },
        { label: 'IMPATIENCE_SIGNAL', tokens: ['快点', '怎么还', '太慢', '还没好'], weight: 1.2 },
        { label: 'TRUST_SIGNAL_LOW', tokens: ['不要照抄', '别乱改', '按我说', '照抄'], weight: 1.3 },
        { label: 'CONTROL_STRONG', tokens: ['不要', '必须', '请重新', '直接'], weight: 1.15 },
        { label: 'COLLABORATIVE_TONE', tokens: ['请', '麻烦', '希望', '帮我'], weight: 1 }
      ];

      const unique = (items: string[]) => [...new Set(items)];

      const buildLabelPool = (text: string, matchedLabels: string[]) => {
        const score = new Map<string, number>();
        semanticRules.forEach((rule) => {
          const hitCount = rule.tokens.filter((token) => text.includes(token)).length;
          if (hitCount > 0) {
            score.set(rule.label, (score.get(rule.label) ?? 0) + hitCount * (rule.weight ?? 1));
          }
        });
        matchedLabels.forEach((label) => {
          score.set(label, (score.get(label) ?? 0) + 1.5);
        });
        const sorted = [...score.entries()]
          .sort((a, b) => b[1] - a[1])
          .map(([label]) => label);
        const pool = unique([...sorted, ...matchedLabels]).slice(0, 3);
        return pool.length > 0 ? pool : ['GOAL_CLEAR', 'COLLABORATIVE_TONE'];
      };

      const findTokenRect = (contentEl: HTMLElement, token: string): DOMRect | null => {
        const walker = document.createTreeWalker(contentEl, NodeFilter.SHOW_TEXT);
        let current = walker.nextNode();
        while (current) {
          const textNode = current as Text;
          const text = textNode.nodeValue ?? '';
          const index = text.indexOf(token);
          if (index >= 0) {
            const range = document.createRange();
            range.setStart(textNode, index);
            range.setEnd(textNode, index + token.length);
            const rects = range.getClientRects();
            if (rects.length > 0) {
              return rects[0];
            }
            const rect = range.getBoundingClientRect();
            if (rect.width > 0 || rect.height > 0) return rect;
          }
          current = walker.nextNode();
        }
        return null;
      };

      const rebuildSemanticAnchors = () => {
        const userMessages = document.querySelectorAll('.user-message');
        const newAnchors: SemanticAnchor[] = [];
        const now = p.millis();

        userMessages.forEach((msg) => {
          const messageEl = msg as HTMLElement;
          if (!messageEl.id) return;
          const contentEl = messageEl.querySelector('.message-content') as HTMLElement | null;
          if (!contentEl) return;

          const text = (contentEl.innerText || '').trim();
          if (!text) return;

          const tokenMatches: Array<{ token: string; label: string }> = [];
          semanticRules.forEach((rule) => {
            rule.tokens.forEach((token) => {
              if (text.includes(token)) {
                tokenMatches.push({ token, label: rule.label });
              }
            });
          });

          const dedupedTokens = unique(
            tokenMatches
              .sort((a, b) => b.token.length - a.token.length)
              .map((item) => item.token)
          ).slice(0, 3);

          const matchedLabels = unique(tokenMatches.map((item) => item.label));
          const labelPool = buildLabelPool(text, matchedLabels);

          const fallbackToken = text.length > 10 ? `${text.slice(0, 10)}...` : text;
          const tokensForAnchors = dedupedTokens.length > 0 ? dedupedTokens : [fallbackToken];

          tokensForAnchors.forEach((token, index) => {
            const existing = semanticAnchors.find((anchor) => anchor.id === `${messageEl.id}-${index}-${token}`);
            newAnchors.push({
              id: `${messageEl.id}-${index}-${token}`,
              messageId: messageEl.id,
              token,
              labels: labelPool,
              labelIndex: existing ? existing.labelIndex % labelPool.length : index % labelPool.length,
              lastSwitchAt: existing ? existing.lastSwitchAt : now
            });
          });
        });

        semanticAnchors = newAnchors;
      };

      const checkInputArea = (x: number, y: number) => {
        const el = document.elementFromPoint(x, y);
        if (!el) return false;
        return (
          el.id === 'prompt-textarea' || 
          el.id === 'send-button' || 
          el.closest('.input-container') !== null ||
          el.closest('.bottom-0') !== null ||
          el.tagName === 'TEXTAREA' || 
          el.tagName === 'BUTTON'
        );
      };

      const addLabel = (x: number, y: number, text: string) => {
        labels.push({ x, y: y - 15, text, alpha: 200, createdAt: p.millis() });
        if (labels.length > 30) labels.shift();
      };

      const addDwellLabel = (x: number, y: number) => {
        const text = `LOC: ${p.floor(x)}.${p.floor(y)}`;
        labels.push({ x, y: y + 20, text, alpha: 255, createdAt: p.millis() });
        if (labels.length > 50) labels.shift();
      };

      p.setup = () => {
        const canvas = p.createCanvas(p.windowWidth, p.windowHeight);
        canvas.style('display', 'block');
        canvas.style('position', 'fixed');
        canvas.style('top', '0');
        canvas.style('left', '0');
        canvas.style('pointer-events', 'none');
        canvas.style('z-index', '9999');
        p.background(0, 0, 0, 0);
        smoothX = p.mouseX;
        smoothY = p.mouseY;
        p.textFont('monospace');
      };

      p.draw = () => {
        p.clear();
        
        // Background overlay to dim the UI below - reduced for visibility
        p.noStroke();
        p.fill(0, 60);
        p.rect(0, 0, p.width, p.height);

        const now = p.millis();
        const inInput = checkInputArea(p.mouseX, p.mouseY);

        if (now - lastSemanticScanAt > SEMANTIC_SCAN_INTERVAL) {
          rebuildSemanticAnchors();
          lastSemanticScanAt = now;
        }

        // Update smooth mouse position
        const prevSmoothX = smoothX;
        const prevSmoothY = smoothY;
        smoothX = p.lerp(smoothX, p.mouseX, 0.3);
        smoothY = p.lerp(smoothY, p.mouseY, 0.3);

        // 0. Scan line
        scanX = (scanX + 2) % p.width;
        p.stroke(255, 15);
        p.line(scanX, 0, scanX, p.height);

        // 1. Particle Network (Attention/Stay triggered)
        const mouseDist = p.dist(p.mouseX, p.mouseY, lastMouseX, lastMouseY);
        if (mouseDist < STAY_THRESHOLD) {
          if (stayTimer === 0) {
            dwellX = p.mouseX;
            dwellY = p.mouseY;
          }
          stayTimer++;
          
          if (stayTimer === 60) addLabel(p.mouseX, p.mouseY, "DWELL");

          if (stayTimer > STAY_TIME_THRESHOLD) {
            const intensityScale = inInput ? 0.4 : 1.0;
            p.noFill();
            
            // Draw a series of rings - one new ring every 60 frames (1s)
            const ringCount = Math.min(p.floor(stayTimer / 60), 10);
            for (let i = 1; i <= ringCount; i++) {
              const ringAge = stayTimer - (i * 60);
              // Circular expansion animation for each ring when it first appears
              const expansion = p.map(p.constrain(ringAge, 0, 60), 0, 60, 0, 12);
              const baseRadius = (i * 15) + expansion;
              
              // Subtle pulse
              const pulse = p.sin(p.frameCount * 0.08 + i) * 2;
              
              const alphaValue = p.map(i, 1, ringCount + 1, 180, 10);
              p.stroke(255, alphaValue * intensityScale);
              p.strokeWeight(1);
              p.circle(p.mouseX, p.mouseY, (baseRadius + pulse) * 2);
            }

            // Dwell waiting time (seconds) near cursor
            if (stayTimer > 60) {
              p.noStroke();
              p.fill(TAG_GREEN[0], TAG_GREEN[1], TAG_GREEN[2], 220 * intensityScale);
              p.textSize(10);
              p.textAlign(p.LEFT, p.BOTTOM);
              p.textFont('JetBrains Mono, monospace');
              p.text(`WAITING ${p.nf(stayTimer / 60, 1, 1)}s`, p.mouseX + 14, p.mouseY + 6);
            }
          }
        } else {
          if (stayTimer > 100) {
            addDwellLabel(dwellX, dwellY);
          }
          stayTimer = 0;
          lastMouseX = p.mouseX;
          lastMouseY = p.mouseY;
        }

        // 2. Historical Trajectories
        segments.forEach((s) => {
          const age = now - s.createdAt;
          // Increase min fade to 0.08 for visibility
          const fade = p.constrain(p.map(age, 0, 15000, 1, 0.08), 0.08, 1);
          let alpha = 200 * fade;
          if (s.inInput) alpha *= 0.2;

          const isScanned = p.abs(s.x1 - scanX) < 10;
          if (isScanned) alpha *= 2;

          p.stroke(255, alpha);
          p.strokeWeight(1.8);
          p.line(s.x1, s.y1, s.x2, s.y2);

          if (s.isNode && age < 30000) {
            p.noFill();
            p.stroke(255, alpha * 1.5);
            p.rect(s.x1 - 1.5, s.y1 - 1.5, 3, 3);
            if (age < 5000) {
               p.textSize(6);
               p.noStroke();
               p.fill(TAG_GREEN[0], TAG_GREEN[1], TAG_GREEN[2], alpha * 0.5);
               p.text(`x${p.floor(s.x1)}`, s.x1 + 5, s.y1);
            }
          }
        });

        if (p.mouseX !== 0 || p.mouseY !== 0) {
          const d = p.dist(prevSmoothX, prevSmoothY, smoothX, smoothY);
          if (d > 0.5) {
            const isNode = p.frameCount % 20 === 0;
            segments.push({
              x1: prevSmoothX, y1: prevSmoothY,
              x2: smoothX, y2: smoothY,
              createdAt: now,
              inInput: checkInputArea(smoothX, smoothY),
              isNode
            });
            if (segments.length > 8000) segments.shift();
            if (isNode && p.random() > 0.9) addLabel(smoothX, smoothY, "MOUSE_PATH");
          }
        }

        // 3. Persistent Click Markers
        clickMarkers.forEach((m, idx) => {
          const age = now - m.createdAt;
          let alpha = p.map(age, 0, 15000, m.alpha, 25, true);
          if (m.inInput) alpha *= 0.3;

          p.noFill();
          p.stroke(255, alpha);
          p.strokeWeight(1);
          p.circle(m.x, m.y, m.radius);
          p.circle(m.x, m.y, m.radius * 0.6);
          
          // Brackets
          const bl = m.radius * 0.7;
          p.strokeWeight(1);
          p.line(m.x - bl, m.y - bl, m.x - bl + 5, m.y - bl);
          p.line(m.x - bl, m.y - bl, m.x - bl, m.y - bl + 5);
          p.line(m.x + bl, m.y - bl, m.x + bl - 5, m.y - bl);
          p.line(m.x + bl, m.y - bl, m.x + bl, m.y - bl + 5);
          p.line(m.x - bl, m.y + bl, m.x - bl + 5, m.y + bl);
          p.line(m.x - bl, m.y + bl, m.x - bl, m.y + bl - 5);
          p.line(m.x + bl, m.y + bl, m.x + bl - 5, m.y + bl);
          p.line(m.x + bl, m.y + bl, m.x + bl, m.y + bl - 5);

          if (age > 60000 && clickMarkers.length > 50) clickMarkers.splice(idx, 1);
        });

        // 4. Labels
        labels.forEach((l) => {
          const age = now - l.createdAt;
          const isCoord = l.text.startsWith('LOC:');
          const duration = isCoord ? 6000 : 3000;
          const labelAlpha = p.map(age, 0, duration, 255, 60, true);
          const scale = p.map(age, 0, duration, 1, 0.7, true);
          
          if (isCoord) {
            // Stylized coordinate box
            const bw = 80 * scale;
            const bh = 18 * scale;
            p.stroke(TAG_GREEN[0], TAG_GREEN[1], TAG_GREEN[2], labelAlpha);
            p.fill(0, labelAlpha * 0.9);
            p.rect(l.x, l.y, bw, bh);
            p.fill(TAG_GREEN[0], TAG_GREEN[1], TAG_GREEN[2], labelAlpha);
            p.noStroke();
            p.rect(l.x, l.y, 10 * scale, bh);
            p.textSize(9 * scale);
            p.textAlign(p.LEFT, p.CENTER);
            p.fill(TAG_GREEN[0], TAG_GREEN[1], TAG_GREEN[2], labelAlpha);
            p.text(l.text, l.x + 14 * scale, l.y + bh/2);
          } else {
            p.fill(TAG_GREEN[0], TAG_GREEN[1], TAG_GREEN[2], labelAlpha);
            p.noStroke();
            p.textSize(14 * scale); 
            p.textAlign(p.LEFT, p.BASELINE);
            const driftY = p.map(age, 0, duration, 0, 15, true);
            p.text(l.text, l.x, l.y - driftY);
          }
        });

        if (isTypingRef.current && p.frameCount % 120 === 0) {
           addLabel(p.width * 0.5, p.height * 0.2, "DATA_SAMPLING...");
        }

        // 5. Semantic Token Boxes for user messages
        const occupiedLabelAreas: Array<{ x: number; y: number; w: number; h: number }> = [];
        semanticAnchors.forEach((anchor) => {
          const messageEl = document.getElementById(anchor.messageId);
          if (!messageEl) return;
          const contentEl = messageEl.querySelector('.message-content') as HTMLElement | null;
          if (!contentEl) return;

          const tokenRect = findTokenRect(contentEl, anchor.token) ?? contentEl.getBoundingClientRect();
          if (tokenRect.bottom < 0 || tokenRect.top > p.height) return;

          if (anchor.labels.length > 1 && now - anchor.lastSwitchAt > SEMANTIC_LABEL_SWITCH_MS) {
            anchor.labelIndex = (anchor.labelIndex + 1) % anchor.labels.length;
            anchor.lastSwitchAt = now;
          }
          const currentLabel = anchor.labels[anchor.labelIndex] ?? anchor.labels[0];

          // Expand the box intentionally: easier to read than ultra-precise token bounds.
          const padX = 24;
          const padY = 8;
          const minW = 160;
          const minH = 40;
          let x = tokenRect.left - padX;
          let y = tokenRect.top - padY;
          let w = tokenRect.width + padX * 2;
          let h = tokenRect.height + padY * 2;
          if (w < minW) {
            const dx = (minW - w) / 2;
            x -= dx;
            w = minW;
          }
          if (h < minH) {
            const dy = (minH - h) / 2;
            y -= dy;
            h = minH;
          }

          p.noFill();
          p.stroke(TAG_GREEN[0], TAG_GREEN[1], TAG_GREEN[2], 210);
          p.strokeWeight(1.2);
          p.rect(x, y, w, h);

          const labelText = `${currentLabel}`;
          p.textSize(10);
          p.textAlign(p.LEFT, p.TOP);
          const tw = p.textWidth(labelText) + 10;
          const th = 14;
          const lx = x;
          let ly = y - th - 2;

          // Simple collision-avoidance: bump labels upward when overlapping.
          for (let i = 0; i < occupiedLabelAreas.length; i++) {
            const area = occupiedLabelAreas[i];
            const overlapX = lx < area.x + area.w && lx + tw > area.x;
            const overlapY = ly < area.y + area.h && ly + th > area.y;
            if (overlapX && overlapY) {
              ly = area.y - th - 4;
            }
          }
          if (ly < 2) {
            ly = y + h + 2;
          }
          occupiedLabelAreas.push({ x: lx, y: ly, w: tw, h: th });

          p.noStroke();
          p.fill(TAG_GREEN[0], TAG_GREEN[1], TAG_GREEN[2], 220);
          p.rect(lx, ly, tw, th);
          p.fill(0, 0, 0, 230);
          p.text(labelText, lx + 5, ly + 2);
        });

        // 6. Real-time Cursor Coordinate Box
        const coordBoxW = 85;
        const coordBoxH = 22;
        const bx = p.mouseX + 15;
        const by = p.mouseY + 15;

        // Box background
        p.stroke(TAG_GREEN[0], TAG_GREEN[1], TAG_GREEN[2], 180);
        p.strokeWeight(1);
        p.fill(0);
        p.rect(bx, by, coordBoxW, coordBoxH);

        // Styling accent (left solid block)
        p.noStroke();
        p.fill(TAG_GREEN[0], TAG_GREEN[1], TAG_GREEN[2]);
        p.rect(bx, by, 12, coordBoxH);

        // Coordinate text
        p.fill(TAG_GREEN[0], TAG_GREEN[1], TAG_GREEN[2]);
        p.textAlign(p.LEFT, p.CENTER);
        p.textFont('JetBrains Mono, monospace');
        p.textSize(10);
        const coordStr = `${p.floor(p.mouseX)}.${p.floor(p.mouseY)}`;
        p.text(coordStr, bx + 16, by + coordBoxH / 2);

        // 7. Code Particles (Typing effects)
        codeParticles.forEach((cp, idx) => {
          cp.x += cp.vx;
          cp.y += cp.vy;
          cp.alpha -= 2;
          p.fill(255, cp.alpha);
          p.noStroke();
          p.textSize(10);
          p.text(cp.char, cp.x, cp.y);
          if (cp.alpha <= 0) codeParticles.splice(idx, 1);
        });
      };

      p.keyPressed = () => {
        const activeEl = document.activeElement;
        if (activeEl && (activeEl.tagName === 'TEXTAREA' || activeEl.id === 'prompt-textarea')) {
           const rect = activeEl.getBoundingClientRect();
           const chars = "01$#@!%&*<>?/\\|{}[]_";
           for(let i=0; i<2; i++) {
             codeParticles.push({
               x: rect.left + rect.width / 2 + p.random(-rect.width/2, rect.width/2),
               y: rect.top + rect.height / 2 + p.random(-rect.height/4, rect.height/4),
               vx: p.random(-1.5, 1.5),
               vy: p.random(-1.5, -0.5),
               char: chars[p.floor(p.random(chars.length))],
               alpha: 220
             });
           }
        }
      };

      p.mousePressed = () => {
        const inInput = checkInputArea(p.mouseX, p.mouseY);
        clickMarkers.push({
          x: p.mouseX,
          y: p.mouseY,
          radius: p.random(18, 35),
          alpha: inInput ? 80 : 150,
          createdAt: p.millis(),
          inInput
        });
        addLabel(p.mouseX, p.mouseY, "EVENT_LOCKED");
        logInteraction('canvas_click', { x: p.mouseX, y: p.mouseY, inInput });
      };

      p.windowResized = () => {
        p.resizeCanvas(p.windowWidth, p.windowHeight);
      };
    };

    const myP5 = new p5(sketch, containerRef.current);
    return () => myP5.remove();
  }, []);

  return <div ref={containerRef} className="fixed inset-0 pointer-events-none z-[9999]" />;
};
