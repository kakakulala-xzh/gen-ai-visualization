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
      const STAY_THRESHOLD = 5;
      const STAY_TIME_THRESHOLD = 30;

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
              p.fill(255, 220 * intensityScale);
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
               p.fill(255, alpha * 0.5);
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
            p.stroke(255, labelAlpha);
            p.fill(0, labelAlpha * 0.9);
            p.rect(l.x, l.y, bw, bh);
            p.fill(255, labelAlpha);
            p.noStroke();
            p.rect(l.x, l.y, 10 * scale, bh);
            p.textSize(9 * scale);
            p.textAlign(p.LEFT, p.CENTER);
            p.text(l.text, l.x + 14 * scale, l.y + bh/2);
          } else {
            p.fill(255, labelAlpha);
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

        // 5. Real-time Cursor Coordinate Box
        const coordBoxW = 85;
        const coordBoxH = 22;
        const bx = p.mouseX + 15;
        const by = p.mouseY + 15;

        // Box background
        p.stroke(255, 180);
        p.strokeWeight(1);
        p.fill(0);
        p.rect(bx, by, coordBoxW, coordBoxH);

        // Styling accent (left solid block)
        p.noStroke();
        p.fill(255);
        p.rect(bx, by, 12, coordBoxH);

        // Coordinate text
        p.fill(255);
        p.textAlign(p.LEFT, p.CENTER);
        p.textFont('JetBrains Mono, monospace');
        p.textSize(10);
        const coordStr = `${p.floor(p.mouseX)}.${p.floor(p.mouseY)}`;
        p.text(coordStr, bx + 16, by + coordBoxH / 2);

        // 6. Code Particles (Typing effects)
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
