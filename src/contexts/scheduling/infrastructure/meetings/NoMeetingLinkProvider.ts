import type { MeetingLinkProvider } from '../../domain/MeetingLinkProvider';

/**
 * Adaptador del programa de PC: no genera videollamadas. Una sesión virtual queda sin liga
 * y la persona comparte la suya por el medio que ya use (docs/desktop-simple.md).
 */
export class NoMeetingLinkProvider implements MeetingLinkProvider {
  public createMeetingLink(): null {
    return null;
  }
}
