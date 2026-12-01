'use client';

import React, { createContext, useContext } from 'react';
import { useBurst, type BurstEvent } from './useBurst';

const BurstContext = createContext<(e?: BurstEvent) => void>(() => undefined);

/** Provides a single root particle layer for celebratory bursts across all pages and modals. */
export function BurstProvider({ children }: { children: React.ReactNode }) {
  const { burst, layer } = useBurst();
  return (
    <BurstContext.Provider value={burst}>
      {children}
      {layer}
    </BurstContext.Provider>
  );
}

export function useGlobalBurst() {
  return useContext(BurstContext);
}
