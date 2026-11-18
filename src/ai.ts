import { createSystem, type Entity } from '@iwsdk/core';
import { GameConfig as C } from './config/gameConfig.js';
import { Zombie } from './game-components.js';
import { bus, G, Phase } from './gameState.js';
import { CLOSER, NEIGHBORS, roomIndex, SECURITY } from './rooms.js';

/**
 * EntityAISystem (CONTEXT.md section 7): a timer loop over the rooms graph.
 * No pathfinding library. Each zombie gets a movement opportunity every
 * `tickSeconds` (random initial offset); the roll is 50% a random connected
 * room, 50% one step closer to Security. A full room blocks the move. The
 * Security Room is only enterable when the door is open: a closed door blocks
 * the zombie and knocks; an open door means the player loses.
 */
export class EntityAISystem extends createSystem({
  zombies: { required: [Zombie] },
}) {
  private spawnIdx = roomIndex(C.game.spawnRoom);

  init(): void {
    for (let i = 0; i < C.game.zombies; i++) {
      this.world.createEntity().addComponent(Zombie, { room: -1 });
    }
    this.resetZombies();
    this.cleanupFuncs.push(bus.on('start', () => this.resetZombies()));
  }

  /** Back to "not spawned" with the spawn schedule applied. */
  resetZombies(): void {
    let i = 0;
    for (const z of this.queries.zombies.entities) {
      z.setValue(Zombie, 'room', -1);
      z.setValue(Zombie, 'spawnAt', C.game.spawnTimes[i] ?? i * 20);
      z.setValue(Zombie, 'timer', Math.random() * C.game.tickSeconds);
      z.setValue(Zombie, 'frozen', 0);
      z.setValue(Zombie, 'lure', -1);
      i++;
    }
  }

  /** How many zombies are in a room right now. */
  count(room: number): number {
    let n = 0;
    for (const z of this.queries.zombies.entities) {
      if (z.getValue(Zombie, 'room') === room) n++;
    }
    return n;
  }

  /**
   * Room distraction: zombies already in `room` freeze there (they skip movement
   * ticks); zombies in connected rooms head into it on their next movement tick.
   */
  distract(room: number): void {
    for (const z of this.queries.zombies.entities) {
      const r = z.getValue(Zombie, 'room') as number;
      if (r === room) {
        z.setValue(Zombie, 'frozen', C.distraction.freezeSeconds);
      } else if (r >= 0 && NEIGHBORS[room].includes(r)) {
        z.setValue(Zombie, 'lure', room);
      }
    }
  }

  /** Every zombie in `room` advances one room closer to Security (camera-destroyed burst). */
  advanceZombiesIn(room: number): void {
    for (const z of this.queries.zombies.entities) {
      if (G.phase !== Phase.Playing) return;
      if (z.getValue(Zombie, 'room') === room) this.stepToward(z, room);
    }
  }

  update(delta: number): void {
    if (G.phase !== Phase.Playing) return;
    const t = G.shiftTime;

    // Loud crank: every zombie in the facility advances one room closer.
    while (G.advanceRequests > 0 && G.phase === Phase.Playing) {
      G.advanceRequests = G.advanceRequests - 1;
      for (const z of this.queries.zombies.entities) {
        if (G.phase !== Phase.Playing) return;
        const r = z.getValue(Zombie, 'room') as number;
        if (r >= 0) this.stepToward(z, r);
      }
    }

    for (const z of this.queries.zombies.entities) {
      if (G.phase !== Phase.Playing) return;
      const room = z.getValue(Zombie, 'room') as number;
      if (room < 0) {
        // Released from the spawn room as soon as it is free.
        if (t >= (z.getValue(Zombie, 'spawnAt') as number) && this.count(this.spawnIdx) < C.game.roomCapacity) {
          z.setValue(Zombie, 'room', this.spawnIdx);
          z.setValue(Zombie, 'timer', Math.random() * C.game.tickSeconds);
        }
        continue;
      }
      const frozen = (z.getValue(Zombie, 'frozen') as number) - delta;
      z.setValue(Zombie, 'frozen', Math.max(0, frozen));
      let timer = (z.getValue(Zombie, 'timer') as number) - delta;
      if (timer <= 0) {
        timer += C.game.tickSeconds;
        const lure = z.getValue(Zombie, 'lure') as number;
        if (lure >= 0) {
          z.setValue(Zombie, 'lure', -1);
          if (frozen <= 0) this.tryMove(z, room, lure); // drawn toward the noise
        } else if (frozen <= 0) {
          this.moveRoll(z, room);
        }
      }
      z.setValue(Zombie, 'timer', timer);
    }
  }

  private moveRoll(z: Entity, room: number): void {
    if (Math.random() < C.game.randomMoveChance) {
      const nb = NEIGHBORS[room];
      this.tryMove(z, room, nb[(Math.random() * nb.length) | 0]);
    } else {
      this.stepToward(z, room);
    }
  }

  private stepToward(z: Entity, room: number): void {
    const closer = CLOSER[room];
    if (closer.length === 0) return;
    this.tryMove(z, room, closer[(Math.random() * closer.length) | 0]);
  }

  private tryMove(z: Entity, from: number, to: number): void {
    if (to === SECURITY) {
      if (G.doorClosed) {
        bus.emit('knock'); // blocked by the shutter
        return;
      }
      G.loseRoom = from;
      G.phase = Phase.Lost;
      bus.emit('lose', from);
      return;
    }
    if (this.count(to) >= C.game.roomCapacity) return; // full: blocked
    z.setValue(Zombie, 'room', to);
  }
}
