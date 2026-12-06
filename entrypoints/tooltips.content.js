import { CANVAS_MATCHES } from '@/utils/matches';
import { instantTooltips } from '@/utils/tooltip';

// Instant hover labels on Canvas Go's own buttons (ids/classes start with sct-), not on Canvas's.
export default defineContentScript({
  matches: CANVAS_MATCHES,
  runAt: 'document_idle',
  main() {
    if (window.top !== window) return;
    instantTooltips('[id^="sct-"], [class*="sct-"]');
  },
});
