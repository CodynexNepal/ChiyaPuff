import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import { Request, Response } from 'express';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { compressJsonLz4 } from '../utils/lz4.util';

@Injectable()
export class Lz4ResponseInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const http = context.switchToHttp();
    const req = http.getRequest<Request>();
    const res = http.getResponse<Response>();

    const acceptLz4 =
      req.headers['x-accept-compression'] === 'lz4' ||
      (typeof req.headers['accept-encoding'] === 'string' &&
        req.headers['accept-encoding'].includes('lz4'));

    const isSse = req.path.includes('/events/stream');

    return next.handle().pipe(
      map((body: unknown) => {
        if (!acceptLz4 || isSse || body === undefined || body === null) {
          return body;
        }
        const serialized = JSON.stringify(body);
        if (serialized.length < 512) {
          return body;
        }
        res.setHeader('X-Content-Compression', 'lz4');
        return { _lz4: compressJsonLz4(body) };
      }),
    );
  }
}
