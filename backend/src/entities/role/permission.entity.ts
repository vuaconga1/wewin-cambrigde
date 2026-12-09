import { Entity, PrimaryGeneratedColumn, Column, ManyToMany } from 'typeorm';
import { Role } from './role.entity';
import { BaseEntity } from '../base.entity';

/** Mapped to VPS Postgres schema (Prisma-era `permissions` table). */
@Entity('permissions')
export class Permission extends BaseEntity {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'text', unique: true })
  name!: string;

  @ManyToMany(() => Role, (role) => role.permissions)
  roles!: Role[];
}
