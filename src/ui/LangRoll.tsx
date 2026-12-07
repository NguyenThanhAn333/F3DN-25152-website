import React from 'react';
import { useAppStore } from '../store/appStore';

interface LangRollProps {
  children: React.ReactNode;
  index?: number;
  block?: boolean;
}

export const LangRoll: React.FC<LangRollProps> = ({ children, index = 0, block = false }) => {
  const { langPhase } = useAppStore();
  const phaseClass = langPhase === 'out' ? 'is-go' : langPhase === 'in' ? 'is-in' : '';

  return (
    <span
      className={`f3-sw ${block ? 'f3-sw--block' : ''} ${phaseClass}`}
      style={{ '--sw-delay': `${index * 45}ms` } as React.CSSProperties}
    >
      <span>{children}</span>
    </span>
  );
};
