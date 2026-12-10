import {
  BeforeInsert,
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryColumn,
  UpdateDateColumn,
} from 'typeorm';
import { randomUUID } from 'crypto';
import { Student } from '../student/student.entity';

/** VPS schema: `game_scores` (plural, text id). */
@Entity('game_scores')
@Index(['gameKey', 'studentId'], { unique: true })
export class GameScore {
  @PrimaryColumn({ type: 'text' })
  id: string;

  @BeforeInsert()
  assignId() {
    if (!this.id) this.id = randomUUID();
    this.updatedAt = this.updatedAt ?? new Date();
  }

  // ex: `${unitSlug}:${partId}:${gameType}`
  @Column({ name: 'game_key', type: 'varchar', length: 160 })
  gameKey: string;

  @Column({ name: 'unit_slug', type: 'varchar', length: 80 })
  unitSlug: string;

  @Column({ name: 'part_id', type: 'varchar', length: 40 })
  partId: string;

  @Column({ name: 'game_type', type: 'varchar', length: 40 })
  gameType: string;

  @Column({ name: 'best_score', type: 'int', default: 0 })
  bestScore: number;

  @Column({ name: 'student_id', type: 'text' })
  studentId: string;

  @ManyToOne(() => Student, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'student_id' })
  student: Student;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamp' })
  updatedAt: Date;

  /** Extra Prisma-era columns on VPS. */
  @Column({ name: 'is_active', type: 'boolean', default: true })
  isActive: boolean = true;
}
