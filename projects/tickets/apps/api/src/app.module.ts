import { Module } from '@nestjs/common';
import { createObserveModule } from '@nestjs/observe';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { EventsModule } from './events/events.module';
import { PurchasesModule } from './purchases/purchases.module';
import { IdempotencyModule } from '@nestjs/idempotency';
import { TypeOrmIdempotencyStore } from './idempotency/typeorm-idempotency.store';
import { SeatsModule } from './seats/seats.module';

export const { ObserveModule, ObserveInstrument } = createObserveModule();

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        type: 'postgres',
        url: config.getOrThrow<string>('DATABASE_URL'),
        autoLoadEntities: true,
        synchronize: false,
      }),
    }),
    IdempotencyModule.forRoot({ scope: false }),
    EventsModule,
    PurchasesModule,
    SeatsModule,
  ],
  controllers: [AppController],
  providers: [AppService, TypeOrmIdempotencyStore],
})
export class AppModule {}
