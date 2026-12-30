import { Controller, Query, Sse } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ApiTags } from '@nestjs/swagger';
import { Observable, interval, map, merge } from 'rxjs';
import { loadConfig } from '../config/env.validation';
import { RealtimeService } from './realtime.service';

@ApiTags('Events')
@Controller('events')
export class EventsController {
  constructor(
    private readonly realtime: RealtimeService,
    private readonly jwtService: JwtService,
  ) {}

  @Sse('stream')
  stream(@Query('token') token?: string): Observable<MessageEvent> {
    let userId: string | undefined;
    if (token) {
      try {
        const decoded = this.jwtService.verify<{ sub: string }>(token, {
          secret: loadConfig().jwtAccessSecret,
        });
        userId = decoded.sub;
      } catch {
        userId = undefined;
      }
    }

    const heartbeat$ = interval(25000).pipe(
      map(
        () =>
          ({
            data: JSON.stringify({ topic: 'ping', timestamp: new Date().toISOString() }),
          }) as MessageEvent,
      ),
    );

    return merge(this.realtime.subscribeForUser(userId), heartbeat$);
  }
}
