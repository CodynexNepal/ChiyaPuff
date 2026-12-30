import { Injectable } from '@nestjs/common';
import { Observable, Subject, filter, map } from 'rxjs';

export type RealtimeTopic =
  | 'notifications'
  | 'proposals'
  | 'meetups'
  | 'problems'
  | 'stories'
  | 'feed'
  | 'admin';

export interface RealtimeEvent {
  topic: RealtimeTopic;
  targetUserIds?: string[]; // omit for broadcast to all connected clients
  payload?: Record<string, unknown>;
}

@Injectable()
export class RealtimeService {
  private readonly stream$ = new Subject<RealtimeEvent>();

  emit(event: RealtimeEvent): void {
    this.stream$.next(event);
  }

  subscribeForUser(userId?: string): Observable<MessageEvent> {
    return this.stream$.asObservable().pipe(
      filter((ev) => {
        if (!ev.targetUserIds || ev.targetUserIds.length === 0) return true;
        if (!userId) return false;
        return ev.targetUserIds.includes(userId);
      }),
      map(
        (ev) =>
          ({
            data: JSON.stringify({
              topic: ev.topic,
              payload: ev.payload ?? {},
              timestamp: new Date().toISOString(),
            }),
          }) as MessageEvent,
      ),
    );
  }
}
