import { Injectable } from "@nestjs/common";
import { CacheService } from "../cache/cache.service";
import { EventsRepository } from "../database/events.repository";
import { Event } from "./event";
import {
  EVENTS_KEY,
  EVENTS_LOCK_KEY,
  FRESH_MS,
  LOCK_POLL_MS,
  LOCK_TTL_MS,
  STALE_MS,
} from "../config";
import { setTimeout as sleep } from "node:timers/promises";

interface CachedEvents {
  events: Event[];
  freshUntil: number;
}

@Injectable()
export class EventsService {
  constructor(
    private readonly repository: EventsRepository,
    private readonly cache: CacheService,
  ) {}

  async noCache(): Promise<Event[]> {
    return await this.repository.findAll();
  }

  async cacheAside(): Promise<Event[]> {
    const cachedEvents = await this.cache.get<Event[]>(EVENTS_KEY);
    if (cachedEvents) {
      return cachedEvents;
    }
    const events = await this.repository.findAll();
    await this.cache.set(EVENTS_KEY, events, FRESH_MS);
    return events;
  }

  async withLock(): Promise<Event[]> {
    while (true) {
      const cachedEvents = await this.cache.get<Event[]>(EVENTS_KEY);
      if (cachedEvents) {
        return cachedEvents;
      }
      const token = await this.cache.tryLock(EVENTS_LOCK_KEY, LOCK_TTL_MS);
      if (!token) {
        await sleep(LOCK_POLL_MS);
        continue;
      }
      try {
        const cachedEvents = await this.cache.get<Event[]>(EVENTS_KEY);
        if (cachedEvents) {
          return cachedEvents;
        }
        const events = await this.repository.findAll();
        await this.cache.set(EVENTS_KEY, events, FRESH_MS);
        return events;
      } finally {
        await this.cache.unlock(EVENTS_LOCK_KEY, token);
      }
    }
  }

  async staleWhileRevalidate(): Promise<Event[]> {
    while (true) {
      const cachedEvents = await this.cache.get<CachedEvents>(EVENTS_KEY);
      if (!cachedEvents) {
        if (!(await this.refresh())) {
          await sleep(LOCK_POLL_MS);
        }
        continue;
      }

      if (cachedEvents.freshUntil < Date.now()) {
        this.refresh().catch((error: unknown) =>
          console.error("Refresh failed", error),
        );
      }
      return cachedEvents.events;
    }
  }

  private async refresh(): Promise<boolean> {
    const token = await this.cache.tryLock(EVENTS_LOCK_KEY, LOCK_TTL_MS);

    if (!token) {
      return false;
    }
    try {
      const cachedEvents = await this.cache.get<CachedEvents>(EVENTS_KEY);
      if (cachedEvents && cachedEvents.freshUntil > Date.now()) {
        return true;
      }
      const events = await this.repository.findAll();
      const cached: CachedEvents = {
        events,
        freshUntil: Date.now() + FRESH_MS,
      };
      await this.cache.set(EVENTS_KEY, cached, STALE_MS);
      return true;
    } finally {
      await this.cache.unlock(EVENTS_LOCK_KEY, token);
    }
  }
}
