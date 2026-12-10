import {
  BeforeInsert,
  BeforeUpdate,
  Column,
  Entity,
  Index,
  PrimaryColumn,
} from 'typeorm';
import { randomUUID } from 'crypto';
import { BaseEntity } from '../base.entity';

/** VPS schema: Prisma-era `students` (text id + camelCase timestamps). */
@Entity('students')
export class Student extends BaseEntity {
  @PrimaryColumn({ type: 'text' })
  id: string;

  @Column({ name: 'player_id', type: 'varchar', length: 50 })
  @Index({ unique: true })
  playerId: string;

  @Column({ type: 'text' })
  name: string;

  /** Prisma columns still present on VPS — required on insert. */
  @Column({ name: 'createdAt', type: 'timestamp', nullable: true })
  createdAt?: Date | null;

  @Column({ name: 'updatedAt', type: 'timestamp', nullable: true })
  updatedAt?: Date | null;

  @BeforeInsert()
  assignIdAndTimestamps() {
    if (!this.id) this.id = randomUUID();
    const now = new Date();
    this.createdAt = this.createdAt ?? now;
    this.updatedAt = this.updatedAt ?? now;
  }

  @BeforeUpdate()
  touchUpdatedAt() {
    this.updatedAt = new Date();
  }
}
