import {
  Injectable,
  Logger,
  OnApplicationBootstrap,
  OnApplicationShutdown,
} from '@nestjs/common';
import { OutboxRelay } from './outbox-relay.service';

const RELAY_INTERVAL_MS = 1_000;

@Injectable()
export class OutboxRelayScheduler
  implements OnApplicationBootstrap, OnApplicationShutdown
{
  private readonly logger = new Logger(OutboxRelayScheduler.name);
  private timer: NodeJS.Timeout | null = null;
  private running = false;

  constructor(private readonly relay: OutboxRelay) {}

  onApplicationBootstrap(): void {
    this.timer = setInterval(() => void this.tick(), RELAY_INTERVAL_MS);
  }

  onApplicationShutdown(): void {
    if (this.timer) clearInterval(this.timer);
  }

  private async tick(): Promise<void> {
    if (this.running) return;
    this.running = true;
    try {
      const relayed = await this.relay.relayBatch();
      if (relayed > 0) this.logger.log(`Relayed ${relayed} outbox message(s)`);
    } catch (error) {
      this.logger.error('Outbox relay failed', error);
    } finally {
      this.running = false;
    }
  }
}
