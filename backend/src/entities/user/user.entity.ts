import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToMany,
  JoinTable,
} from 'typeorm';
import { Exclude } from 'class-transformer';
import { Role } from '../role/role.entity';
import { BaseEntity } from '../base.entity';

/** Mapped to VPS Postgres schema (Prisma-era `users` table). */
@Entity('users')
export class User extends BaseEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'text' })
  name: string;

  @Column({ type: 'date', nullable: true })
  dob?: Date | null;

  @Column({ type: 'text', nullable: true })
  address?: string | null;

  @Column({ type: 'text', nullable: true })
  phone?: string | null;

  @Column({ type: 'text', unique: true, nullable: true })
  email?: string | null;

  // Mã học viên (Mã HV), dùng để đăng nhập thay cho email
  @Column({ type: 'text', unique: true, nullable: true })
  username?: string | null;

  // DB column is passwordHash (Prisma); keep property name for app code
  @Column({ name: 'passwordHash', type: 'text', nullable: true })
  @Exclude()
  password?: string | null;

  @Column({ type: 'text', nullable: true })
  image?: string | null;

  @Column({ type: 'text', nullable: true })
  @Exclude()
  refreshToken?: string | null;

  // DB column is legacy_role
  @Column({ name: 'legacy_role', type: 'integer', default: 0 })
  role: number;

  @ManyToMany(() => Role, (role) => role.users, { cascade: true })
  @JoinTable({
    name: '_UserRoles',
    joinColumn: { name: 'B', referencedColumnName: 'id' },
    inverseJoinColumn: { name: 'A', referencedColumnName: 'id' },
  })
  roles: Role[];
}
