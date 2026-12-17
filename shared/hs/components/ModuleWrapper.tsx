import type { ReactNode } from 'react';
import type { ModuleStyle } from '@/types/config';
import { hostFrameStyle } from '../../host-style';

/** Plugin version of the host's ModuleWrapper: the same frame, via hostFrameStyle. */
export default function ModuleWrapper({ style, children }: { style: ModuleStyle; children: ReactNode }) {
  return (
    <div className="w-full h-full overflow-hidden" style={{ ...hostFrameStyle(style as never), width: '100%', height: '100%', overflow: 'hidden' }}>
      {children}
    </div>
  );
}
