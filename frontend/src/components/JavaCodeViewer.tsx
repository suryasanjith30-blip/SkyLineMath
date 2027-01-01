import React, { useEffect, useRef } from 'react';
import { Code2 } from 'lucide-react';
import { SolverSourceResponse } from '../types/multiplayer';

interface JavaCodeViewerProps {
  source: SolverSourceResponse | null;
  activeMethod?: string;
  activeLineNumber?: number;
}

export const JavaCodeViewer: React.FC<JavaCodeViewerProps> = ({
  source,
  activeMethod,
  activeLineNumber,
}) => {
  const scrollBoxRef = useRef<HTMLDivElement | null>(null);
  const lineRefs = useRef<Map<number, HTMLDivElement>>(new Map());

  useEffect(() => {
    if (!activeLineNumber || !scrollBoxRef.current) return;
    const rowEl = lineRefs.current.get(activeLineNumber);
    if (!rowEl) return;

    const container = scrollBoxRef.current;
    const targetTop = Math.max(0, rowEl.offsetTop - container.clientHeight / 2 + rowEl.clientHeight / 2);
    container.scrollTo({
      top: targetTop,
      behavior: 'smooth',
    });
  }, [activeLineNumber, source]);

  return (
    <div className="java-code-panel">
      <div className="panel-header" style={{ marginBottom: 8 }}>
        <div className="title-icon-row">
          <Code2 size={16} />
          <h4 style={{ margin: 0 }}>{source?.className ?? 'Java Solver Source'}</h4>
        </div>
        {activeMethod && (
          <span className="code-method-pill">
            <code>{activeMethod}()</code>
            {activeLineNumber ? ` : L${activeLineNumber}` : ''}
          </span>
        )}
      </div>

      <div ref={scrollBoxRef} className="java-code-scroll">
        {!source || source.sections.length === 0 ? (
          <p className="muted-text" style={{ padding: 12, margin: 0 }}>
            Loading Java source...
          </p>
        ) : (
          source.sections.map((section) => (
            <div key={section.methodName} className="code-section-block">
              <div className="code-section-banner">
                <span>
                  {section.methodName}() — lines {section.startLine}–{section.endLine}
                </span>
              </div>
              {section.lines.map((line) => {
                const isActive = activeLineNumber === line.lineNumber;
                return (
                  <div
                    key={line.lineNumber}
                    ref={(el) => {
                      if (el) lineRefs.current.set(line.lineNumber, el);
                      else lineRefs.current.delete(line.lineNumber);
                    }}
                    className={`code-line-row ${isActive ? 'code-line-active' : ''}`}
                  >
                    <span className="code-line-num">{line.lineNumber}</span>
                    <code className="code-line-text">{line.text || ' '}</code>
                  </div>
                );
              })}
            </div>
          ))
        )}
      </div>
    </div>
  );
};
